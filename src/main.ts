// Puts the pieces together: the rules (game/), the screen, the platform (platform/gameduck.ts) and
// the prompt panel (make/).

import "./styles.css";
import { BRIDGE_URL } from "./build";
import { createGame, update } from "./game/game";
import { createInput } from "./game/input";
import { fit, render, toWorld, type View } from "./game/render";
import { createHttpClient, createMockClient } from "./make/client";
import { mountPanel } from "./make/panel";
import { handoffToken, myBest, submitScore, track } from "./platform/gameduck";

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
const ctx = canvas.getContext("2d")!;
const ui = document.querySelector<HTMLElement>("#ui")!;

/** A value that stays in this browser, for a player who is not signed in on GameDuck. */
function guestId(): string | null {
  try {
    let id = localStorage.getItem("gmg.guest");
    if (!id || !/^[A-Za-z0-9_-]{6,64}$/.test(id)) {
      id = crypto.randomUUID().replace(/-/g, "");
      localStorage.setItem("gmg.guest", id);
    }
    return id;
  } catch {
    return null;
  }
}

const client = BRIDGE_URL ? createHttpClient(BRIDGE_URL, { handoff: handoffToken, guestId: handoffToken ? null : guestId() }) : createMockClient();

const state = createGame("loading");
let view: View = fit(1, 1);
let width = 1;
let height = 1;
let best = 0;
let touch = matchMedia("(pointer: coarse)").matches;

const panel = mountPanel(ui, {
  client,
  onToggle: () => input.reset(),
  onSent: () => track("prompt_sent"),
});

const input = createInput(
  canvas,
  (x, y) => {
    const box = canvas.getBoundingClientRect();
    return toWorld(view, x - box.left, y - box.top);
  },
  () => !panel.open,
);
canvas.addEventListener("pointerdown", (e) => {
  touch = e.pointerType === "touch";
});

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  view = fit(width, height);
}
new ResizeObserver(resize).observe(canvas);
resize();

void myBest().then((b) => {
  if (b !== null) best = Math.max(best, b);
});

// GameDuck shows the game in a frame: ask for the keyboard, so keys work before the first click.
window.focus();

let last = performance.now();
function frame(now: number) {
  // A step never covers more than 50 ms, so a tab that was in the background does not jump ahead.
  // Loading goes by the real time instead: it goes on in the background and under the panel.
  const loading = state.phase === "loading";
  const passed = (now - last) / 1000;
  const dt = loading ? passed : Math.min(0.05, passed);
  last = now;
  // The game waits while the panel is open: no monster moves under it.
  if (loading || !panel.open) {
    const before = state.phase;
    const result = update(state, input.read(), dt, Math.random);
    if (before !== "playing" && state.phase === "playing") track("round_start");
    if (result.ended) {
      best = Math.max(best, state.score);
      track("round_end", { score: state.score, won: state.won, level: state.rpg.level });
      void submitScore(state.score).then((b) => {
        if (b !== null) best = Math.max(best, b);
      });
    }
  }
  render(ctx, width, height, view, state, { best, clock: now / 1000, touch });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
