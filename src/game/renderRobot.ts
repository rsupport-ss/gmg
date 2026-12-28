// Draws the hero, a robot, and the parts the other robots share. A player asked for the characters to look like robots.

import { PLAYER_SIZE, playerHalfHeight, playerHalfWidth, type Vec } from "./game";
import { roundRect } from "./render";

type Ctx = CanvasRenderingContext2D;

const COLOR = {
  steel: "#b8c4d8",
  steelEdge: "#5d6a84",
  dino: "#69b894",
  dinoEdge: "#2c5d4b",
  dead: "#7d828c",
  deadEdge: "#4b4f59",
  spike: "#ff9f5a",
  screen: "#141a28",
  glow: "#6ff0ff",
  lamp: "#ff6a5a",
  off: "#3b3f4a",
};

const mix = (from: number, to: number, t: number) => from + (to - from) * t;
/** How far `t` is through the part `from`..`to`, 0..1. */
export const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));

/** The color `t` of the way from one "#rrggbb" to another. */
function blend(from: string, to: string, t: number): string {
  const at = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16);
  return `rgb(${[1, 3, 5].map((i) => Math.round(mix(at(from, i), at(to, i), t))).join(", ")})`;
}

/** How far in front of its middle the grown dinosaur's head is. */
export const HEAD_FORWARD = 14;

