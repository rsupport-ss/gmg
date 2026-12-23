// Keys and pointer → what the rules call Input. A player asked for the walking keys to be ` 0 ; 6
// instead of the arrows and the mouse: each walks to the side of the keyboard it lies on. Another
// asked for Scroll Lock instead of the left mouse button: the mouse only points, and Scroll Lock presses
// what it points at. A finger still presses and leads the hero, as a phone has no such keys.

import type { Input, Vec } from "./game";

const KEYS: Record<string, Vec> = {
  Backquote: { x: -1, y: 0 },
  Digit0: { x: 1, y: 0 },
  Digit6: { x: 0, y: -1 },
  Semicolon: { x: 0, y: 1 },
};
/** The same keys in words, for the hints on the screen. */
export const KEYS_HINT = "[ ` ] 왼쪽  [ 0 ] 오른쪽  [ 6 ] 위  [ ; ] 아래";
/** The key that clicks, in words. */
export const CLICK_HINT = "Scroll Lock";

export interface InputSource {
  /** The input for this step. `action` is true once per press. */
  read(): Input;
  /** Forget held keys and pointers (the game lost focus, or a panel opened over it). */
  reset(): void;
}

/** `toWorld` turns a pointer position on the page into a point in the game's world. */
export function createInput(canvas: HTMLCanvasElement, toWorld: (clientX: number, clientY: number) => Vec, enabled: () => boolean): InputSource {
  const held = new Set<string>();
  let target: Vec | null = null;
  let pointerId: number | null = null;
  let action = false;
  let press: Vec | null = null;
  let home = false;
  /** Where the mouse is on the page, or null while it is not over the game. */
  let mouse: { x: number; y: number } | null = null;

  const on = (e: Event, selector: string) => e.target instanceof HTMLElement && e.target.closest(selector) !== null;
  const typing = (e: Event) => on(e, "input, textarea, [contenteditable]");

  window.addEventListener("keydown", (e) => {
    if (!enabled() || typing(e)) return;
    if (e.code in KEYS) {
      // With these it is the browser's own shortcut, such as Ctrl+0 for the zoom.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      held.add(e.code);
      e.preventDefault();
    } else if (e.code === "ScrollLock" || e.key === "ScrollLock") {
      if (e.repeat) return;
      // Without a mouse over the game it is a plain press, like the space bar.
      action = true;
      press = mouse && toWorld(mouse.x, mouse.y);
      e.preventDefault();
    } else if ((e.code === "Space" || e.code === "Enter") && !e.repeat && !on(e, "button")) {
      // On a focused button these press the button. Walking keys mean nothing there, so they still walk:
      // closing the panel leaves the focus on its button.
      action = true;
      press = null;
      e.preventDefault();
    } else if (e.code === "KeyH" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      home = true;
      e.preventDefault();
    }
  });
  window.addEventListener("keyup", (e) => held.delete(e.code));
  window.addEventListener("blur", () => reset());

  canvas.addEventListener("pointerdown", (e) => {
    // A mouse click does nothing in the game but give it the keyboard.
    if (!enabled() || e.pointerType === "mouse") return;
    pointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    press = toWorld(e.clientX, e.clientY);
    target = press;
    action = true;
    e.preventDefault();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") mouse = { x: e.clientX, y: e.clientY };
    else if (e.pointerId === pointerId) target = toWorld(e.clientX, e.clientY);
  });
  canvas.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") mouse = null;
  });
  const release = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    target = null;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  function reset() {
    held.clear();
    target = null;
    pointerId = null;
    action = false;
    press = null;
    home = false;
  }

  return {
    read() {
      const dir = { x: 0, y: 0 };
      for (const code of held) {
        dir.x += KEYS[code]!.x;
        dir.y += KEYS[code]!.y;
      }
      const input: Input = { dir, target, action, press, home };
      action = false;
      home = false;
      press = null;
      return input;
    },
    reset,
  };
}
