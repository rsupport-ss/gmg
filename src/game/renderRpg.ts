// Draws the role-playing part: the land, monsters, merchant, sword, and the hero's numbers.

import { playerHalfHeight, playerHalfWidth, WORLD, type GameState, type Vec } from "./game";
import { roundRect, text } from "./render";
import { drawMountain, type MountainColors } from "./renderMountain";
import { ANNOUNCE_SECONDS, KING_WARN, maxHp, MERCHANT, MONSTERS, QUESTS, SWING_SECONDS, WEAPONS, xpForNext, type Monster } from "./rpg";

const INK = "#f4f1e8";
const DIM = "#9aa0b8";
const GOLD = "#ffd166";
const RED = "#ff7b6b";
const DARK = "#11131c";

/** The mountains, one part of them for each quest: a green foot, a forest at night, bare hills, the king's peak. */
const LANDS: readonly MountainColors[] = [
  { sky: "#14233a", glow: "#2b4654", moon: "#56697a", peak: "#2a3d4d", snow: "#435968", ridges: ["#21383a", "#1c3029"], pine: "#122219", ground: "#18271f", mark: "#2f4b39", rock: "#2b3835" },
  { sky: "#0d1522", glow: "#1d3340", moon: "#5d7486", peak: "#1f303d", snow: "#334855", ridges: ["#1a2d35", "#16262c"], pine: "#0d181d", ground: "#141f26", mark: "#28414a", rock: "#23323a" },
  { sky: "#2a1d22", glow: "#59402f", moon: "#7d6349", peak: "#443228", snow: "#5e4b3c", ridges: ["#3a2b21", "#30251c"], pine: "#1c1611", ground: "#292019", mark: "#4b3a2b", rock: "#3d3127" },
  { sky: "#180d1c", glow: "#4a2036", moon: "#7c3446", peak: "#35203a", snow: "#4a324c", ridges: ["#301c33", "#2a192c"], pine: "#170e19", ground: "#241725", mark: "#452a45", rock: "#372439" },
];

const land = (state: GameState) => LANDS[Math.min(state.rpg.quest, LANDS.length - 1)]!;
export const groundColor = (state: GameState): string => land(state).ground;

export function drawLand(ctx: CanvasRenderingContext2D, state: GameState): void {
  drawMountain(ctx, land(state));
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, full: number, color: string) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.min(1, Math.max(0, full)), h);
}

