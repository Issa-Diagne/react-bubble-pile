// The physics, with no React and no DOM: circles in a box open at the top.
// One tick is 1/60 s; the caller decides how many ticks to run.

export type Circle = { key: string; r: number };
export type Body = Circle & { x: number; y: number; vx: number; vy: number };
export type PileOptions = { width: number; height: number; gravity?: number; bounce?: number; random?: () => number };

const GRAVITY = 0.42;
const DRAG = 0.996;
const MAX_SPEED = 40; // px per tick: a hard throw stays catchable and never skips through the pile
const STILL = 0.05; // px per tick under which a bubble counts as motionless
const STILL_TICKS = 30;
const SOFT = 1.5; // px per tick: contacts slower than this do not rebound, or a pile would tremble for ever
const PASSES = 8;
const GRIP = 0.97; // speed kept per tick by a bubble touching another

/** `a` runs into `c`, or into a wall when `c` is null, along the direction (nx, ny). */
type Hit = { a: Body; c: Body | null; nx: number; ny: number; speed: number };

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export class Pile {
  bodies: Body[] = [];
  gravity: number;
  bounce: number;
  asleep = false;
  private width: number;
  private height: number;
  private random: () => number;
  private held: Body | null = null;
  private pointer = { x: 0, y: 0 };
  private quiet = 0;

  constructor({ width, height, gravity = 1, bounce = 0.3, random = Math.random }: PileOptions) {
    this.width = width;
    this.height = height;
    this.gravity = gravity;
    this.bounce = bounce;
    this.random = random;
  }

  wake() {
    this.asleep = false;
    this.quiet = 0;
  }

  /** Matches the bodies to the list: known keys stay where they are, new ones wait above the box. */
  sync(circles: Circle[]) {
    const known = new Map(this.bodies.map((b) => [b.key, b]));
    const added: Body[] = [];
    this.bodies = circles.map(({ key, r }) => {
      const body = known.get(key);
      if (body) {
        body.r = r;
        return body;
      }
      const fresh = { key, r, x: 0, y: 0, vx: 0, vy: 0 };
      added.push(fresh);
      return fresh;
    });
    if (this.held && !this.bodies.includes(this.held)) this.held = null;
    this.raise(added);
    this.wake();
  }

  /** Lifts every bubble back above the box, ready to fall again. */
  lift() {
    this.held = null;
    this.raise(this.bodies);
    this.wake();
  }

  private raise(bodies: Body[]) {
    let top = 0;
    for (const b of bodies) {
      b.x = b.r + this.random() * Math.max(0, this.width - 2 * b.r);
      b.y = top - b.r;
      b.vx = (this.random() - 0.5) * 2;
      b.vy = 0;
      top -= b.r * (0.8 + this.random() * 0.6);
    }
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.wake();
  }

  hold(key: string, x: number, y: number) {
    this.held = this.bodies.find((b) => b.key === key) ?? null;
    this.move(x, y);
  }

  move(x: number, y: number) {
    this.pointer = { x, y };
    if (this.held) this.wake();
  }

  release() {
    if (this.held) this.capRise(this.held);
    this.held = null;
    this.wake();
  }

  /** Throws a bubble upwards, for the keyboard. */
  toss(key: string) {
    const body = this.bodies.find((b) => b.key === key);
    if (!body) return;
    body.vy = -Math.min(MAX_SPEED, 14 * Math.sqrt(Math.max(0.1, this.gravity)));
    body.vx = (this.random() - 0.5) * 8;
    this.capRise(body);
    this.wake();
  }

  /** A throw peaks just above the box at most, so the bubble is never gone for long. */
  private capRise(b: Body) {
    const rise = Math.max(0, b.y + 2 * b.r);
    b.vy = Math.max(b.vy, -Math.sqrt(2 * GRAVITY * Math.max(0, this.gravity) * rise));
  }

  tick() {
    if (this.asleep) return;
    const { bodies, held } = this;
    const before = bodies.map((b) => [b.x, b.y] as const);

    for (const b of bodies) {
      if (b === held) {
        b.x = this.inX(b, this.pointer.x);
        b.y = Math.max(b.r, Math.min(this.height - b.r, this.pointer.y));
        continue;
      }
      b.vx *= DRAG;
      b.vy = (b.vy + GRAVITY * this.gravity) * DRAG;
      b.x += b.vx;
      b.y += b.vy;
    }

    // Several passes, so a push travels through the pile within a single tick.
    // The first one also notes the hard hits, which are the ones that rebound.
    const hits: Hit[] = [];
    const touching = new Set<Body>();
    for (let pass = 0; pass < PASSES; pass++) this.separate(touching, pass ? null : hits);

    // The speed is what the bubble really travelled: in a pile at rest, gravity and the
    // pushes cancel out here, so nothing builds up and nothing trembles.
    bodies.forEach((b, i) => {
      const dx = b.x - before[i]![0], dy = b.y - before[i]![1];
      if (b === held) {
        // Averaged over a few ticks: pointer events are rarer than ticks, and the last move sets the throw.
        b.vx = b.vx * 0.7 + dx * 0.3;
        b.vy = b.vy * 0.7 + dy * 0.3;
      } else {
        const grip = touching.has(b) ? GRIP : 1;
        b.vx = dx * grip;
        b.vy = dy * grip;
      }
    });
    for (const { a, c, nx, ny, speed } of hits) {
      const push = speed * this.bounce;
      const wa = !c || c === held ? 1 : a === held ? 0 : 0.5;
      a.vx -= nx * push * wa;
      a.vy -= ny * push * wa;
      if (c) {
        c.vx += nx * push * (1 - wa);
        c.vy += ny * push * (1 - wa);
      }
    }
    for (const b of bodies) {
      b.vx = clamp(b.vx, -MAX_SPEED, MAX_SPEED);
      b.vy = clamp(b.vy, -MAX_SPEED, MAX_SPEED);
    }

    const still = !held && bodies.every((b, i) => Math.hypot(b.x - before[i]![0], b.y - before[i]![1]) < STILL);
    this.quiet = still ? this.quiet + 1 : 0;
    if (this.quiet >= STILL_TICKS) {
      this.asleep = true;
      for (const b of bodies) b.vx = b.vy = 0;
    }
  }

  /** Runs until nothing moves. Returns the number of ticks it took. */
  settle(max = 1500) {
    let ticks = 0;
    while (!this.asleep && ticks < max) {
      this.tick();
      ticks++;
    }
    return ticks;
  }

  private inX(b: Body, x: number) {
    return Math.max(b.r, Math.min(this.width - b.r, x));
  }

  /** Pushes overlapping bubbles apart, then back inside the walls. */
  private separate(touching: Set<Body>, hits: Hit[] | null) {
    const { bodies, held, width, height } = this;
    const hit = (a: Body, c: Body | null, nx: number, ny: number) => {
      const speed = (a.vx - (c?.vx ?? 0)) * nx + (a.vy - (c?.vy ?? 0)) * ny;
      if (speed > SOFT) hits?.push({ a, c, nx, ny, speed });
    };
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]!, c = bodies[j]!;
        const dx = c.x - a.x, dy = c.y - a.y, min = a.r + c.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2);
        const nx = d ? dx / d : 1, ny = d ? dy / d : 0;
        const overlap = min - d;
        // The held bubble does not give way: the other one takes the whole push.
        const wa = a === held ? 0 : c === held ? 1 : 0.5, wc = 1 - wa;
        a.x -= nx * overlap * wa;
        a.y -= ny * overlap * wa;
        c.x += nx * overlap * wc;
        c.y += ny * overlap * wc;
        touching.add(a).add(c);
        hit(a, c, nx, ny);
      }
    }
    for (const b of bodies) {
      if (b.x < b.r) hit(b, null, -1, 0);
      if (b.x > width - b.r) hit(b, null, 1, 0);
      b.x = this.inX(b, b.x);
      if (b.y > height - b.r) {
        b.y = height - b.r;
        touching.add(b);
        hit(b, null, 0, 1);
      }
    }
  }
}
