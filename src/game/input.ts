// Keys and pointer → what the rules call Input. Touch works the same as a mouse: hold and the
// hero walks to the finger. These basic controls are protected (test/guard/): a prompt may add
// controls, but the arrows, WASD, the mouse and touch always keep working.

import type { Input, Vec } from "./game";

/** The title shows them on a keyboard (renderIcons.ts). */
const KEYS: Record<string, Vec> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
  KeyW: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
};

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

  const on = (e: Event, selector: string) => e.target instanceof HTMLElement && e.target.closest(selector) !== null;
  const typing = (e: Event) => on(e, "input, textarea, [contenteditable]");

  window.addEventListener("keydown", (e) => {
    if (!enabled() || typing(e)) return;
    if (e.code in KEYS) {
      // With these it is the browser's own shortcut, such as Ctrl+S.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      held.add(e.code);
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
    if (!enabled()) return;
    pointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    target = toWorld(e.clientX, e.clientY);
    action = true;
    press = target;
    e.preventDefault();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId === pointerId) target = toWorld(e.clientX, e.clientY);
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