function eyes(ctx: CanvasRenderingContext2D, x: number, y: number, gap: number, r: number, color: string) {
  ctx.fillStyle = color;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * gap, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function shape(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

function monster(ctx: CanvasRenderingContext2D, m: Monster) {
  const { size, hp } = MONSTERS[m.kind];
  const s = size / 2;
  const white = m.hurt > 0;
  ctx.save();
  ctx.translate(m.x, m.y);
  if (m.kind === "slime") {
    const squash = 1 + Math.sin(m.age * 7) * 0.1;
    ctx.fillStyle = white ? "#ffffff" : "#5cc8e8";
    ctx.beginPath();
    ctx.ellipse(0, s, s * 1.1 * squash, (s * 1.7) / squash, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    eyes(ctx, 0, s * 0.2, 6, 3, DARK);
  } else if (m.kind === "bat") {
    const flap = Math.sin(m.age * 18) * 9;
    for (const side of [-1, 1]) shape(ctx, [[side * 4, -4], [side * s * 1.5, -8 - flap], [side * s * 1.2, 6 - flap * 0.4], [side * s * 0.7, 3], [side * 4, 7]], white ? "#ffffff" : "#7566a8");
    shape(ctx, [[-8, -4], [-7, -14], [-2, -8], [2, -8], [7, -14], [8, -4]], white ? "#ffffff" : "#9484cc");
    ctx.fillStyle = white ? "#ffffff" : "#9484cc";
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    eyes(ctx, 0, -1, 4, 2.2, "#ffe08a");
  } else if (m.kind === "goblin") {
    const skin = white ? "#ffffff" : "#d07a45";
    const step = Math.sin(m.age * 12) * 3;
    ctx.fillStyle = "#4d3a26";
    ctx.fillRect(-9, s - 8 + Math.min(0, step), 7, 8);
    ctx.fillRect(2, s - 8 + Math.min(0, -step), 7, 8);
    roundRect(ctx, -11, -1, 22, 17, 5);
    ctx.fillStyle = white ? "#ffffff" : "#85562f";
    ctx.fill();
    for (const side of [-1, 1]) shape(ctx, [[side * 10, -13], [side * 19, -22], [side * 12, -5]], skin);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -9, 13, 0, Math.PI * 2);
    ctx.fill();
    // An iron cap, and two tusks.
    ctx.fillStyle = "#7f8796";
    ctx.beginPath();
    ctx.arc(0, -13, 13, Math.PI, Math.PI * 2);
    ctx.fill();
    eyes(ctx, 0, -9, 5, 2.4, DARK);
    for (const side of [-1, 1]) shape(ctx, [[side * 3, -1], [side * 7, -1], [side * 6, -7]], INK);
    // Its club.
    ctx.strokeStyle = "#c99a62";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(13, 8);
    ctx.lineTo(21, -7 + step);
    ctx.stroke();
  } else {
    const warn = m.mood === "warn";
    if (warn) {
      // Where it is about to charge.
      ctx.save();
      ctx.rotate(Math.atan2(m.aim.y, m.aim.x));
      ctx.globalAlpha = 0.12 + 0.22 * (1 - m.moodLeft / KING_WARN);
      ctx.fillStyle = RED;
      ctx.fillRect(0, -s * 0.8, 305 + s, size * 0.8);
      ctx.restore();
      ctx.translate(Math.sin(m.age * 70) * 3, 0);
    }
    const flap = Math.sin(m.age * 4) * 5;
    shape(ctx, [[-20, -14], [20, -14], [s + 6 + flap, s], [-s - 6 - flap, s]], white ? "#ffffff" : "#6d1f39");
    roundRect(ctx, -24, -16, 48, 50, 12);
    ctx.fillStyle = white ? "#ffffff" : "#32283f";
    ctx.fill();
    for (const side of [-1, 1]) shape(ctx, [[side * 14, -34], [side * 36, -54], [side * 25, -22]], "#e9d9b8");
    ctx.fillStyle = white ? "#ffffff" : warn ? "#d8443f" : "#a83a4c";
    ctx.beginPath();
    ctx.arc(0, -22, 22, 0, Math.PI * 2);
    ctx.fill();
    shape(ctx, [[-15, -38], [-17, -56], [-7, -47], [0, -60], [7, -47], [17, -56], [15, -38]], GOLD);
    eyes(ctx, 0, -24, 8, 4, "#ffe08a");
    shape(ctx, [[-11, -13], [11, -13], [6, -7], [3, -12], [0, -7], [-3, -12], [-6, -7]], INK);
  }
  ctx.restore();
  if (m.kind !== "king" && m.hp < hp) bar(ctx, m.x - 18, m.y - s - 13, 36, 4, m.hp / hp, RED);
}

function merchant(ctx: CanvasRenderingContext2D, state: GameState, clock: number) {
  const { x, y } = MERCHANT;
  ctx.save();
  ctx.translate(x, y + Math.sin(clock * 2) * 1.5);
  shape(ctx, [[-17, 20], [-11, -6], [11, -6], [17, 20]], "#3f6f9e");
  ctx.fillStyle = "#f0c9a0";
  ctx.beginPath();
  ctx.arc(0, -12, 11, 0, Math.PI * 2);
  ctx.fill();
  shape(ctx, [[-17, -15], [0, -36], [17, -15]], "#7d5ba6");
  eyes(ctx, 0, -11, 4, 1.8, DARK);
  ctx.restore();
  const next = WEAPONS[state.rpg.weapon + 1];
  text(ctx, next ? `상인 · ${next.name} ${next.price}G` : "상인 · 다 팔렸어요", x, y + 36, 15, next && state.rpg.gold >= next.price ? GOLD : DIM, "center", 700);
}

/** What stands and walks on the ground, under the hero. */
export function drawActors(ctx: CanvasRenderingContext2D, state: GameState, clock: number): void {
  merchant(ctx, state, clock);
  for (const m of state.rpg.monsters) monster(ctx, m);
}

/** The hero's sword: at its side, or in an arc towards what it hits. */
export function drawSword(ctx: CanvasRenderingContext2D, state: GameState, at: Vec): void {
  const r = state.rpg;
  const halfWidth = playerHalfWidth(state.change, state.size);
  const halfHeight = playerHalfHeight(state.change, state.size);
  const blade = ["#c99a62", "#d5dcea", "#ffe08a"][r.weapon]!;
  const swinging = r.swing > 0;
  const t = 1 - r.swing / SWING_SECONDS;
  const angle = swinging ? r.swingAngle - 1.1 + t * 2.2 : state.side > 0 ? -1.1 : Math.PI + 1.1;
  const length = 34 * (0.7 + state.size * 0.3);
  ctx.save();
  if (swinging) {
    ctx.translate(at.x + Math.cos(angle) * halfWidth, at.y + Math.sin(angle) * halfHeight);
    ctx.strokeStyle = blade;
    ctx.globalAlpha = 0.35 * (1 - t);
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(0, 0, length, angle - 0.9, angle);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else ctx.translate(at.x + state.side * (halfWidth - 1), at.y + halfHeight * 0.35);
  ctx.rotate(angle);
  ctx.fillStyle = "#6b4023";
  ctx.fillRect(-5, -2.5, 11, 5);
  ctx.fillStyle = GOLD;
  ctx.fillRect(5, -7, 4, 14);
  shape(ctx, [[9, -3.5], [length, -3.5], [length + 6, 0], [length, 3.5], [9, 3.5]], blade);
  ctx.restore();
}

/** Numbers that float up, and the ring of a new level. */
export function drawFloaters(ctx: CanvasRenderingContext2D, state: GameState): void {
  const r = state.rpg;
  if (r.levelUp > 0 && !state.dead) {
    const t = 1 - r.levelUp / 1.8;
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(state.player.x, state.player.y, playerHalfHeight(state.change, state.size) + 10 + t * 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const y = Math.max(124, state.player.y - playerHalfHeight(state.change, state.size) - 24);
    text(ctx, "레벨 업!", Math.min(WORLD.width - 60, Math.max(60, state.player.x)), y, 24, GOLD, "center", 800);
  }
  for (const f of r.floaters) {
    ctx.globalAlpha = Math.min(1, f.life / 0.3);
    const x = f.tone === "gain" ? Math.min(WORLD.width - 100, Math.max(100, f.x)) : f.x;
    text(ctx, f.text, x, f.y, f.tone === "gain" ? 15 : 20, f.tone === "pain" ? RED : f.tone === "gain" ? GOLD : INK, "center", 800);
  }
  ctx.globalAlpha = 1;
}

/** Level, hit points and experience on the left; gold and weapon on the right; the quest in the middle. */
export function drawStatus(ctx: CanvasRenderingContext2D, state: GameState): void {
  const r = state.rpg;
  const most = maxHp(r.level);
  text(ctx, `Lv.${r.level} 용사`, 28, 26, 22, INK, "left", 800);
  bar(ctx, 28, 42, 210, 16, r.hp / most, r.hp <= most * 0.3 ? RED : "#4fb86a");
  text(ctx, `HP ${r.hp} / ${most}`, 133, 51, 13, INK, "center", 700);
  bar(ctx, 28, 61, 210, 6, r.xp / xpForNext(r.level), "#5cc8e8");
  text(ctx, `${r.gold}G`, WORLD.width - 28, 26, 22, GOLD, "right", 800);
  text(ctx, WEAPONS[r.weapon]!.name, WORLD.width - 28, 52, 16, INK, "right", 700);

  const quest = QUESTS[r.quest];
  if (!quest) return;
  const cx = WORLD.width / 2;
  const { name, hp } = MONSTERS[quest.kind];
  text(ctx, `${quest.place} · 퀘스트 ${r.quest + 1} / ${QUESTS.length}`, cx, 24, 16, DIM, "center", 700);
  const king = r.monsters.find((m) => m.kind === "king");
  text(ctx, quest.goal === 1 ? `${name} 물리치기` : `${name} 처치 ${r.defeated} / ${quest.goal}`, cx, 49, 21, INK, "center", 800);
  if (king) bar(ctx, cx - 150, 66, 300, 9, king.hp / hp, RED);
  if (r.announce > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, r.announce / 0.5, (ANNOUNCE_SECONDS - r.announce) / 0.25 + 0.01);
    // Under the recipe, not on it.
    text(ctx, `${quest.place}: ${quest.goal === 1 ? `${name} 등장!` : `${name} ${quest.goal}마리를 물리치자!`}`, cx, 446, 30, GOLD, "center", 800);
    ctx.restore();
  }
}
