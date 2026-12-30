// PROTECTED: a player's prompt may not change this file (scripts/guard.mjs). A round starts when it is
// asked for, answers the controls, and is not over before anyone could play.

import { describe, expect, it } from "vitest";
import { createGame, update, type GameState, type Input } from "../../src/game/game";

const still: Input = { dir: { x: 0, y: 0 }, target: null, action: false, press: null, home: false };
const STEP = 1 / 60;

function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function play(state: GameState, input: Input, seconds: number, random: () => number) {
  for (let t = 0; t < seconds; t += STEP) update(state, input, STEP, random);
}
function opened(random: () => number) {
  const state = createGame();
  // Whoever opens the game reads the title for a second, then presses.
  play(state, still, 1, random);
  update(state, { ...still, action: true }, STEP, random);
  return state;
}

describe("the game can be played", () => {
  it("starts a round at the first press, with no wait", () => {
    expect(opened(seeded(7)).phase).toBe("playing");
  });

  it("is still being played after five seconds of doing nothing, whatever the luck", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const random = seeded(seed * 7919);
      const state = opened(random);
      play(state, still, 5, random);
      expect(state.phase, `seed ${seed}`).toBe("playing");
    }
  });

  it.each([
    [{ x: 1, y: 0 }],
    [{ x: -1, y: 0 }],
    [{ x: 0, y: 1 }],
    [{ x: 0, y: -1 }],
  ])("walks towards %o with keys and with the pointer", (dir) => {
    for (const how of ["keys", "pointer"] as const) {
      const random = seeded(7);
      const state = opened(random);
      const from = { ...state.player };
      const input = how === "keys" ? { ...still, dir } : { ...still, target: { x: from.x + dir.x * 200, y: from.y + dir.y * 200 } };
      play(state, input, 0.5, random);
      const went = (state.player.x - from.x) * dir.x + (state.player.y - from.y) * dir.y;
      expect(went, how).toBeGreaterThan(30);
    }
  });
});
