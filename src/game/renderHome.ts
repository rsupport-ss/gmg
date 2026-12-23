// Draws going home: the button for it, and the switched-off screen with the hero asleep at home.

import { HOME_BUTTON, HOME_OFF_SECONDS, WORLD, type GameState } from "./game";
import { CLICK_HINT } from "./input";
import { roundRect, text } from "./render";

const INK = "#f4f1e8";
const DIM = "#9aa0b8";
const GOLD = "#ffd166";
const RED = "#ff7b6b";
const DARK = "#11131c";
const NIGHT = "#0a0b11";

export function drawHomeButton(ctx: CanvasRenderingContext2D, state: GameState, touch: boolean): void {
  const b = HOME_BUTTON;
  const asked = state.homeAsk > 0;
  roundRect(ctx, b.x, b.y, b.width, b.height, 14);
  ctx.fillStyle = asked ? RED : "rgba(28, 32, 48, 0.88)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = asked ? RED : "#4a5278";
  ctx.stroke();
  const label = asked ? "한 번 더: 끄기" : touch ? "🏠 집에 가기" : "🏠 집에 가기 (H)";
  text(ctx, label, b.x + b.width / 2, b.y + b.height / 2 + 1, 18, asked ? DARK : INK, "center", 700);
}

/** A little house at night, its window lit, standing on (x, y). */
function house(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, clock: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#6b4d3a";
  ctx.fillRect(18, -72, 10, 22);
  ctx.fillStyle = "#3a3f5c";
  ctx.fillRect(-36, -40, 72, 40);
  ctx.fillStyle = "#8a4b4b";
  ctx.beginPath();
  ctx.moveTo(-46, -38);
  ctx.lineTo(0, -76);
  ctx.lineTo(46, -38);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#6b4d3a";
  ctx.fillRect(-26, -26, 16, 26);
  ctx.fillStyle = GOLD;
  ctx.fillRect(4, -29, 22, 18);
  // The hero behind the window, eyes closed.
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(8, -19);
  ctx.lineTo(13, -19);
  ctx.moveTo(17, -19);
  ctx.lineTo(22, -19);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const t = (clock * 0.35 + i / 3) % 1;
    ctx.globalAlpha = Math.sin(t * Math.PI);
    text(ctx, "z", 48 + t * 16, -34 - t * 38, 9 + t * 7, DIM, "center", 800);
  }
  ctx.restore();
}

/**
 * The field once the game is off: the picture shuts like an old television, then home at night.
 * `recipe` draws the recipe when its place is on the field, or is null when it is around it.
 */
export function drawOff(ctx: CanvasRenderingContext2D, state: GameState, clock: number, touch: boolean, recipe: (() => void) | null): void {
  const cx = WORLD.width / 2;
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  recipe?.();
  const t = Math.min(1, state.phaseTime / HOME_OFF_SECONDS);
  if (t < 1) {
    // First down to a line, then the line to a point.
    const h = Math.max(4, WORLD.height * (1 - t / 0.6));
    const w = t < 0.6 ? WORLD.width : WORLD.width * (1 - (t - 0.6) / 0.4);
    ctx.globalAlpha = 0.25 + 0.5 * t;
    ctx.fillStyle = "#c3c6d4";
    ctx.fillRect(cx - w / 2, (WORLD.height - h) / 2, w, h);
    ctx.globalAlpha = 1;
    return;
  }
  const small = recipe !== null;
  text(ctx, "집에 도착! 게임 꺼짐", cx, small ? 40 : 110, small ? 32 : 54, INK, "center", 800);
  text(ctx, `이번 모험 ${state.score}점 · Lv.${state.rpg.level} 용사`, cx, small ? 76 : 170, small ? 18 : 26, DIM);
  house(ctx, cx, small ? 536 : 430, small ? 1.15 : 2.5, clock);
  text(ctx, touch ? "화면을 눌러 다시 켜기" : `${CLICK_HINT} 또는 스페이스로 다시 켜기`, cx, small ? 568 : 500, small ? 20 : 28, GOLD, "center", 700);
}
