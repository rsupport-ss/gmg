import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInput, type InputSource } from "../src/game/input";

/** Just enough of a page for the listeners. */
class Page extends EventTarget {
  setPointerCapture() {}
}

let page: Page;
let canvas: Page;
let input: InputSource;

const fire = (on: Page, type: string, props: object) => {
  const e = Object.assign(new Event(type, { cancelable: true }), props);
  on.dispatchEvent(e);
  return e;
};

beforeEach(() => {
  page = new Page();
  canvas = new Page();
  vi.stubGlobal("window", page);
  vi.stubGlobal("HTMLElement", class {});
  input = createInput(canvas as unknown as HTMLCanvasElement, (x, y) => ({ x, y }), () => true);
});
afterEach(() => vi.unstubAllGlobals());

describe("walking controls", () => {
  it.each([
    ["Backquote", { x: -1, y: 0 }],
    ["Digit0", { x: 1, y: 0 }],
    ["Digit6", { x: 0, y: -1 }],
    ["Semicolon", { x: 0, y: 1 }],
  ])("%s walks while it is held", (code, dir) => {
    fire(page, "keydown", { code });
    expect(input.read().dir).toEqual(dir);
    fire(page, "keyup", { code });
    expect(input.read().dir).toEqual({ x: 0, y: 0 });
  });

  it("no longer walks with the arrows or WASD", () => {
    for (const code of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD"]) {
      fire(page, "keydown", { code });
      expect(input.read().dir).toEqual({ x: 0, y: 0 });
    }
  });

  it("leaves browser shortcuts alone", () => {
    const e = fire(page, "keydown", { code: "Digit0", ctrlKey: true });
    expect(e.defaultPrevented).toBe(false);
    expect(input.read().dir).toEqual({ x: 0, y: 0 });
  });

  it("does nothing on a mouse click", () => {
    fire(canvas, "pointerdown", { pointerId: 1, pointerType: "mouse", button: 0, clientX: 5, clientY: 6 });
    expect(input.read()).toMatchObject({ target: null, action: false, press: null });
  });

  it("clicks where the mouse points with Scroll Lock, once per press", () => {
    fire(canvas, "pointermove", { pointerId: 1, pointerType: "mouse", clientX: 50, clientY: 60 });
    fire(page, "keydown", { code: "ScrollLock" });
    expect(input.read()).toMatchObject({ target: null, action: true, press: { x: 50, y: 60 } });
    fire(page, "keydown", { code: "ScrollLock", repeat: true });
    expect(input.read()).toMatchObject({ action: false, press: null });
  });

  it("is a plain press with Scroll Lock while the mouse is not over the game", () => {
    fire(canvas, "pointermove", { pointerId: 1, pointerType: "mouse", clientX: 50, clientY: 60 });
    fire(canvas, "pointerleave", { pointerId: 1, pointerType: "mouse" });
    fire(page, "keydown", { code: "ScrollLock" });
    expect(input.read()).toMatchObject({ action: true, press: null });
  });

  it("walks to a finger", () => {
    fire(canvas, "pointerdown", { pointerId: 1, pointerType: "touch", clientX: 5, clientY: 6 });
    expect(input.read()).toMatchObject({ target: { x: 5, y: 6 }, action: true, press: { x: 5, y: 6 } });
    fire(canvas, "pointermove", { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 60 });
    expect(input.read().target).toEqual({ x: 50, y: 60 });
    fire(canvas, "pointerup", { pointerId: 1, pointerType: "touch" });
    expect(input.read().target).toBeNull();
  });
});
