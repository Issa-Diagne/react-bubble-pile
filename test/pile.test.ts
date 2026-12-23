import { describe, expect, it } from "vitest";
import { Pile } from "../src/pile";

// A small seeded generator: the same fall on every run.
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const make = (n: number, seed = 1, options = {}) => {
  const p = new Pile({ width: 800, height: 500, random: seeded(seed), ...options });
  p.sync(Array.from({ length: n }, (_, i) => ({ key: String(i), r: 30 + (i % 4) * 7 })));
  return p;
};

describe("Pile", () => {
  it("starts above the box, then falls to the floor", () => {
    const p = make(1);
    expect(p.bodies[0]!.y).toBeLessThan(0);
    p.settle();
    expect(p.bodies[0]!.y).toBeCloseTo(500 - 30, 0);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("comes to rest inside the box without deep overlaps (seed %i)", (seed) => {
    const p = make(30, seed);
    p.settle(3000);
    expect(p.asleep).toBe(true);
    for (const b of p.bodies) {
      expect(b.x).toBeGreaterThanOrEqual(b.r);
      expect(b.x).toBeLessThanOrEqual(800 - b.r);
      expect(b.y).toBeLessThanOrEqual(500 - b.r);
    }
    for (const a of p.bodies) for (const b of p.bodies) {
      if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan((a.r + b.r) * 0.93);
    }
  });

  it("keeps a held bubble under the pointer and throws it on release", () => {
    const p = make(1);
    p.settle();
    p.hold("0", 200, 300);
    for (let i = 1; i <= 10; i++) { p.move(200 + i * 15, 300); p.tick(); }
    const b = p.bodies[0]!;
    expect(b.x).toBe(350);
    p.release();
    p.tick();
    expect(b.x).toBeGreaterThan(360);
  });

  it("never throws a bubble far above the box", () => {
    const p = make(1);
    p.settle();
    p.hold("0", 200, 450);
    for (let i = 1; i <= 5; i++) { p.move(200, 450 - i * 80); p.tick(); }
    p.release();
    let top = 0;
    for (let i = 0; i < 300; i++) { p.tick(); top = Math.min(top, p.bodies[0]!.y); }
    expect(top).toBeGreaterThanOrEqual(-60);
    expect(top).toBeLessThan(0);
  });

  it("does not throw a bubble released after a pause", () => {
    const p = make(1);
    p.settle();
    p.hold("0", 200, 300);
    p.move(400, 300);
    for (let i = 0; i < 30; i++) p.tick();
    p.release();
    p.tick();
    expect(p.bodies[0]!.x).toBeCloseTo(400, 0);
  });

  it("keeps known bubbles in place when the list changes", () => {
    const p = make(3);
    p.settle();
    const { x, y } = p.bodies[1]!;
    p.sync([{ key: "1", r: 37 }, { key: "new", r: 30 }]);
    expect(p.bodies.map((b) => b.key)).toEqual(["1", "new"]);
    expect(p.bodies[0]).toMatchObject({ x, y });
    expect(p.bodies[1]!.y).toBeLessThan(0);
    expect(p.asleep).toBe(false);
  });

  it("survives bubbles at the exact same place", () => {
    const p = make(2, 1, { random: () => 0.5 });
    p.bodies[0]!.y = p.bodies[1]!.y = 100;
    p.settle();
    expect(p.bodies.every((b) => Number.isFinite(b.x) && Number.isFinite(b.y))).toBe(true);
  });
});
