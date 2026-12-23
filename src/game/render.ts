// Draws a GameState on the canvas. The world is WORLD.width × WORLD.height and is scaled to fit,
// centered, whatever the shape of the screen.

import { DEADLY_POOPS, GROWTH_STEPS, growthSteps, PLAYER_SIZE, playerHalfHeight, playerHalfWidth, POOP_FLIGHT, POOP_LIFE, POOP_RADIUS, RESTART_BUTTON, STAR_RADIUS, STARS_TO_CHANGE, VILLAIN_SIZE, VILLAIN_WORTH, WORLD, type GameState, type Poop, type Vec, type Villain } from "./game";
import { CLICK_HINT, KEYS_HINT } from "./input";
import { RECIPE } from "./recipe";
import { drawHomeButton, drawOff } from "./renderHome";
import { drawLoading } from "./renderLoading";
import { drawActors, drawFloaters, drawLand, drawStatus, drawSword, groundColor } from "./renderRpg";
import { QUESTS } from "./rpg";

const COLOR = {
  page: "#11131c",
  ink: "#f4f1e8",
  dim: "#9aa0b8",
  player: "#ffd166",
  playerEdge: "#e0a93a",
  eye: "#11131c",
  dino: "#4fb86a",
  dinoEdge: "#2f7f49",
  belly: "#d9efb0",
  spike: "#ff9f5a",
  star: "#7ee0c3",
  spark: "#ffffff",
  warn: "#ff7b6b",
  poop: "#9a6238",
  poopEdge: "#6b4023",
  villain: "#8d6be8",
  villainEdge: "#5f41b5",
  horn: "#ff7b6b",
  sick: "#9bd46a",
  dead: "#8f9a78",
  deadEdge: "#5f684c",
  recipe: "#c3c6d4",
  recipeHead: "#e8c979",
};

const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif';

export interface View {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** Fits the world into a `width` × `height` box (CSS pixels). */
export function fit(width: number, height: number): View {
  const scale = Math.min(width / WORLD.width, height / WORLD.height);
  return { scale, offsetX: (width - WORLD.width * scale) / 2, offsetY: (height - WORLD.height * scale) / 2 };
}

export function toWorld(view: View, x: number, y: number): Vec {
  return { x: (x - view.offsetX) / view.scale, y: (y - view.offsetY) / view.scale };
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn + (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.46;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
}

/** Text that wraps at `maxWidth`, centered on x; returns the y under the last line. */
function paragraph(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, maxWidth: number): number {
  ctx.font = `500 ${size}px ${FONT}`;
  const lines: string[] = [];
  let line = "";
  for (const word of s.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  for (const l of lines) {
    text(ctx, l, x, y, size, color, "center", 500);
    y += size * 1.5;
  }
  return y;
}

const mix = (from: number, to: number, t: number) => from + (to - from) * t;
/** How far `t` is through the part `from`..`to`, 0..1. */
const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));

/** The color `t` of the way from one "#rrggbb" to another. */
function blend(from: string, to: string, t: number): string {
  const at = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16);
  return `rgb(${[1, 3, 5].map((i) => Math.round(mix(at(from, i), at(to, i), t))).join(", ")})`;
}

/** How far in front of its middle the grown dinosaur's head is. */
const HEAD_FORWARD = 14;

/**
 * The player, centered on (x, y): a square with two eyes that look where it is going. With `change`
 * going to 1 it becomes a dinosaur seen from the side: the square turns green and into its head, and a
 * body with a tail, legs, tiny arms and a row of spikes comes out. `size` then makes all of it bigger.
 * `dead` going to 1 tips it onto its back, pale and with crosses for eyes.
 */
