import { describe, expect, it } from "vitest";
import { createGame, startRound, type GameState } from "../src/game/game";
import { RECIPE } from "../src/game/recipe";
import { fit, render } from "../src/game/render";

/** Everything written by one frame, on a canvas that only listens. */
function written(state: GameState, width: number, height: number): string {
  const words: string[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(target, key) {
      if (key === "measureText") return (s: string) => ({ width: s.length * 16 });
      if (key === "fillText") return (s: string) => words.push(s);
      if (key === "createLinearGradient") return () => ({ addColorStop: () => {} });
      return key in target ? target[key] : () => {};
    },
  }) as unknown as CanvasRenderingContext2D;
  render(ctx, width, height, fit(width, height), state, { best: 0, clock: 0, touch: false });
  return words.join("\n");
}

describe("the cheesecake recipe", () => {
  const over = createGame();
  startRound(over, () => 0.3);
  over.phase = "over";
  const dead: GameState = { ...over, dead: true, phaseTime: 2 };
  const playing: GameState = { ...over, phase: "playing" };

  for (const [shape, width, height] of [["wide", 1280, 720], ["tall", 390, 844], ["square", 600, 600]] as const)
    it(`is all on a ${shape} screen in every phase`, () => {
      for (const state of [createGame(), playing, over, dead]) {
        const words = written(state, width, height);
        expect(words).toContain(RECIPE.title);
        for (const [name, amount] of RECIPE.ingredients) {
          expect(words).toContain(name);
          expect(words).toContain(amount);
        }
        for (const step of RECIPE.steps) expect(words).toContain(step);
      }
    });
});
