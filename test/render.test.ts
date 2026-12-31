import { describe, expect, it } from "vitest";
import { createGame, DEADLY_POOPS, startRound, type GameState } from "../src/game/game";
import { fit, render } from "../src/game/render";

/** Everything written by one frame, and how many shapes it filled, on a canvas that only listens. */
function frame(state: GameState, width: number, height: number, touch: boolean) {
  const words: string[] = [];
  let shapes = 0;
  const ctx = new Proxy({ globalAlpha: 1 } as Record<string | symbol, unknown>, {
    get(target, key) {
      if (key === "fillText" || key === "strokeText") return (s: string) => words.push(s);
      if (key === "fill" || key === "fillRect") return () => shapes++;
      if (key === "createLinearGradient") return () => ({ addColorStop: () => {} });
      return key in target ? target[key] : () => {};
    },
  }) as unknown as CanvasRenderingContext2D;
  render(ctx, width, height, fit(width, height), state, { best: 230, clock: 1, touch });
  return { words, shapes };
}

describe("a screen with no writing but the points", () => {
  const playing = createGame();
  startRound(playing, () => 0.3);
  const busy: GameState = {
    ...playing,
    villain: { x: 300, y: 200, goal: { x: 400, y: 200 }, stay: 5, nextThrow: 1 },
    poops: [{ x: 200, y: 200, from: { x: 300, y: 200 }, age: 2 }],
    sick: 1,
    gulp: 1,
    homeAsk: 1,
    eaten: 12,
    change: 1,
    size: 1.2,
    rpg: { ...playing.rpg, levelUp: 1, gold: 60, floaters: (["hit", "pain", "gain"] as const).map((tone) => ({ x: 100, y: 200, tone, life: 0.5 })) },
  };
  const states: Record<string, GameState> = {
    title: createGame(),
    playing,
    busy,
    king: { ...busy, rpg: { ...busy.rpg, quest: 3, announce: 1 } },
    won: { ...busy, phase: "over", won: true, villainsEaten: 2, score: 9, rpg: { ...busy.rpg, quest: 4 } },
    slain: { ...busy, phase: "over", dead: true, phaseTime: 2 },
    poisoned: { ...busy, phase: "over", dead: true, poopsEaten: DEADLY_POOPS, phaseTime: 2 },
    off: { ...busy, phase: "off", phaseTime: 5 },
  };

  const written: Record<string, string[]> = { playing: ["0"], busy: ["0"], king: ["0"], won: ["9", "230"], slain: ["0", "230"], poisoned: ["0", "230"] };

  for (const [name, state] of Object.entries(states))
    it(`draws ${name} in pictures only`, () => {
      for (const [width, height] of [[1280, 720], [390, 844]] as const)
        for (const touch of [false, true]) {
          const { words, shapes } = frame(state, width, height, touch);
          // Written twice: the edge, then the digits.
          expect([...new Set(words)]).toEqual(written[name] ?? []);
          expect(shapes).toBeGreaterThan(3);
        }
    });
});
