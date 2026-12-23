"use client";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from "react";
import { Pile } from "./pile.js";

export type BubblePileProps<T> = {
  items: readonly T[];
  /** What a bubble shows. Not needed when the items are strings. */
  children?: (item: T, index: number) => ReactNode;
  /** A stable, unique key. By default: the string itself, `item.id`, or the index. */
  itemKey?: (item: T, index: number) => string | number;
  /** Radius in pixels, the same for all or one per item. By default 44, or fitted to the text for strings. */
  radius?: number | ((item: T, index: number) => number);
  /** Called on click, tap or Enter, never after a drag. Without it, Enter tosses the bubble. */
  onSelect?: (item: T, index: number) => void;
  /** 1 is the normal fall, 0.2 feels like the moon. */
  gravity?: number;
  /** From 0 (no rebound) to 1. */
  bounce?: number;
  /** Lets the pile fall again each time it comes back on screen. */
  replay?: boolean;
  className?: string;
  style?: CSSProperties;
  bubbleClassName?: string | ((item: T, index: number) => string | undefined);
  "aria-label"?: string;
};

const TICK = 1000 / 60;
const DRAG_DISTANCE = 6;
const REDUCED = "(prefers-reduced-motion: reduce)";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const query = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(REDUCED) : null);
const subscribe = (notify: () => void) => {
  const q = query();
  q?.addEventListener("change", notify);
  return () => q?.removeEventListener("change", notify);
};
const useReducedMotion = () => useSyncExternalStore(subscribe, () => query()?.matches ?? false, () => false);

const defaultKey = (item: unknown, index: number) => {
  if (typeof item === "string" || typeof item === "number") return item;
  const id = (item as { id?: unknown } | null)?.id;
  return typeof id === "string" || typeof id === "number" ? id : index;
};
const defaultRadius = (item: unknown) =>
  typeof item === "string" ? Math.max(36, Math.min(60, 26 + item.length * 2.1)) : 44;

