// Draws going home: the button for it, and the switched-off screen with the hero asleep at home.

import { HOME_BUTTON, HOME_OFF_SECONDS, WORLD, type GameState } from "./game";
import { roundRect } from "./render";
import { DARK, DIM, GOLD, houseIcon, INK, power, RED } from "./renderIcons";

const NIGHT = "#0a0b11";

export function drawHomeButton(ctx: CanvasRenderingContext2D, state: GameState): void {
  const b = HOME_BUTTON;
  const asked = state.homeAsk > 0;
  roundRect(ctx, b.x, b.y, b.width, b.height, 14);
  ctx.fillStyle = asked ? RED : "rgba(28, 32, 48, 0.88)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = asked ? RED : "#4a5278";
  ctx.stroke();
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  if (asked) power(ctx, x, y, 28, DARK);
  else houseIcon(ctx, x, y, 28, INK);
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
  // The hero behind the window, eyes closed; its dreams go up as bubbles.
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
    ctx.strokeStyle = DIM;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(46 + t * 16, -34 - t * 38, 2 + t * 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The field once the game is off: the picture shuts like an old television, then home at night.
 * The power sign under it switches it on again.
 */
export function drawOff(ctx: CanvasRenderingContext2D, state: GameState, clock: number): void {
  const cx = WORLD.width / 2;
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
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
  house(ctx, cx, 370, 3, clock);
  ctx.globalAlpha = 0.7 + 0.3 * Math.sin(clock * 4);
  power(ctx, cx, 480, 70, GOLD);
  ctx.globalAlpha = 1;
}
