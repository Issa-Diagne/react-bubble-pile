import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BubblePile } from "../src";

let reduced = false;
let intersect: (visible: boolean) => void;

beforeEach(() => {
  reduced = false;
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
  vi.stubGlobal("matchMedia", () => ({ matches: reduced, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: (entries: unknown[]) => void) {
      intersect = (visible) => callback([{ isIntersecting: visible, intersectionRatio: visible ? 1 : 0, intersectionRect: { height: 0 } }]);
    }
    observe() {}
    disconnect() {}
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const bubble = (name: string) => screen.getByRole("button", { name });
const y = (name: string) => Number(/, (-?[\d.]+)px/.exec(bubble(name).style.transform)![1]);
const fall = () => { act(() => intersect(true)); vi.advanceTimersByTime(8000); };
const pointer = (type: string, el: Element, x: number, py: number) =>
  fireEvent(el, Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: py }), { pointerId: 1 }));

describe("BubblePile", () => {
  it("waits above the box, falls once in view, then stops asking for frames", () => {
    render(<StrictMode><BubblePile items={["React", "Vite"]} aria-label="Tools" /></StrictMode>);
    expect(screen.getByRole("list", { name: "Tools" })).toBeTruthy();
    expect(y("React")).toBeLessThan(0);
    fall();
    expect(y("React")).toBeGreaterThan(200);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("replays only when asked", () => {
    const { rerender } = render(<BubblePile items={["React"]} />);
    fall();
    act(() => intersect(false));
    expect(y("React")).toBeGreaterThan(200);
    rerender(<BubblePile items={["React"]} replay />);
    act(() => intersect(true));
    act(() => intersect(false));
    expect(y("React")).toBeLessThan(0);
  });

  it("drops an added bubble without moving the others back up", () => {
    const { rerender } = render(<BubblePile items={["React"]} />);
    fall();
    rerender(<BubblePile items={["React", "Vite"]} />);
    expect(y("React")).toBeGreaterThan(200);
    vi.advanceTimersByTime(8000);
    expect(y("Vite")).toBeGreaterThan(100);
  });

  it("selects on click, not after a drag", () => {
    const onSelect = vi.fn();
    render(<BubblePile items={["React"]} onSelect={onSelect} />);
    fall();
    const el = bubble("React");
    pointer("pointerdown", el, 100, 350);
    expect(el.dataset.held).toBe("true");
    pointer("pointermove", el, 200, 200);
    pointer("pointerup", el, 200, 200);
    fireEvent.click(el, { detail: 1 });
    expect(el.dataset.held).toBeUndefined();
    expect(onSelect).not.toHaveBeenCalled();
    pointer("pointerdown", el, 100, 350);
    pointer("pointerup", el, 101, 350);
    fireEvent.click(el, { detail: 1 });
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("React", 0);
  });

  it("is one tab stop, with arrows to move and toss", () => {
    render(<BubblePile items={["A", "B", "C"]} />);
    fall();
    expect(["A", "B", "C"].map((n) => bubble(n).tabIndex)).toEqual([0, -1, -1]);
    act(() => bubble("A").focus());
    fireEvent.keyDown(bubble("A"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(bubble("B"));
    expect(["A", "B", "C"].map((n) => bubble(n).tabIndex)).toEqual([-1, 0, -1]);
    const rest = y("B");
    fireEvent.keyDown(bubble("B"), { key: "ArrowUp" });
    vi.advanceTimersByTime(200);
    expect(y("B")).toBeLessThan(rest - 40);
  });

  it("shows a settled, motionless pile with reduced motion", () => {
    reduced = true;
    render(<BubblePile items={["React"]} />);
    expect(y("React")).toBeGreaterThan(200);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("renders its content on the server", () => {
    const html = renderToString(<BubblePile items={[{ id: 7, name: "Seven" }]}>{(item) => item.name}</BubblePile>);
    expect(html).toContain("Seven");
  });
});
