// Draws the background a player asked for: deep in the mountains. Sky, far peaks, misty ridges and pines at the
// top, then the slope the adventure is on. It is only a picture: the hero walks over all of it.

import { WORLD } from "./game";

/** The colors of one place. Dark, so the recipe and the words on it stay readable. */
export interface MountainColors {
  sky: string;
  /** The sky just above the peaks. */
  glow: string;
  moon: string;
  peak: string;
  snow: string;
  /** From far to near. */
  ridges: readonly [string, string];
  pine: string;
  ground: string;
  /** Grass, and the edges of rocks. */
  mark: string;
  rock: string;
}

/** Where the slope begins, under the ridges. */
const SLOPE = 236;

/** The same "random" number, 0..1, for the same `n`: the land must not change between two frames. */
function chance(n: number): number {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Peaks as [x, y of the top, half of the width at the foot]. */
const PEAKS = [
  [90, 92, 190],
  [300, 58, 220],
  [520, 104, 180],
  [720, 44, 240],
  [915, 88, 190],
] as const;
const PEAK_FOOT = 215;

function peaks(ctx: CanvasRenderingContext2D, c: MountainColors) {
  for (const [x, top, half] of PEAKS) {
    ctx.fillStyle = c.peak;
    ctx.beginPath();
    ctx.moveTo(x - half, PEAK_FOOT);
    ctx.lineTo(x, top);
    ctx.lineTo(x + half, PEAK_FOOT);
    ctx.closePath();
    ctx.fill();
    // Snow down to a jagged line, its sides on the sides of the peak.
    const deep = (PEAK_FOOT - top) * 0.3;
    const w = half * 0.3;
    ctx.fillStyle = c.snow;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + w, top + deep);
    ctx.lineTo(x + w * 0.5, top + deep * 0.75);
    ctx.lineTo(x + w * 0.15, top + deep * 1.25);
    ctx.lineTo(x - w * 0.3, top + deep * 0.8);
    ctx.lineTo(x - w, top + deep);
    ctx.closePath();
    ctx.fill();
  }
}

const ridgeY = (x: number, base: number, turn: number) => base + Math.sin(x / 83 + turn) * 13 + Math.sin(x / 37 + turn * 2) * 6;

/** A rolling ridge, filled down to the slope. */
function ridge(ctx: CanvasRenderingContext2D, base: number, turn: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, SLOPE + 30);
  for (let x = 0; x <= WORLD.width; x += 12) ctx.lineTo(x, ridgeY(x, base, turn));
  ctx.lineTo(WORLD.width, SLOPE + 30);
  ctx.closePath();
  ctx.fill();
}

/** Adds a pine standing on (x, y) to the path. */
function pine(ctx: CanvasRenderingContext2D, x: number, y: number, h: number) {
  ctx.rect(x - h * 0.04, y - h * 0.2, h * 0.08, h * 0.2);
  for (const [foot, top, half] of [[0.12, 0.55, 0.27], [0.36, 0.78, 0.21], [0.6, 1, 0.14]] as const) {
    ctx.moveTo(x - half * h, y - foot * h);
    ctx.lineTo(x, y - top * h);
    ctx.lineTo(x + half * h, y - foot * h);
    ctx.closePath();
  }
}

function pinesOnRidge(ctx: CanvasRenderingContext2D, base: number, turn: number, gap: number, size: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i * gap < WORLD.width + gap; i++) {
    const x = i * gap + (chance(i + turn * 50) - 0.5) * gap;
    pine(ctx, x, ridgeY(x, base, turn) + 5, size * (0.7 + chance(i + turn * 90) * 0.6));
  }
  ctx.fill();
}

/** Pines at the sides and the foot of the slope, as [x, y, height]: away from the words in the middle. */
const NEAR_PINES = [
  [22, 330, 84],
  [56, 452, 70],
  [18, 566, 96],
  [938, 346, 88],
  [914, 470, 72],
  [944, 584, 100],
  [250, 592, 58],
  [716, 594, 62],
] as const;

/** Rocks on the slope, as [x, y, size]. */
const ROCKS = [
  [150, 520, 20],
  [418, 300, 13],
  [604, 548, 17],
  [842, 408, 21],
  [336, 452, 14],
  [92, 384, 12],
] as const;

function slope(ctx: CanvasRenderingContext2D, c: MountainColors) {
  ctx.fillStyle = c.ground;
  ctx.beginPath();
  ctx.moveTo(0, WORLD.height);
  for (let x = 0; x <= WORLD.width; x += 12) ctx.lineTo(x, ridgeY(x, SLOPE, 4) - 6);
  ctx.lineTo(WORLD.width, WORLD.height);
  ctx.closePath();
  ctx.fill();

  // Tufts of grass, in rows that are not quite straight.
  ctx.strokeStyle = c.mark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 13 * 5; i++) {
    const x = 30 + (i % 13) * 75 + ((i * 37) % 29) - 14;
    const y = 282 + Math.floor(i / 13) * 70 + ((i * 53) % 31) - 15;
    ctx.moveTo(x - 5, y - 5);
    ctx.lineTo(x - 2, y);
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x, y);
    ctx.moveTo(x + 5, y - 5);
    ctx.lineTo(x + 2, y);
  }
  ctx.stroke();

  for (const [x, y, s] of ROCKS) {
    ctx.fillStyle = c.rock;
    ctx.beginPath();
    ctx.moveTo(x - s, y);
    ctx.lineTo(x - s * 0.7, y - s * 0.7);
    ctx.lineTo(x + s * 0.1, y - s);
    ctx.lineTo(x + s * 0.8, y - s * 0.5);
    ctx.lineTo(x + s, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = c.mark;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.7, y - s * 0.7);
    ctx.lineTo(x - s * 0.1, y - s * 0.5);
    ctx.lineTo(x + s * 0.1, y - s);
    ctx.stroke();
  }

  ctx.fillStyle = c.pine;
  ctx.beginPath();
  for (const [x, y, h] of NEAR_PINES) pine(ctx, x, y, h);
  ctx.fill();
}

export function drawMountain(ctx: CanvasRenderingContext2D, c: MountainColors): void {
  const sky = ctx.createLinearGradient(0, 0, 0, PEAK_FOOT);
  sky.addColorStop(0, c.sky);
  sky.addColorStop(1, c.glow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD.width, SLOPE + 30);
  ctx.fillStyle = c.moon;
  ctx.beginPath();
  // Between the hero's numbers and the quest, not under either.
  ctx.arc(282, 30, 15, 0, Math.PI * 2);
  ctx.fill();

  peaks(ctx, c);
  // Mist lies in the valley between the peaks and the ridges.
  const mist = ctx.createLinearGradient(0, 130, 0, PEAK_FOOT);
  mist.addColorStop(0, "rgba(190, 210, 225, 0)");
  mist.addColorStop(1, "rgba(190, 210, 225, 0.13)");
  ctx.fillStyle = mist;
  ctx.fillRect(0, 130, WORLD.width, PEAK_FOOT - 130);

  pinesOnRidge(ctx, 182, 1, 26, 24, c.ridges[0]);
  ridge(ctx, 182, 1, c.ridges[0]);
  pinesOnRidge(ctx, 212, 2.6, 38, 38, c.ridges[1]);
  ridge(ctx, 212, 2.6, c.ridges[1]);
  slope(ctx, c);
}
