// PROTECTED: a player's prompt may not change this file (scripts/guard.mjs). Whoever opens the game
// must be able to play it with what they try first.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInput, type InputSource } from "../../src/game/input";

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

describe("basic controls", () => {
  it.each([
    ["ArrowLeft", { x: -1, y: 0 }],
    ["ArrowRight", { x: 1, y: 0 }],
    ["ArrowUp", { x: 0, y: -1 }],
    ["ArrowDown", { x: 0, y: 1 }],
    ["KeyA", { x: -1, y: 0 }],
    ["KeyD", { x: 1, y: 0 }],
    ["KeyW", { x: 0, y: -1 }],
    ["KeyS", { x: 0, y: 1 }],
  ])("%s walks while it is held", (code, dir) => {
    fire(page, "keydown", { code });
    expect(input.read().dir).toEqual(dir);
    expect(input.read().dir).toEqual(dir);
    fire(page, "keyup", { code });
    expect(input.read().dir).toEqual({ x: 0, y: 0 });
  });

  it.each(["mouse", "touch", "pen"])("a %s presses where it points and leads the hero while it is held", (pointerType) => {
    fire(canvas, "pointerdown", { pointerId: 1, pointerType, button: 0, clientX: 5, clientY: 6 });
    expect(input.read()).toMatchObject({ target: { x: 5, y: 6 }, action: true, press: { x: 5, y: 6 } });
    fire(canvas, "pointermove", { pointerId: 1, pointerType, clientX: 50, clientY: 60 });
    expect(input.read()).toMatchObject({ target: { x: 50, y: 60 }, action: false });
    fire(canvas, "pointerup", { pointerId: 1, pointerType });
    expect(input.read().target).toBeNull();
  });

  it.each(["Space", "Enter"])("%s presses once", (code) => {
    fire(page, "keydown", { code });
    expect(input.read()).toMatchObject({ action: true, press: null });
    fire(page, "keydown", { code, repeat: true });
    expect(input.read().action).toBe(false);
  });

  it("leaves browser shortcuts alone", () => {
    const e = fire(page, "keydown", { code: "KeyS", ctrlKey: true });
    expect(e.defaultPrevented).toBe(false);
    expect(input.read().dir).toEqual({ x: 0, y: 0 });
  });
});
