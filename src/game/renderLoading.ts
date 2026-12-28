// Draws the loading screen a player asked for: 100 seconds of a bar filling up, the hero walking along it.

import { LOADING_SECONDS, WORLD, type GameState } from "./game";
import { roundRect } from "./render";
import { GOLD } from "./renderIcons";

const TRACK = "#2a2f45";
const NIGHT = "#0a0b11";

const BAR = { x: 130, width: WORLD.width - 260, height: 30 } as const;

/** `hero` draws the hero, twice its size, standing at a point. */
export function drawLoading(ctx: CanvasRenderingContext2D, state: GameState, clock: number, hero: (x: number, y: number) => void): void {
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  const done = Math.min(1, state.phaseTime / LOADING_SECONDS);
  const y = 340;
  roundRect(ctx, BAR.x, y, BAR.width, BAR.height, BAR.height / 2);
  ctx.fillStyle = TRACK;
  ctx.fill();
  // Never narrower than its round ends.
  const filled = BAR.height + (BAR.width - BAR.height) * done;
  roundRect(ctx, BAR.x, y, filled, BAR.height, BAR.height / 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  hero(BAR.x + filled - BAR.height / 2, y - 44 - Math.abs(Math.sin(clock * 6)) * 5);
}
