// Draws a GameState on the canvas. The world is WORLD.width × WORLD.height and is scaled to fit,
// centered, whatever the shape of the screen.

import { GROWTH_STEPS, growthSteps, PLAYER_SIZE, playerHalfHeight, POOP_FLIGHT, POOP_LIFE, POOP_RADIUS, RESTART_BUTTON, ROUND_SECONDS, STAR_RADIUS, STARS_TO_CHANGE, VILLAIN_SIZE, WORLD, type GameState, type Poop, type Vec, type Villain } from "./game";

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
  poop: "#9a6238",
  poopEdge: "#6b4023",
  villain: "#8d6be8",
  villainEdge: "#5f41b5",
  horn: "#ff7b6b",
  sick: "#9bd46a",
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
 * body, arms and legs come out below. `size` then makes all of her bigger.
 */
function player(ctx: CanvasRenderingContext2D, x: number, y: number, facing: Vec, change: number, size: number) {
  const halfHeight = playerHalfHeight(change, 1);
  const top = y - halfHeight;
  const bottom = y + halfHeight;
  const head = mix(PLAYER_SIZE, 25, change);
  const headY = top + head / 2;
  const chin = top + head;
  const body = bottom - chin;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.translate(-x, -y);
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
  ctx.fillStyle = COLOR.sick;
  ctx.globalAlpha = Math.min(1, state.sick * 2);
  for (let i = 0; i < 3; i++) {
    const a = clock * 5 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(state.player.x + Math.cos(a) * 20 * state.size, top - 9 + Math.sin(a) * 5, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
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
    for (const p of state.poops) if (p.age >= POOP_FLIGHT) poop(ctx, p);
  }

  // It bobs while it waits; once a round has begun it stands where the rules say.
  const idle = state.phase === "ready" ? Math.sin(extras.clock * 2.4) * 3 : 0;
  player(ctx, state.player.x, state.player.y + idle, state.facing, state.change, state.size);
  if (state.sick > 0) sickness(ctx, state, extras.clock);
  if (state.villain) villain(ctx, state.villain, extras.clock);
  for (const p of state.poops) if (p.age < POOP_FLIGHT) poop(ctx, p);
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
    const y = paragraph(ctx, "별을 먹으면 여자로 변하고, 10개부터는 점점 커져요. 빌런의 똥은 피하세요! 다음 변화는 프롬프트로 정합니다.", cx, 222, 21, COLOR.dim, 620);
    text(ctx, extras.touch ? "화면을 눌러 시작" : "방향키 또는 스페이스로 시작", cx, Math.max(y + 150, 440), 22, COLOR.player, "center", 700);
  } else {
    // The result stays at the edges: the player can still walk around and eat stars in between.
    text(ctx, "게임 종료!", cx, 34, 26, COLOR.ink, "center", 800);
    text(ctx, state.score >= extras.best && state.score > 0 ? `★ ${state.score} · 최고 기록이에요` : `★ ${state.score} · 최고 기록 ★ ${extras.best}`, cx, 66, 18, COLOR.star, "center", 600);
    const steps = growthSteps(state.eaten);
    text(ctx, steps === GROWTH_STEPS ? "변신 완료! 크기 최대" : steps > 0 ? `변신 완료! 크기 ${steps} / ${GROWTH_STEPS}` : `변신 ${state.eaten} / ${STARS_TO_CHANGE}`, 28, 36, 20, COLOR.dress, "left", 700);
    if (state.sick > 0) text(ctx, steps > 0 ? "으악, 똥! 작아지고 느려짐" : "으악, 똥! 변신 줄고 느려짐", 28, 64, 18, COLOR.sick, "left", 700);
    else if (state.villain) text(ctx, "빌런 등장! 똥 조심", 28, 64, 18, COLOR.warn, "left", 700);
    if (state.eaten === 0) text(ctx, extras.touch ? "화면을 누르고 있으면 이동 · 별을 먹으면 변신" : "방향키로 이동 · 별을 먹으면 변신", cx, 400, 20, COLOR.ink, "center", 600);
    const b = RESTART_BUTTON;
    roundRect(ctx, b.x, b.y, b.width, b.height, 14);
    ctx.fillStyle = COLOR.player;
    ctx.fill();
    text(ctx, extras.touch ? "다시 하기" : "다시 하기 (스페이스)", cx, b.y + b.height / 2, 20, COLOR.eye, "center", 700);
    text(ctx, "심심한가요? 🦴 게임 고치기에서 바꿔 달라고 해 보세요", cx, 572, 16, COLOR.dim, "center", 500);
  }
  ctx.restore();
}