export function BubblePile<T>({
  items, children, itemKey = defaultKey, radius = defaultRadius, onSelect,
  gravity = 1, bounce = 0.3, replay = false,
  className, style, bubbleClassName, "aria-label": ariaLabel,
}: BubblePileProps<T>) {
  const reduced = useReducedMotion();
  const box = useRef<HTMLUListElement>(null);
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  const pile = useRef<Pile | null>(null);
  const start = useRef<() => void>(() => {});
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [focusKey, setFocusKey] = useState<string | null>(null);

  const circles = items.map((item, i) => ({
    key: String(itemKey(item, i)),
    r: typeof radius === "function" ? radius(item, i) : radius,
  }));
  const signature = JSON.stringify(circles);
  const latest = useRef({ circles, gravity, bounce, replay });
  useIsomorphicLayoutEffect(() => {
    latest.current = { circles, gravity, bounce, replay };
  });

  // The simulation. Positions go straight to the elements: React does not render on each frame.
  useIsomorphicLayoutEffect(() => {
    const area = box.current;
    if (!area) return;
    let width = area.clientWidth, height = area.clientHeight;
    const p = new Pile({ width, height, gravity: latest.current.gravity, bounce: latest.current.bounce });
    pile.current = p;
    p.sync(latest.current.circles);

    const paint = () => {
      for (const b of p.bodies) {
        const el = nodes.current.get(b.key);
        if (el) el.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`;
      }
    };

    // Reduced motion: the pile is shown already settled.
    if (reduced) {
      start.current = () => { p.settle(); paint(); };
      start.current();
      if (typeof ResizeObserver === "undefined") return;
      const ro = new ResizeObserver(() => {
        if (area.clientWidth === width && area.clientHeight === height) return;
        width = area.clientWidth;
        height = area.clientHeight;
        p.resize(width, height);
        p.lift();
        start.current();
      });
      ro.observe(area);
      return () => ro.disconnect();
    }

    let frame = 0, last = 0, debt = 0, visible = false, fallen = false;
    // Each frame runs as many ticks as the elapsed time needs: same speed on a 60 Hz and a 120 Hz screen.
    const step = (now: number) => {
      debt = Math.min(debt + (last ? now - last : TICK), 250);
      last = now;
      while (debt >= TICK) { p.tick(); debt -= TICK; }
      paint();
      frame = p.asleep ? 0 : requestAnimationFrame(step);
    };
    const play = () => {
      if (!visible || !fallen || frame) return;
      last = 0;
      debt = 0;
      frame = requestAnimationFrame(step);
    };
    const pause = () => { cancelAnimationFrame(frame); frame = 0; };
    start.current = play;
    paint();

    // The fall starts when half the box, or half the screen for a very tall box, is in view.
    const io = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1]!;
      visible = e.isIntersecting;
      if (!visible) {
        pause();
        if (fallen && latest.current.replay) { fallen = false; p.lift(); paint(); }
        return;
      }
      if (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= window.innerHeight / 2) fallen = true;
      play();
    }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5] });
    io.observe(area);

    const ro = new ResizeObserver(() => {
      if (area.clientWidth === width && area.clientHeight === height) return;
      const wasHidden = !width;
      width = area.clientWidth;
      height = area.clientHeight;
      p.resize(width, height);
      if (!fallen || wasHidden) { p.lift(); paint(); }
      play();
    });
    ro.observe(area);

    return () => { pause(); io.disconnect(); ro.disconnect(); };
  }, [reduced]);

  useIsomorphicLayoutEffect(() => {
    const p = pile.current;
    if (!p) return;
    p.gravity = gravity;
    p.bounce = bounce;
    p.sync(latest.current.circles);
    start.current();
  }, [signature, gravity, bounce]);

  const local = (e: PointerEvent) => {
    const area = box.current!;
    const r = area.getBoundingClientRect();
    return [e.clientX - r.left - area.clientLeft, e.clientY - r.top - area.clientTop] as const;
  };
  const onPointerDown = (e: PointerEvent<HTMLButtonElement>, key: string) => {
    dragged.current = false;
    if (reduced || drag.current || e.button !== 0) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ }
    e.currentTarget.dataset.held = "true";
    pile.current?.hold(key, ...local(e));
    start.current();
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > DRAG_DISTANCE) d.moved = true;
    pile.current?.move(...local(e));
    start.current();
  };
  const onPointerEnd = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    dragged.current = drag.current.moved;
    drag.current = null;
    delete e.currentTarget.dataset.held;
    pile.current?.release();
    start.current();
  };

  const toss = (key: string) => {
    if (reduced) return;
    pile.current?.toss(key);
    start.current();
  };
  const onClick = (e: MouseEvent, item: T, index: number, key: string) => {
    // A click that ends a drag is not a choice. Keyboard clicks have no detail.
    if (e.detail !== 0 && dragged.current) return;
    if (onSelect) onSelect(item, index);
    else if (e.detail === 0) toss(key);
  };
  // One tab stop for the whole pile, then the arrows.
  const onKeyDown = (e: KeyboardEvent, index: number, key: string) => {
    const end = circles.length - 1;
    const to = e.key === "ArrowRight" ? Math.min(end, index + 1)
      : e.key === "ArrowLeft" ? Math.max(0, index - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? end : -1;
    if (to >= 0) nodes.current.get(circles[to]!.key)?.focus({ preventScroll: true });
    else if (e.key === "ArrowUp") toss(key);
    else return;
    e.preventDefault();
  };
  const tabStop = circles.some((c) => c.key === focusKey) ? focusKey : circles[0]?.key;

  return (
    <ul ref={box} data-bubble-pile="" aria-label={ariaLabel} className={className}
      style={{ position: "relative", overflow: "hidden", margin: 0, padding: 0, listStyle: "none", ...style }}>
      {items.map((item, i) => {
        const { key, r } = circles[i]!;
        return (
          <li key={key}>
            <button type="button" data-bubble="" tabIndex={key === tabStop ? 0 : -1}
              ref={(el) => { if (el) nodes.current.set(key, el); else nodes.current.delete(key); }}
              className={typeof bubbleClassName === "function" ? bubbleClassName(item, i) : bubbleClassName}
              onPointerDown={(e) => onPointerDown(e, key)} onPointerMove={onPointerMove}
              onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}
              onClick={(e) => onClick(e, item, i, key)} onKeyDown={(e) => onKeyDown(e, i, key)}
              onFocus={() => setFocusKey(key)} onDragStart={(e) => e.preventDefault()}
              style={{
                position: "absolute", left: 0, top: 0, width: r * 2, height: r * 2,
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                boxSizing: "border-box", padding: 4, borderRadius: "50%", textAlign: "center",
                // Until the simulation places it (and in server HTML), a bubble waits above the box.
                transform: "translateY(-200%)",
                userSelect: "none", WebkitUserSelect: "none",
                touchAction: reduced ? undefined : "none", willChange: reduced ? undefined : "transform",
              }}>
              {children ? children(item, i) : typeof item === "string" || typeof item === "number" ? item : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
