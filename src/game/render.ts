// Draws a GameState on the canvas. The world is WORLD.width × WORLD.height and is scaled to fit,
// centered, whatever the shape of the screen.

import { PLAYER_SIZE, ROUND_SECONDS, STAR_RADIUS, WORLD, type GameState, type Vec } from "./game";

const COLOR = {
  page: "#11131c",
  field: "#191c2a",
  dot: "#2a2f45",
  ink: "#f4f1e8",
  dim: "#9aa0b8",
  player: "#ffd166",
  playerEdge: "#e0a93a",
  eye: "#11131c",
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

  // The player: a square with two eyes that look where it is going.
  const idle = state.phase === "playing" ? 0 : Math.sin(extras.clock * 2.4) * 3;
  const px = state.player.x;
  const py = state.player.y + idle;
  const half = PLAYER_SIZE / 2;
  roundRect(ctx, px - half, py - half, PLAYER_SIZE, PLAYER_SIZE, 9);
  ctx.fillStyle = COLOR.player;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = COLOR.playerEdge;
  ctx.stroke();
  ctx.fillStyle = COLOR.eye;
  for (const side of [-1, 1]) {
    const ex = px + state.facing.x * 5 + side * 6.5;
    const ey = py - 2 + state.facing.y * 5;
    ctx.beginPath();
    ctx.arc(ex, ey, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const cx = WORLD.width / 2;
  if (state.phase === "playing") {
    text(ctx, `★ ${state.score}`, 28, 36, 28, COLOR.ink, "left", 700);
    const left = Math.ceil(state.timeLeft);
    text(ctx, `${left}`, WORLD.width - 28, 36, 28, left <= 5 ? COLOR.warn : COLOR.ink, "right", 700);
    // Time bar along the top edge.
    ctx.fillStyle = left <= 5 ? COLOR.warn : COLOR.player;
    ctx.fillRect(0, 0, WORLD.width * (state.timeLeft / ROUND_SECONDS), 4);
  } else if (state.phase === "ready") {
    text(ctx, "게임 만들기 게임", cx, 150, 54, COLOR.ink, "center", 800);
    const y = paragraph(ctx, "아직은 네모가 별을 줍는 게 전부예요. 다음에 무엇이 될지는 여러분이 프롬프트로 정합니다.", cx, 222, 21, COLOR.dim, 620);
    text(ctx, extras.touch ? "화면을 눌러 시작" : "스페이스 또는 클릭으로 시작", cx, Math.max(y + 150, 440), 22, COLOR.player, "center", 700);
    text(ctx, extras.touch ? "누르고 있으면 네모가 손가락을 따라가요" : "방향키 · WASD · 마우스로 움직여요", cx, Math.max(y + 186, 476), 17, COLOR.dim, "center", 500);
  } else {
    ctx.fillStyle = "rgba(17, 19, 28, 0.72)";
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    text(ctx, "시간 끝!", cx, 170, 30, COLOR.dim, "center", 700);
    text(ctx, `★ ${state.score}`, cx, 246, 84, COLOR.ink, "center", 800);
    text(ctx, state.score >= extras.best && state.score > 0 ? "최고 기록이에요" : `최고 기록 ★ ${extras.best}`, cx, 318, 20, COLOR.star, "center", 600);
    text(ctx, extras.touch ? "화면을 눌러 다시 하기" : "스페이스 또는 클릭으로 다시 하기", cx, 404, 22, COLOR.player, "center", 700);
    text(ctx, "심심한가요? 🦴 게임 고치기에서 바꿔 달라고 해 보세요", cx, 446, 17, COLOR.dim, "center", 500);
  }
  ctx.restore();
}
