// The screen has no words: a player asked for all writing to go. What the words told is told by these small pictures.

import { roundRect } from "./render";

export const INK = "#f4f1e8";
export const DIM = "#9aa0b8";
export const GOLD = "#ffd166";
export const RED = "#ff7b6b";
export const DARK = "#11131c";
export const MINT = "#7ee0c3";
export const GREEN = "#4fb86a";
export const BLUE = "#5cc8e8";

type Ctx = CanvasRenderingContext2D;

/** Draws with (x, y) as the origin and `scale` as the size of 1. */
export function at(ctx: Ctx, x: number, y: number, scale: number, draw: () => void) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  draw();
  ctx.restore();
}

/** All icons are about `size` wide and tall, centered on (x, y). */
export function heart(ctx: Ctx, x: number, y: number, size: number, color = RED) {
  at(ctx, x, y, size / 20, () => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.bezierCurveTo(-16, -2, -8, -14, 0, -5);
    ctx.bezierCurveTo(8, -14, 16, -2, 0, 9);
    ctx.fill();
  });
}

export function coin(ctx: Ctx, x: number, y: number, size: number) {
  at(ctx, x, y, size / 20, () => {
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#a9762a";
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/** A sword standing on its point's other end, in the color of its blade. */
export function sword(ctx: Ctx, x: number, y: number, size: number, blade: string) {
  at(ctx, x, y, size / 20, () => {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(-2.4, 4);
    ctx.lineTo(-2.4, -9);
    ctx.lineTo(0, -12);
    ctx.lineTo(2.4, -9);
    ctx.lineTo(2.4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(-6, 3, 12, 2.6);
    ctx.fillStyle = "#8a5a35";
    ctx.fillRect(-1.5, 5.6, 3, 6);
  });
}

export function crown(ctx: Ctx, x: number, y: number, size: number) {
  at(ctx, x, y, size / 20, () => {
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    for (const [px, py] of [[-9, 7], [-10, -5], [-4, 0], [0, -8], [4, 0], [10, -5], [9, 7]] as const) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fill();
  });
}

export function trophy(ctx: Ctx, x: number, y: number, size: number, color: string) {
  at(ctx, x, y, size / 20, () => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -5, 7.5, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, -9);
    ctx.lineTo(6, -9);
    ctx.quadraticCurveTo(6, 2, 0, 3);
    ctx.quadraticCurveTo(-6, 2, -6, -9);
    ctx.fill();
    ctx.fillRect(-1.2, 2, 2.4, 4);
    ctx.fillRect(-5, 6, 10, 3);
  });
}

export function houseIcon(ctx: Ctx, x: number, y: number, size: number, color: string) {
  at(ctx, x, y, size / 20, () => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [px, py] of [[-10, 0], [0, -9], [10, 0], [7, 0], [7, 9], [2.5, 9], [2.5, 3], [-2.5, 3], [-2.5, 9], [-7, 9], [-7, 0]] as const) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fill();
  });
}

/** The on/off sign. */
export function power(ctx: Ctx, x: number, y: number, size: number, color: string) {
  at(ctx, x, y, size / 20, () => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 1, 7.5, -Math.PI * 0.3, Math.PI * 1.3);
    ctx.moveTo(0, -9);
    ctx.lineTo(0, 0);
    ctx.stroke();
  });
}

/** An arrow going round: once more. */
export function again(ctx: Ctx, x: number, y: number, size: number, color: string) {
  at(ctx, x, y, size / 20, () => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 7, -Math.PI * 0.15, Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-1, -12);
    ctx.lineTo(6.5, -6.5);
    ctx.lineTo(-1.5, -2);
    ctx.closePath();
    ctx.fill();
  });
}

/** An arrow turned by `turn` from pointing right. */
export function arrow(ctx: Ctx, x: number, y: number, size: number, turn: number, color: string) {
  at(ctx, x, y, size / 20, () => {
    ctx.rotate(turn);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [px, py] of [[-9, -3], [0, -3], [0, -9], [10, 0], [0, 9], [0, 3], [-9, 3]] as const) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fill();
  });
}

/** Points: the only thing on the screen that is written. `y` is the middle of the digits. */
export function number(ctx: Ctx, value: number, x: number, y: number, size: number, align: CanvasTextAlign, color: string) {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  // An edge, as the mountains behind it change color.
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
  ctx.strokeText(String(value), x, y);
  ctx.fillStyle = color;
  ctx.fillText(String(value), x, y);
}

