// Draws the loading screen a player asked for: 100 seconds of a bar filling up, the hero walking along it.

import { LOADING_SECONDS, WORLD, type GameState } from "./game";
import { roundRect, text } from "./render";

const INK = "#f4f1e8";
const DIM = "#9aa0b8";
const GOLD = "#ffd166";
const TRACK = "#2a2f45";
const NIGHT = "#0a0b11";

const TIPS = ["별 닦는 중", "똥 치우는 중", "빌런 깨우는 중", "몬스터 줄 세우는 중", "공룡 옷 다리는 중", "마왕 화장 고치는 중", "치즈 케이크 굽는 중", "용사 신발 끈 묶는 중"];
/** Seconds each line stays. */
const TIP_SECONDS = 5;
const BAR = { x: 130, width: WORLD.width - 260, height: 22 } as const;

/**
 * `recipe` draws the recipe when its place is on the field, or is null when it is around it.
 * `hero` draws the hero standing at a point.
 */
export function drawLoading(ctx: CanvasRenderingContext2D, state: GameState, clock: number, recipe: (() => void) | null, hero: (x: number, y: number) => void): void {
  const cx = WORLD.width / 2;
  const small = recipe !== null;
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  recipe?.();

  const done = Math.min(1, state.phaseTime / LOADING_SECONDS);
  const left = Math.max(0, Math.ceil(LOADING_SECONDS - state.phaseTime));
  const tip = TIPS[Math.floor(state.phaseTime / TIP_SECONDS) % TIPS.length]!;
  text(ctx, "로딩 중", cx, small ? 40 : 120, small ? 32 : 60, INK, "center", 800);
  text(ctx, tip, cx, small ? 78 : 190, small ? 19 : 32, DIM);

  const y = small ? 520 : 370;
  roundRect(ctx, BAR.x, y, BAR.width, BAR.height, BAR.height / 2);
  ctx.fillStyle = TRACK;
  ctx.fill();
  // Never narrower than its round ends.
  const filled = BAR.height + (BAR.width - BAR.height) * done;
  roundRect(ctx, BAR.x, y, filled, BAR.height, BAR.height / 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  hero(BAR.x + filled - BAR.height / 2, y - 20 - Math.abs(Math.sin(clock * 6)) * 5);
  text(ctx, `${Math.floor(done * 100)}% · ${left}초 남음`, cx, small ? 568 : 450, small ? 20 : 36, GOLD, "center", 700);
}
