// Draws a GameState on the canvas. The world is WORLD.width × WORLD.height and is scaled to fit,
// centered, whatever the shape of the screen.

import { PLAYER_SIZE, playerHalfHeight, RESTART_BUTTON, ROUND_SECONDS, STAR_RADIUS, STARS_TO_CHANGE, WORLD, type GameState, type Vec } from "./game";

const COLOR = {
  page: "#11131c",
  field: "#191c2a",
  dot: "#2a2f45",
  ink: "#f4f1e8",
  dim: "#9aa0b8",
  player: "#ffd166",
  playerEdge: "#e0a93a",
  eye: "#11131c",
  hair: "#8a4b32",
  dress: "#f2789f",
  dressEdge: "#c9527a",
  lips: "#d9455f",
  star: "#7ee0c3",
  spark: "#ffffff",
  warn: "#ff7b6b",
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

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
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

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", weight = 600) {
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

/**
 * The player, centered on (x, y): a square with two eyes that look where it is going. With `change`
 * going to 1 it becomes a woman in a dress: the square turns into her head, hair grows long, and her
 * body, arms and legs come out below.
 */
function player(ctx: CanvasRenderingContext2D, x: number, y: number, facing: Vec, change: number) {
  const halfHeight = playerHalfHeight(change);
  const top = y - halfHeight;
  const bottom = y + halfHeight;
  const head = mix(PLAYER_SIZE, 25, change);
  const headY = top + head / 2;
  const chin = top + head;
  const body = bottom - chin;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Long hair, behind everything.
  const hair = part(change, 0, 0.8);
  if (hair > 0) {
    const w = head + 7 * hair;
    ctx.globalAlpha = part(change, 0, 0.1);
    roundRect(ctx, x - w / 2, top - 3 * hair, w, head * mix(0.7, 1.55, hair), mix(9, 12, hair));
    ctx.fillStyle = COLOR.hair;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (body > 0.5) {
    const waist = chin + body * 0.36;
    const hem = chin + body * 0.72;
    // Legs, then arms, then the dress over them.
    ctx.strokeStyle = COLOR.player;
    ctx.lineWidth = 4.5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + side * 4.5, hem - 2);
      ctx.lineTo(x + side * 4.5, bottom - 2.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + side * 7, chin + body * 0.12);
      ctx.lineTo(x + side * mix(8, 14, change), chin + body * 0.46);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x - 8, chin + body * 0.04);
    ctx.lineTo(x + 8, chin + body * 0.04);
    ctx.quadraticCurveTo(x + 8, waist - body * 0.08, x + mix(8, 5.5, change), waist);
    ctx.quadraticCurveTo(x + 9, hem - body * 0.2, x + mix(8, 15, change), hem);
    ctx.quadraticCurveTo(x, hem + 3, x - mix(8, 15, change), hem);
    ctx.quadraticCurveTo(x - 9, hem - body * 0.2, x - mix(8, 5.5, change), waist);
    ctx.quadraticCurveTo(x - 8, waist - body * 0.08, x - 8, chin + body * 0.04);
    ctx.closePath();
    ctx.fillStyle = COLOR.dress;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = COLOR.dressEdge;
    ctx.stroke();
  }

  roundRect(ctx, x - head / 2, top, head, head, mix(9, head / 2 - 0.5, change));
  ctx.fillStyle = COLOR.player;
  ctx.fill();
  ctx.lineWidth = mix(2.5, 1.5, change);
  ctx.strokeStyle = COLOR.playerEdge;
  ctx.stroke();

  // A fringe over the forehead.
  if (hair > 0) {
    ctx.save();
    roundRect(ctx, x - head / 2 - 1, top - 1, head + 2, head + 2, mix(9, head / 2, change));
    ctx.clip();
    ctx.fillStyle = COLOR.hair;
    ctx.fillRect(x - head / 2 - 1, top - 1, head + 2, 1 + head * 0.26 * hair);
    ctx.restore();
  }

  const k = head / PLAYER_SIZE;
  const faceX = x + facing.x * 5 * k;
  const faceY = headY + (mix(-2, 1, change) + facing.y * mix(5, 2.5, change)) * k;
  const lashes = part(change, 0.4, 0.7);
  for (const side of [-1, 1]) {
    const ex = faceX + side * 6.5 * k;
    ctx.fillStyle = COLOR.eye;
    ctx.beginPath();
    ctx.arc(ex, faceY, 3 * k, 0, Math.PI * 2);
    ctx.fill();
    if (lashes > 0) {
      ctx.globalAlpha = lashes;
      ctx.strokeStyle = COLOR.eye;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ex + side * 1.5, faceY - 1.5);
      ctx.lineTo(ex + side * 4, faceY - 3.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  if (lashes > 0) {
    ctx.globalAlpha = lashes;
    ctx.strokeStyle = COLOR.lips;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(faceX, faceY + 3.6, 2.4, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // A ribbon to finish.
  const ribbon = part(change, 0.75, 1);
  if (ribbon > 0) {
    const rx = x + head * 0.36;
    const ry = top + 1;
    ctx.fillStyle = COLOR.dress;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + side * 7 * ribbon, ry - 4 * ribbon);
      ctx.lineTo(rx + side * 7 * ribbon, ry + 4 * ribbon);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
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

  ctx.save();
  ctx.translate(view.offsetX, view.offsetY);
  ctx.scale(view.scale, view.scale);

  roundRect(ctx, 0, 0, WORLD.width, WORLD.height, 22);
  ctx.fillStyle = COLOR.field;
  ctx.fill();
  ctx.save();
  ctx.clip();

  ctx.fillStyle = COLOR.dot;
  for (let y = 30; y < WORLD.height; y += 40) for (let x = 30; x < WORLD.width; x += 40) ctx.fillRect(x - 1.5, y - 1.5, 3, 3);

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
  }

  // It bobs while it waits; once a round has begun it stands where the rules say.
  const idle = state.phase === "ready" ? Math.sin(extras.clock * 2.4) * 3 : 0;
  player(ctx, state.player.x, state.player.y + idle, state.facing, state.change);
  ctx.restore();

  const cx = WORLD.width / 2;
  if (state.phase === "playing") {
    text(ctx, `★ ${state.score}`, 28, 36, 28, COLOR.ink, "left", 700);
    const left = Math.ceil(state.timeLeft);
    text(ctx, `${left}`, WORLD.width - 28, 36, 28, left <= 5 ? COLOR.warn : COLOR.ink, "right", 700);
    // Time bar along the top edge.
    ctx.fillStyle = left <= 5 ? COLOR.warn : COLOR.player;
    if (ROUND_SECONDS > 0) ctx.fillRect(0, 0, WORLD.width * (state.timeLeft / ROUND_SECONDS), 4);
  } else if (state.phase === "ready") {
    text(ctx, "게임 만들기 게임", cx, 150, 54, COLOR.ink, "center", 800);
    const y = paragraph(ctx, "시작하자마자 끝나지만, 끝난 뒤에도 별을 먹으면 점점 여자로 변해요. 다음에 무엇이 될지는 여러분이 프롬프트로 정합니다.", cx, 222, 21, COLOR.dim, 620);
    text(ctx, extras.touch ? "화면을 눌러 시작" : "스페이스 또는 클릭으로 시작", cx, Math.max(y + 150, 440), 22, COLOR.player, "center", 700);
  } else {
    // The result stays at the edges: the player can still walk around and eat stars in between.
    text(ctx, "게임 종료!", cx, 34, 26, COLOR.ink, "center", 800);
    text(ctx, state.score >= extras.best && state.score > 0 ? `★ ${state.score} · 최고 기록이에요` : `★ ${state.score} · 최고 기록 ★ ${extras.best}`, cx, 66, 18, COLOR.star, "center", 600);
    const done = state.eaten >= STARS_TO_CHANGE;
    text(ctx, done ? "변신 완료!" : `변신 ${state.eaten} / ${STARS_TO_CHANGE}`, 28, 36, 20, COLOR.dress, "left", 700);
    if (state.eaten === 0) text(ctx, extras.touch ? "화면을 누르고 있으면 이동 · 별을 먹으면 변신" : "방향키 또는 마우스로 이동 · 별을 먹으면 변신", cx, 400, 20, COLOR.ink, "center", 600);
    const b = RESTART_BUTTON;
    roundRect(ctx, b.x, b.y, b.width, b.height, 14);
    ctx.fillStyle = COLOR.player;
    ctx.fill();
    text(ctx, extras.touch ? "다시 하기" : "다시 하기 (스페이스)", cx, b.y + b.height / 2, 20, COLOR.eye, "center", 700);
    text(ctx, "심심한가요? 🦴 게임 고치기에서 바꿔 달라고 해 보세요", cx, 572, 16, COLOR.dim, "center", 500);
  }
  ctx.restore();
}