/** An antenna standing on (x, y) with a lamp that blinks. */
export function antenna(ctx: Ctx, x: number, y: number, height: number, clock: number, stem: string, lit = true) {
  ctx.save();
  ctx.strokeStyle = stem;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - height);
  ctx.stroke();
  ctx.fillStyle = !lit ? COLOR.off : Math.sin(clock * 5) > -0.3 ? COLOR.lamp : "#8a3b38";
  ctx.beginPath();
  ctx.arc(x, y - height, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Bolt heads. */
export function rivets(ctx: Ctx, points: readonly (readonly [number, number])[], color: string) {
  ctx.fillStyle = color;
  for (const [x, y] of points) {
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A dark screen for a face, with two lit eyes on it. */
export function visor(ctx: Ctx, x: number, y: number, width: number, height: number, gap: number, eye: number, color: string) {
  roundRect(ctx, x - width / 2, y - height / 2, width, height, Math.min(4, height / 2));
  ctx.fillStyle = COLOR.screen;
  ctx.fill();
  ctx.fillStyle = color;
  for (const side of [-1, 1]) ctx.fillRect(x + side * gap - eye / 2, y - eye / 2, eye, eye);
}

/**
 * The player, centered on (x, y): a boxy robot whose eyes look where it is going. With `change` going to
 * 1 it becomes a robot dinosaur seen from the side: the box turns green and into its head, and a body with
 * a jointed tail, piston legs, a gripper and a row of fins comes out. `size` then makes all of it bigger.
 * `dead` going to 1 tips it onto its back, its lights out and with crosses for eyes.
 */
export function player(ctx: Ctx, x: number, y: number, facing: Vec, side: 1 | -1, change: number, size: number, dead: number, clock: number) {
  const top = -playerHalfHeight(change, 1);
  const bottom = -top;
  const halfWidth = playerHalfWidth(change, 1);
  const headW = mix(PLAYER_SIZE, 40, change);
  const headH = mix(PLAYER_SIZE, 29, change);
  const headX = HEAD_FORWARD * change;
  const chin = top + headH;
  const green = part(change, 0, 0.6);
  const skin = dead > 0 ? blend(green < 0.5 ? COLOR.steel : COLOR.dino, COLOR.dead, dead) : blend(COLOR.steel, COLOR.dino, green);
  const edge = dead > 0 ? COLOR.deadEdge : blend(COLOR.steelEdge, COLOR.dinoEdge, green);
  const glow = dead > 0 ? COLOR.lamp : COLOR.glow;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-side * dead * Math.PI) / 2);
  // Drawn looking right; everything below is in that direction.
  ctx.scale(size * side, size);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2;
  ctx.strokeStyle = edge;

  const paint = (color: string) => {
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  };
  // The caller may have lowered it: it blinks after a hit.
  const alpha = ctx.globalAlpha;
  const stride = Math.sin((x + y * 0.7) / 11);

  if (change < 1) {
    // Two little feet and the bolts at its ears, gone once the body is out.
    ctx.globalAlpha = alpha * (1 - part(change, 0, 0.5));
    for (const foot of [-1, 1]) {
      roundRect(ctx, foot * 9 - 6, bottom - 3 + foot * stride * 1.5, 12, 7, 2);
      paint(COLOR.steelEdge);
      roundRect(ctx, headX + foot * (headW / 2 + 1) - 3, top + headH / 2 - 5, 6, 10, 2);
      paint(COLOR.steelEdge);
    }
    ctx.globalAlpha = alpha;
  }

  if (change > 0) {
    const body = bottom - chin;
    const bodyW = mix(24, 36, change);
    const bodyX = -4 * change;
    const back = bodyX - bodyW / 2;
    const bodyTop = chin - 4 * change;
    const hip = chin + body * 0.62;
    const bodyH = hip + 5 * change - bodyTop;

    // Fins down the back of the head and body, behind both.
    const fin = part(change, 0.3, 0.8);
    if (fin > 0) {
      ctx.fillStyle = dead > 0 ? COLOR.deadEdge : COLOR.spike;
      for (const [fx, fy, turn] of [
        [headX - headW / 2 + 6, top + 4, -0.7],
        [headX - headW / 2 + 1, top + headH * 0.55, -1.3],
        [back + 2, bodyTop + bodyH * 0.35, -1.4],
        [back + 1, bodyTop + bodyH * 0.65, -1.5],
      ] as const) {
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(turn);
        ctx.beginPath();
        ctx.moveTo(-6, 3);
        ctx.lineTo(-3, -8 * fin);
        ctx.lineTo(3, -8 * fin);
        ctx.lineTo(6, 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // The tail: three links, smaller and higher towards the back.
    for (const [far, h] of [[1, 7], [0.62, 11], [0.25, 15]] as const) {
      const tx = mix(back + 4, -halfWidth + 5, far);
      const ty = hip - 6 - far * far * 12;
      const w = 11;
      roundRect(ctx, tx - w / 2, ty - (h * change) / 2, w, Math.max(1, h * change), Math.min(2, (h * change) / 2));
      paint(skin);
    }

    // Piston legs, stepping with the distance walked.
    for (const [lx, lift] of [[bodyX + 9, Math.max(0, -stride * 5 * change)], [bodyX - 9, Math.max(0, stride * 5 * change)]] as const) {
      const foot = bottom - 1 - lift;
      ctx.fillStyle = edge;
      ctx.fillRect(lx - 3, hip, 6, Math.max(0, foot - hip));
      const h = 7 * change;
      roundRect(ctx, lx - 6, foot - h, 15, h, Math.min(2, h / 2));
      paint(skin);
    }

    roundRect(ctx, back, bodyTop, bodyW, bodyH, Math.min(7, bodyH / 2));
    paint(skin);
    // A panel with lamps on its chest.
    ctx.globalAlpha = alpha * part(change, 0.4, 0.8);
    roundRect(ctx, bodyX - 4, bodyTop + bodyH * 0.42, 17, 13, 2);
    ctx.fillStyle = COLOR.screen;
    ctx.fill();
    [COLOR.lamp, COLOR.spike, COLOR.glow].forEach((c, i) => {
      ctx.fillStyle = dead > 0 || Math.sin(clock * 4 + i * 2) < -0.5 ? COLOR.off : c;
      ctx.fillRect(bodyX - 1.5 + i * 4.5, bodyTop + bodyH * 0.42 + 4.5, 3, 4);
    });
    rivets(ctx, [[back + 5, bodyTop + bodyH - 5], [back + bodyW - 5, bodyTop + bodyH - 5]], edge);

    // A tiny arm with a gripper.
    const arm = part(change, 0.3, 0.7);
    ctx.globalAlpha = alpha * arm;
    const ax = back + bodyW - 2;
    const ay = bodyTop + bodyH * 0.45;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + 7, ay + 2);
    ctx.moveTo(ax + 12, ay - 1);
    ctx.lineTo(ax + 7, ay + 2);
    ctx.lineTo(ax + 11, ay + 6);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.globalAlpha = alpha;
  }

  antenna(ctx, headX - 4 * change, top, 9, clock, edge, dead === 0);
  roundRect(ctx, headX - headW / 2, top, headW, headH, 6);
  paint(skin);
  // Light on the upper edge, as on metal.
  ctx.globalAlpha = alpha * 0.45;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(headX - headW / 2 + 6, top + 2.5, headW - 12, 2);
  ctx.globalAlpha = alpha;

  // The face is a screen that slides to where it looks; from the side only the near eye is on it.
  const ahead = facing.x * side;
  const faceX = headX + mix(ahead * 3, 4, change);
  const faceY = top + mix(14, 11, change) + facing.y * mix(2.5, 1, change);
  const screenW = mix(26, 22, change);
  const screenH = mix(13, 10, change);
  roundRect(ctx, faceX - screenW / 2, faceY - screenH / 2, screenW, screenH, 3);
  ctx.fillStyle = COLOR.screen;
  ctx.fill();
  const eye = (ex: number) => {
    ctx.beginPath();
    if (dead > 0) {
      ctx.moveTo(ex - 3, faceY - 3);
      ctx.lineTo(ex + 3, faceY + 3);
      ctx.moveTo(ex + 3, faceY - 3);
      ctx.lineTo(ex - 3, faceY + 3);
      ctx.strokeStyle = glow;
      ctx.stroke();
      ctx.strokeStyle = edge;
    } else {
      // It blinks now and then.
      const h = clock % 3.7 < 0.12 ? 1.5 : 7;
      ctx.fillStyle = glow;
      ctx.fillRect(ex - 2.5, faceY - h / 2, 5, h);
    }
  };
  const lookX = faceX + ahead * 2;
  const far = 1 - part(change, 0.2, 0.5);
  if (far > 0) {
    ctx.globalAlpha = alpha * far;
    eye(lookX - 6);
    ctx.globalAlpha = alpha;
  }
  eye(lookX + mix(6, 2, change));

  if (far > 0) {
    // A loudspeaker for a mouth.
    ctx.globalAlpha = alpha * far;
    ctx.fillStyle = edge;
    for (let i = -2; i <= 2; i++) ctx.fillRect(headX + i * 4 - 1, top + 24, 2, 5);
  }
  const jaw = part(change, 0.4, 0.8);
  if (jaw > 0) {
    // The seam of the jaw, with steel teeth along it.
    const front = headX + headW / 2;
    const my = top + headH * 0.68;
    ctx.globalAlpha = alpha * jaw;
    ctx.beginPath();
    ctx.moveTo(front - 1, my);
    ctx.lineTo(front - 25, my);
    ctx.stroke();
    ctx.fillStyle = "#eef3fa";
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(front - 3 - i * 6, my + 1);
      ctx.lineTo(front - 8 - i * 6, my + 1);
      ctx.lineTo(front - 5.5 - i * 6, my + 5.5);
      ctx.closePath();
      ctx.fill();
    }
    rivets(ctx, [[headX - headW / 2 + 5, top + headH - 5]], edge);
  }
  ctx.restore();
}