/** `count` little plates in a row from x, the first `full` of them lit. */
export function pips(ctx: Ctx, x: number, y: number, width: number, height: number, count: number, full: number, color: string) {
  const step = width / count;
  const gap = Math.min(3, step * 0.25);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = i < full ? color : "rgba(0, 0, 0, 0.5)";
    ctx.fillRect(x + i * step, y, step - gap, height);
  }
}

/** A finger's touch: a dot with rings going out from it. */
export function tap(ctx: Ctx, x: number, y: number, size: number, clock: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, size * 0.2, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 2; i++) {
    const t = (clock * 0.7 + i / 2) % 1;
    ctx.globalAlpha = 1 - t;
    ctx.beginPath();
    ctx.arc(x, y, size * (0.2 + t * 0.3), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Blank keys as [x, y, how many, width], in widths of a key. */
const KEY_ROWS = [
  [0, 0, 1, 1], [2, 0, 4, 1], [6.5, 0, 4, 1], [11, 0, 4, 1], [15.25, 0, 3, 1],
  [0, 1.3, 13, 1], [13, 1.3, 1, 2],
  [0, 2.3, 1, 1.5], [1.5, 2.3, 12, 1], [13.5, 2.3, 1, 1.5],
  [0, 3.3, 1, 1.75], [1.75, 3.3, 11, 1], [12.75, 3.3, 1, 2.25],
  [0, 4.3, 1, 2.25], [2.25, 4.3, 10, 1], [12.25, 4.3, 1, 2.75],
  [0, 5.3, 3, 1.25], [3.75, 5.3, 1, 6.25], [10, 5.3, 4, 1.25],
] as const;
export const KEYBOARD_WIDTH = 18.25;
export const KEYBOARD_HEIGHT = 6.3;

/**
 * A keyboard with the game's keys lit (input.ts): WASD and the arrows walk, the space bar presses,
 * H goes home. A mouse lies to its right, its left button lit. The keyboard's left top corner is
 * (x, y), a key is `unit` wide.
 */
export function keyboard(ctx: Ctx, x: number, y: number, unit: number, home: boolean) {
  const key = (kx: number, ky: number, w: number, color: string) => {
    roundRect(ctx, x + kx * unit, y + ky * unit, (w - 0.12) * unit, 0.88 * unit, unit * 0.16);
    ctx.fillStyle = color;
    ctx.fill();
  };
  for (const [kx, ky, count, w] of KEY_ROWS) for (let i = 0; i < count; i++) key(kx + i * w, ky, w, "rgba(154, 160, 184, 0.28)");
  const mid = (k: number, w = 1) => (k + (w - 0.12) / 2) * unit;
  for (const [kx, ky, turn] of [
    [1.75, 3.3, Math.PI], [2.5, 2.3, -Math.PI / 2], [3.75, 3.3, 0], [2.75, 3.3, Math.PI / 2],
    [15.25, 5.3, Math.PI], [16.25, 4.3, -Math.PI / 2], [17.25, 5.3, 0], [16.25, 5.3, Math.PI / 2],
  ] as const) {
    key(kx, ky, 1, GOLD);
    arrow(ctx, x + mid(kx), y + mid(ky), unit * 0.68, turn, DARK);
  }
  key(3.75, 5.3, 6.25, MINT);
  ctx.fillStyle = DARK;
  ctx.beginPath();
  ctx.arc(x + mid(3.75, 6.25), y + mid(5.3), unit * 0.2, 0, Math.PI * 2);
  ctx.fill();
  if (home) {
    key(6.75, 3.3, 1, RED);
    houseIcon(ctx, x + mid(6.75), y + mid(3.3), unit * 0.65, DARK);
  }
  const mx = x + 19.4 * unit;
  const my = y + 1.6 * unit;
  roundRect(ctx, mx, my, 2.9 * unit, 4.5 * unit, 1.4 * unit);
  ctx.fillStyle = "rgba(154, 160, 184, 0.45)";
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, 1.35 * unit, 1.8 * unit);
  ctx.clip();
  roundRect(ctx, mx, my, 2.9 * unit, 4.5 * unit, 1.4 * unit);
  ctx.fillStyle = MINT;
  ctx.fill();
  ctx.restore();
}