function player(ctx: CanvasRenderingContext2D, x: number, y: number, facing: Vec, side: 1 | -1, change: number, size: number, dead: number) {
  const halfHeight = playerHalfHeight(change, 1);
  const halfWidth = playerHalfWidth(change, 1);
  const top = -halfHeight;
  const bottom = halfHeight;
  const headW = mix(PLAYER_SIZE, 40, change);
  const headH = mix(PLAYER_SIZE, 29, change);
  const headX = HEAD_FORWARD * change;
  const chin = top + headH;
  const green = part(change, 0, 0.6);
  const skin = dead > 0 ? blend(green < 0.5 ? COLOR.player : COLOR.dino, COLOR.dead, dead) : blend(COLOR.player, COLOR.dino, green);
  const edge = dead > 0 ? COLOR.deadEdge : blend(COLOR.playerEdge, COLOR.dinoEdge, green);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-side * dead * Math.PI) / 2);
  // Drawn looking right; everything below is in that direction.
  ctx.scale(size * side, size);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = mix(2.5, 2, change);
  ctx.strokeStyle = edge;

  const paint = (color: string) => {
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  };

  if (change > 0) {
    const body = bottom - chin;
    const bodyW = mix(24, 36, change);
    const bodyX = -4 * change;
    const bodyY = chin + body * 0.36;
    const bodyH = body * 0.5 + 5 * change;
    const back = bodyX - bodyW / 2;

    // Spikes down the back of the head and body, behind both.
    const spike = part(change, 0.3, 0.8);
    if (spike > 0) {
      ctx.fillStyle = COLOR.spike;
      for (const [sx, sy, turn] of [
        [headX - headW / 2 + 6, top + 4, -0.7],
        [headX - headW / 2 + 1, top + headH * 0.55, -1.3],
        [back + 5, bodyY - bodyH * 0.55, -1.0],
        [back + 1, bodyY - bodyH * 0.1, -1.4],
      ] as const) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(turn);
        ctx.beginPath();
        ctx.moveTo(-6, 3);
        ctx.lineTo(0, -8 * spike);
        ctx.lineTo(6, 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // The tail, its tip up at the very back.
    ctx.beginPath();
    ctx.moveTo(bodyX, bodyY - bodyH * 0.1);
    ctx.quadraticCurveTo(back - 2, bodyY + bodyH * 0.35, -halfWidth + 1, bodyY - bodyH * 0.05);
    ctx.quadraticCurveTo(-halfWidth + 2, bodyY + bodyH * 0.95, bodyX, bodyY + bodyH * 0.85);
    ctx.closePath();
    paint(skin);

    // Legs, stepping with the distance walked.
    const stride = Math.sin((x + y * 0.7) / 11) * 5 * change;
    for (const [lx, lift] of [[bodyX + 9, Math.max(0, -stride)], [bodyX - 7, Math.max(0, stride)]] as const) {
      const foot = bottom - 1 - lift;
      const hip = bodyY + bodyH * 0.45;
      const h = Math.max(2, foot - hip);
      roundRect(ctx, lx - 6, hip, 14, h, Math.min(5, h / 2));
      paint(skin);
    }

    ctx.beginPath();
    ctx.ellipse(bodyX, bodyY, bodyW / 2, bodyH, 0, 0, Math.PI * 2);
    paint(skin);
    ctx.globalAlpha = part(change, 0.2, 0.6);
    ctx.fillStyle = COLOR.belly;
    ctx.beginPath();
    ctx.ellipse(bodyX + bodyW * 0.2, bodyY + bodyH * 0.12, bodyW * 0.24, bodyH * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // A tiny arm.
    const arm = part(change, 0.3, 0.7);
    if (arm > 0) {
      const ax = bodyX + bodyW * 0.3;
      const ay = bodyY + 1;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + 9 * arm, ay + 2 * arm);
      ctx.lineTo(ax + 11 * arm, ay + 6 * arm);
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = skin;
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = edge;
    }
  }

  roundRect(ctx, headX - headW / 2, top, headW, headH, mix(9, 12, change));
  paint(skin);

  // Eyes: the far one goes out of sight as the head turns to the side, the near one grows.
  const ahead = facing.x * side;
  const faceX = headX + ahead * mix(5, 1.5, change);
  const faceY = mix(top + headH / 2 - 2, top + 10, change) + facing.y * mix(5, 1.5, change);
  const far = 1 - part(change, 0.2, 0.5);
  const eye = (ex: number) => {
    ctx.beginPath();
    if (dead > 0) {
      ctx.moveTo(ex - 3.5, faceY - 3.5);
      ctx.lineTo(ex + 3.5, faceY + 3.5);
      ctx.moveTo(ex + 3.5, faceY - 3.5);
      ctx.lineTo(ex - 3.5, faceY + 3.5);
      ctx.strokeStyle = COLOR.eye;
      ctx.stroke();
      ctx.strokeStyle = edge;
    } else {
      ctx.arc(ex, faceY, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  if (far > 0) {
    ctx.globalAlpha = far;
    ctx.fillStyle = COLOR.eye;
    eye(faceX + 6.5);
    ctx.globalAlpha = 1;
  }
  const eyeX = faceX - mix(6.5, 3, change);
  const white = part(change, 0.4, 0.8);
  if (white > 0) {
    ctx.fillStyle = COLOR.ink;
    ctx.beginPath();
    ctx.arc(headX - 3, top + 10, 6 * white, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLOR.eye;
  eye(eyeX);

  // Nostril, and a mouth with two teeth.
  const mouth = part(change, 0.4, 0.8);
  if (mouth > 0) {
    const front = headX + headW / 2;
    const my = top + headH * 0.68;
    ctx.globalAlpha = mouth;
    ctx.fillStyle = COLOR.dinoEdge;
    ctx.beginPath();
    ctx.arc(front - 6, top + 10, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(front - 1, my);
    ctx.quadraticCurveTo(front - 12, my + 3, front - 23, my - 2);
    ctx.stroke();
    ctx.fillStyle = COLOR.ink;
    for (const tx of [front - 7, front - 14]) {
      ctx.beginPath();
      ctx.moveTo(tx - 2.5, my + 1);
      ctx.lineTo(tx + 2.5, my + 1);
      ctx.lineTo(tx, my + 5.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** A poop: flies in an arc from the villain, lies there, and fades just before it is gone. */
function poop(ctx: CanvasRenderingContext2D, p: Poop) {
  const t = Math.min(1, p.age / POOP_FLIGHT);
  const x = mix(p.from.x, p.x, t);
  const y = mix(p.from.y, p.y, t) - Math.sin(t * Math.PI) * 60;
  const r = POOP_RADIUS;
  ctx.save();
  if (t < 1) {
    // Where it is going to land, so there is time to step away.
    ctx.globalAlpha = 0.35 * t;
    ctx.fillStyle = COLOR.poop;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.6, r, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = Math.min(1, POOP_LIFE - p.age);
  ctx.translate(x, y);
  ctx.rotate(t < 1 ? t * Math.PI * 2 : 0);
  ctx.fillStyle = COLOR.poop;
  ctx.strokeStyle = COLOR.poopEdge;
  ctx.lineWidth = 1.5;
  for (const [cy, w, h] of [[0.6, 1, 0.42], [0.05, 0.72, 0.38], [-0.45, 0.42, 0.34]] as const) {
    ctx.beginPath();
    ctx.ellipse(0, cy * r, w * r, h * r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-r * 0.25, -r * 0.65);
  ctx.quadraticCurveTo(0, -r * 0.8, r * 0.15, -r * 1.15);
  ctx.quadraticCurveTo(r * 0.4, -r * 0.8, r * 0.25, -r * 0.6);
  ctx.fill();
  ctx.restore();
}

/** The villain: a horned purple blob with angry brows, hopping as it goes. */
function villain(ctx: CanvasRenderingContext2D, v: Villain, clock: number) {
  const s = VILLAIN_SIZE;
  const look = Math.sign(v.goal.x - v.x) * 3;
  ctx.save();
  ctx.translate(v.x, v.y - Math.abs(Math.sin(clock * 8)) * 6);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.fillStyle = COLOR.horn;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * s * 0.12, -s * 0.4);
    ctx.lineTo(side * s * 0.42, -s * 0.78);
    ctx.lineTo(side * s * 0.42, -s * 0.3);
    ctx.closePath();
    ctx.fill();
  }
  roundRect(ctx, -s / 2, -s / 2, s, s, 16);
  ctx.fillStyle = COLOR.villain;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = COLOR.villainEdge;
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.fillStyle = COLOR.ink;
    ctx.beginPath();
    ctx.arc(side * 10 + look, -3, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLOR.eye;
    ctx.beginPath();
    ctx.arc(side * 10 + look * 1.6, -2, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLOR.eye;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(side * 17 + look, -13);
    ctx.lineTo(side * 5 + look, -7);
    ctx.stroke();
  }
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(look, 8, 7, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

/** Green bubbles going round the head of a player who has eaten a poop. */
function sickness(ctx: CanvasRenderingContext2D, state: GameState, clock: number) {
  const top = state.player.y - playerHalfHeight(state.change, state.size);
  // The dinosaur's head is at its front, not over its middle.
  const headX = state.player.x + state.side * HEAD_FORWARD * state.change * state.size;
  ctx.fillStyle = COLOR.sick;
  ctx.globalAlpha = Math.min(1, state.sick * 2);
  for (let i = 0; i < 3; i++) {
    const a = clock * 5 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(headX + Math.cos(a) * 20 * state.size, top - 9 + Math.sin(a) * 5, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** The largest size up to `size` at which each of `lines` fits in `maxWidth`. */
function sizeToFit(ctx: CanvasRenderingContext2D, lines: readonly string[], size: number, maxWidth: number): number {
  ctx.font = `600 ${size}px ${FONT}`;
  return size * Math.min(1, maxWidth / Math.max(...lines.map((l) => ctx.measureText(l).width)));
}

const RECIPE_STEPS = RECIPE.steps.map((s, i) => `${i + 1}. ${s}`);

/** The recipe written on the floor of the field, under everything that moves: ingredients left, steps right. */
function recipeOnField(ctx: CanvasRenderingContext2D, top: number) {
  text(ctx, `${RECIPE.title} (${RECIPE.size})`, WORLD.width / 2, top, 26, COLOR.recipeHead, "center", 800);
  const row = (i: number) => top + 84 + i * 30;
  text(ctx, "재료", 90, top + 46, 21, COLOR.recipeHead, "left", 700);
  RECIPE.ingredients.forEach(([name, amount], i) => {
    text(ctx, name, 90, row(i), 21, COLOR.recipe, "left");
    text(ctx, amount, 330, row(i), 21, COLOR.recipe, "right");
  });
  text(ctx, "만들기", 510, top + 46, 21, COLOR.recipeHead, "left", 700);
  const size = sizeToFit(ctx, RECIPE_STEPS, 23, WORLD.width - 510 - 40);
  RECIPE_STEPS.forEach((s, i) => text(ctx, s, 510, top + 84 + i * 42, size, COLOR.recipe, "left"));
}

/** Room (CSS pixels) needed above and below the field to write the recipe there instead of on it. */
const RECIPE_ROOM = 220;

/** On a tall screen the field is small and the space around it empty: ingredients above it, steps below. */
function recipeAround(ctx: CanvasRenderingContext2D, width: number, view: View) {
  const w = Math.min(width - 40, 520);
  const left = (width - w) / 2;
  const top = view.offsetY - 156;
  text(ctx, RECIPE.title, width / 2, top, 21, COLOR.recipeHead, "center", 800);
  text(ctx, `재료 · ${RECIPE.size}`, width / 2, top + 27, 14, COLOR.dim);
  const column = (w - 28) / 2;
  RECIPE.ingredients.forEach(([name, amount], i) => {
    const x = left + (i % 2) * (column + 28);
    const y = top + 58 + Math.floor(i / 2) * 25;
    text(ctx, name, x, y, 15, COLOR.recipe, "left");
    text(ctx, amount, x + column, y, 15, COLOR.recipe, "right");
  });
  const under = view.offsetY + WORLD.height * view.scale;
  const size = sizeToFit(ctx, RECIPE_STEPS, 16, w);
  RECIPE_STEPS.forEach((s, i) => text(ctx, s, left, under + 20 + i * 24, size, COLOR.recipe, "left"));
}

export interface Extras {
  /** The best score this player has made in this visit (or their platform best, once known). */
  best: number;
  /** Time on a steady clock, seconds: for idle motion. */
  clock: number;
  /** Whether the pointer is a finger: the hint says "tap" instead of "press space". */
  touch: boolean;
}

export function render(ctx: CanvasRenderingContext2D, width: number, height: number, view: View, state: GameState, extras: Extras): void {
  ctx.fillStyle = COLOR.page;
  ctx.fillRect(0, 0, width, height);
  // The recipe is always somewhere on the screen, whatever its shape and whatever is going on.
  const around = view.offsetY >= RECIPE_ROOM;
  if (around) recipeAround(ctx, width, view);

  ctx.save();
  ctx.translate(view.offsetX, view.offsetY);
  ctx.scale(view.scale, view.scale);

  roundRect(ctx, 0, 0, WORLD.width, WORLD.height, 22);
  ctx.fillStyle = groundColor(state);
  ctx.fill();
  ctx.save();
  ctx.clip();

  if (state.phase === "off") {
    drawOff(ctx, state, extras.clock, extras.touch, around ? null : () => recipeOnField(ctx, 124));
    ctx.restore();
    ctx.restore();
    return;
  }

  if (state.phase === "loading") {
    drawLoading(ctx, state, extras.clock, around ? null : () => recipeOnField(ctx, 124), (x, y) => player(ctx, x, y, { x: 1, y: 0 }, 1, 0, 1, 0));
    ctx.restore();
    ctx.restore();
    return;
  }

  drawLand(ctx, state);
  if (!around) recipeOnField(ctx, state.phase === "ready" ? 178 : 112);

  if (state.phase !== "ready") {
    for (const s of state.stars) {
      const grow = Math.min(1, s.age / 0.18);
      const bob = Math.sin(extras.clock * 3 + s.id) * 2;
      star(ctx, s.x, s.y + bob, STAR_RADIUS * grow, Math.sin(extras.clock * 1.5 + s.id) * 0.25);
      ctx.fillStyle = COLOR.star;
      ctx.fill();
    }
    for (const p of state.sparks) {
      ctx.globalAlpha = Math.min(1, p.life / 0.3);
      ctx.fillStyle = COLOR.spark;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    for (const p of state.poops) if (p.age >= POOP_FLIGHT) poop(ctx, p);
    drawActors(ctx, state, extras.clock);
  }

  // It bobs while it waits; once a round has begun it stands where the rules say.
  const idle = state.phase === "ready" ? Math.sin(extras.clock * 2.4) * 3 : 0;
  // They pass over the player, but lie under the dimming once it is dead.
  const villainAndThrown = () => {
    if (state.villain) villain(ctx, state.villain, extras.clock);
    for (const p of state.poops) if (p.age < POOP_FLIGHT) poop(ctx, p);
  };
  const fall = state.dead ? part(state.phaseTime, 0, 0.45) : 0;
  if (state.dead) {
    villainAndThrown();
    // Dims the field and the villain: the body and the words stand out.
    ctx.globalAlpha = 0.65 * fall;
    ctx.fillStyle = COLOR.page;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.globalAlpha = 1;
    // Not the recipe: that stays readable.
    if (!around) recipeOnField(ctx, 112);
  }
  // Lying down it is as wide as it was tall: keep all of it on the field.
  const reach = playerHalfHeight(state.change, state.size) * fall;
  const x = Math.min(WORLD.width - reach, Math.max(reach, state.player.x));
  if (!state.dead) drawSword(ctx, state, { x, y: state.player.y + idle });
  // Blinks while nothing can hurt it.
  if (state.phase === "playing" && state.rpg.safe > 0 && Math.floor(extras.clock * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  player(ctx, x, state.player.y + idle, state.facing, state.side, state.change, state.size, fall);
  ctx.globalAlpha = 1;
  if (state.sick > 0 && !state.dead) sickness(ctx, state, extras.clock);
  if (!state.dead) villainAndThrown();
  drawFloaters(ctx, state);
  ctx.restore();

  const cx = WORLD.width / 2;
  if (state.phase === "playing") {
    drawStatus(ctx, state);
    const steps = growthSteps(state.eaten);
    if (state.gulp > 0) text(ctx, `빌런을 잡아먹었다! 변신 +${VILLAIN_WORTH}`, 28, 84, 17, COLOR.villain, "left", 700);
    else if (state.sick > 0) text(ctx, steps > 0 ? "으악, 똥! 작아지고 느려짐" : "으악, 똥! 변신 줄고 느려짐", 28, 84, 17, COLOR.sick, "left", 700);
    else if (state.villain) text(ctx, "빌런 등장! 잡아먹기 · 똥 조심", 28, 84, 17, COLOR.warn, "left", 700);
    else text(ctx, steps === GROWTH_STEPS ? "공룡 변신 완료! 크기 최대" : steps > 0 ? `공룡 변신 완료! 크기 ${steps} / ${GROWTH_STEPS}` : `공룡 변신 ${state.eaten} / ${STARS_TO_CHANGE}`, 28, 84, 17, COLOR.dino, "left", 700);
    if (state.poopsEaten > 0) text(ctx, `똥독 ${state.poopsEaten} / ${DEADLY_POOPS}`, WORLD.width - 28, 78, 17, state.poopsEaten >= DEADLY_POOPS - 1 ? COLOR.warn : COLOR.sick, "right", 700);
    if (!extras.touch) text(ctx, `${KEYS_HINT}  [ ${CLICK_HINT} ] 클릭`, cx, 578, 16, COLOR.dim, "center", 600);
  } else if (state.phase === "ready") {
    text(ctx, "게임 만들기 게임", cx, around ? 100 : 56, around ? 54 : 44, COLOR.ink, "center", 800);
    const y = paragraph(ctx, "몬스터를 잡아 레벨을 올리고 마왕을 물리치는 RPG! 가까이 가면 저절로 공격해요. 별은 회복과 공룡 변신, 빌런은 잡아먹기, 똥은 3개 먹으면 사망!", cx, around ? 168 : 104, around ? 21 : 19, COLOR.dim, around ? 620 : 800);
    text(ctx, extras.touch ? "화면을 눌러 시작" : `${KEYS_HINT}  [ ${CLICK_HINT} ] 시작`, cx, around ? Math.max(y + 150, 440) : 530, 22, COLOR.player, "center", 700);
  } else {
    // The result stays at the edges: after a victory the player can still walk around and eat stars in between.
    text(ctx, state.won ? "마왕을 물리쳤다!" : "모험 끝!", cx, 34, 26, state.won ? COLOR.player : COLOR.ink, "center", 800);
    text(ctx, state.score >= extras.best && state.score > 0 ? `${state.score}점 · 최고 기록이에요` : `${state.score}점 · 최고 기록 ${extras.best}점`, cx, 66, 18, COLOR.star, "center", 600);
    text(ctx, `Lv.${state.rpg.level} 용사`, 28, 36, 20, COLOR.ink, "left", 700);
    text(ctx, `퀘스트 ${state.rpg.quest} / ${QUESTS.length} 완료`, 28, 64, 18, COLOR.dim, "left", 700);
    if (state.poopsEaten > 0) text(ctx, `똥독 ${state.poopsEaten} / ${DEADLY_POOPS}`, WORLD.width - 28, 36, 20, state.poopsEaten >= DEADLY_POOPS - 1 ? COLOR.warn : COLOR.sick, "right", 700);
    if (state.villainsEaten > 0) text(ctx, `빌런 냠 × ${state.villainsEaten}`, WORLD.width - 28, 64, 18, COLOR.villain, "right", 700);
    if (state.dead) {
      const poisoned = state.poopsEaten >= DEADLY_POOPS;
      const place = QUESTS[state.rpg.quest]?.place ?? "";
      // A dark edge keeps the words readable where the body lies under them.
      ctx.save();
      ctx.shadowColor = COLOR.page;
      ctx.shadowBlur = 12;
      for (let i = 0; i < 3; i++) {
        // Under the recipe where that is on the field.
        text(ctx, poisoned ? "똥독으로 사망" : "용사가 쓰러졌다", cx, around ? 150 : 440, around ? 60 : 38, COLOR.warn, "center", 800);
        text(ctx, poisoned ? `똥을 ${DEADLY_POOPS}개나 먹었어요` : `${place}에서 체력이 다했어요`, cx, around ? 206 : 474, around ? 22 : 18, COLOR.ink, "center", 600);
      }
      ctx.restore();
    }
    const b = RESTART_BUTTON;
    roundRect(ctx, b.x, b.y, b.width, b.height, 14);
    ctx.fillStyle = COLOR.player;
    ctx.fill();
    text(ctx, extras.touch ? "다시 하기" : `다시 하기 (${CLICK_HINT})`, cx, b.y + b.height / 2, extras.touch ? 20 : 18, COLOR.eye, "center", 700);
    text(ctx, "심심한가요? 🦴 게임 고치기에서 바꿔 달라고 해 보세요", cx, 572, 16, COLOR.dim, "center", 500);
  }
  if (state.phase !== "ready") drawHomeButton(ctx, state, extras.touch);
  ctx.restore();
}
