// Draws the role-playing part: the land, monsters, merchant, sword, and the hero's numbers.

import { GROWTH_STEPS, growthSteps, playerHalfHeight, playerHalfWidth, STARS_TO_CHANGE, WORLD, type GameState, type Vec } from "./game";
import { roundRect } from "./render";
import { arrow, at, BLUE, coin, DARK, GOLD, GREEN, heart, INK, MINT, pips, RED, sword } from "./renderIcons";
import { drawMountain, type MountainColors } from "./renderMountain";
import { antenna, rivets, visor } from "./renderRobot";
import { ANNOUNCE_SECONDS, KING_WARN, maxHp, MERCHANT, MONSTERS, QUESTS, SWING_SECONDS, WEAPONS, xpForNext, type Monster, type MonsterKind } from "./rpg";

/** The colors of the blades, as in WEAPONS. */
const BLADES = ["#c99a62", "#d5dcea", "#ffe08a"] as const;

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

export function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, full: number, color: string) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.min(1, Math.max(0, full)), h);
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
    antenna(ctx, 0, -s * 0.6 / squash, 9, m.age, "#2f7f99");
    visor(ctx, 0, s * 0.15, 24, 11, 6, 5, "#eaffff");
    rivets(ctx, [[-13, s - 4], [0, s - 4], [13, s - 4]], "#2f7f99");
  } else if (m.kind === "bat") {
    const flap = Math.sin(m.age * 18) * 9;
    for (const side of [-1, 1]) shape(ctx, [[side * 4, -4], [side * s * 1.5, -8 - flap], [side * s * 1.2, 6 - flap * 0.4], [side * s * 0.7, 3], [side * 4, 7]], white ? "#ffffff" : "#7566a8");
    shape(ctx, [[-8, -4], [-7, -14], [-2, -8], [2, -8], [7, -14], [8, -4]], white ? "#ffffff" : "#9484cc");
    ctx.fillStyle = white ? "#ffffff" : "#9484cc";
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    visor(ctx, 0, -1, 17, 8, 4, 4, "#ffe08a");
    for (const side of [-1, 1]) rivets(ctx, [[side * s * 0.75, -3 - flap * 0.5], [side * s * 1.2, -4 - flap * 0.8]], "#3f3566");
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
    // An iron cap, and two steel tusks.
    ctx.fillStyle = "#7f8796";
    ctx.beginPath();
    ctx.arc(0, -13, 13, Math.PI, Math.PI * 2);
    ctx.fill();
    antenna(ctx, 0, -26, 7, m.age, "#7f8796");
    visor(ctx, 0, -9, 21, 9, 5, 5, "#ffb35c");
    rivets(ctx, [[-7, 3], [7, 3], [-7, 12], [7, 12]], "#3b2412");
    for (const side of [-1, 1]) shape(ctx, [[side * 3, -2], [side * 7, -2], [side * 6, 6]], INK);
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
    visor(ctx, 0, -24, 34, 13, 8, 8, "#ffe08a");
    // A reactor in its chest.
    ctx.fillStyle = DARK;
    ctx.beginPath();
    ctx.arc(0, 14, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = Math.sin(m.age * 6) > 0 ? RED : "#b3473f";
    ctx.beginPath();
    ctx.arc(0, 14, 6, 0, Math.PI * 2);
    ctx.fill();
    rivets(ctx, [[-18, -6], [18, -6], [-18, 28], [18, 28]], "#8d7fa3");
    shape(ctx, [[-11, -13], [11, -13], [6, -7], [3, -12], [0, -7], [-3, -12], [-6, -7]], INK);
  }
  ctx.restore();
  if (m.kind !== "king" && m.hp < hp) bar(ctx, m.x - 18, m.y - s - 13, 36, 4, m.hp / hp, RED);
}

/** A picture of a monster of this kind. */
export function monsterIcon(ctx: CanvasRenderingContext2D, kind: MonsterKind, x: number, y: number, scale: number, clock: number): void {
  at(ctx, x, y, scale, () => monster(ctx, { x: 0, y: 0, id: 0, kind, hp: MONSTERS[kind].hp, age: clock, hurt: 0, mood: "walk", moodLeft: 0, aim: { x: 1, y: 0 } }));
}

/** The merchant, a robot on a wheel; under it the sword it sells and how much of its price there is. */
function merchant(ctx: CanvasRenderingContext2D, state: GameState, clock: number) {
  const { x, y } = MERCHANT;
  ctx.save();
  ctx.translate(x, y + Math.sin(clock * 2) * 1.5);
  ctx.fillStyle = "#3b4152";
  ctx.beginPath();
  ctx.arc(0, 19, 6, 0, Math.PI * 2);
  ctx.fill();
  shape(ctx, [[-15, 17], [-11, -4], [11, -4], [15, 17]], "#3f6f9e");
  rivets(ctx, [[-8, 12], [8, 12]], "#24435f");
  roundRect(ctx, -11, -23, 22, 20, 4);
  ctx.fillStyle = "#c9b08c";
  ctx.fill();
  shape(ctx, [[-17, -19], [0, -38], [17, -19]], "#7d5ba6");
  visor(ctx, 0, -12, 18, 9, 4, 4, MINT);
  ctx.restore();
  const next = WEAPONS[state.rpg.weapon + 1];
  if (!next) return;
  const enough = state.rpg.gold >= next.price;
  sword(ctx, x - 26, y + 39, 24, BLADES[state.rpg.weapon + 1]!);
  bar(ctx, x - 8, y + 35, 52, 8, state.rpg.gold / next.price, enough ? GREEN : GOLD);
  if (enough) arrow(ctx, x, y - 54 + Math.sin(clock * 6) * 4, 22, Math.PI / 2, GREEN);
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
  const blade = BLADES[r.weapon]!;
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

/** Marks that float up from a hit, a wound or a gain, and the ring of a new level. */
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
    arrow(ctx, Math.min(WORLD.width - 60, Math.max(60, state.player.x)), y, 34, -Math.PI / 2, GOLD);
  }
  for (const f of r.floaters) {
    ctx.globalAlpha = Math.min(1, f.life / 0.3);
    if (f.tone === "gain") coin(ctx, f.x, f.y, 20);
    else if (f.tone === "pain") {
      // A heart with a crack in it.
      heart(ctx, f.x, f.y, 24);
      ctx.strokeStyle = DARK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [px, py] of [[0, -6], [-3, -1], [3, 2], [0, 10]] as const) ctx.lineTo(f.x + px, f.y + py);
      ctx.stroke();
    } else {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + 0.3;
        ctx.moveTo(f.x + Math.cos(a) * 4, f.y + Math.sin(a) * 4);
        ctx.lineTo(f.x + Math.cos(a) * 10, f.y + Math.sin(a) * 10);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/** A plate for each level. */
export function drawLevel(ctx: CanvasRenderingContext2D, state: GameState, x: number, y: number): void {
  const { level } = state.rpg;
  arrow(ctx, x + 9, y, 20, -Math.PI / 2, GOLD);
  const shown = Math.max(10, level);
  pips(ctx, x + 26, y - 6, 184, 12, shown, level, GOLD);
}

/**
 * On the left level, hit points, experience and the change into a dinosaur; on the right the sword and the
 * gold towards the next one; in the middle the quest: whom to beat, and a plate for each one beaten.
 */
export function drawStatus(ctx: CanvasRenderingContext2D, state: GameState, clock: number): void {
  const r = state.rpg;
  const most = maxHp(r.level);
  drawLevel(ctx, state, 28, 22);
  heart(ctx, 37, 48, 22);
  bar(ctx, 54, 40, 184, 16, r.hp / most, r.hp <= most * 0.3 ? RED : GREEN);
  bar(ctx, 54, 61, 184, 6, r.xp / xpForNext(r.level), BLUE);
  // The change into a dinosaur first, then getting bigger.
  const steps = growthSteps(state.eaten);
  ctx.fillStyle = MINT;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const far = i % 2 === 0 ? 10 : 4.6;
    ctx.lineTo(37 + Math.cos(a) * far, 82 + Math.sin(a) * far);
  }
  ctx.fill();
  if (steps > 0) pips(ctx, 54, 77, 184, 10, GROWTH_STEPS, steps, "#ff9f5a");
  else pips(ctx, 54, 77, 184, 10, STARS_TO_CHANGE, state.eaten, MINT);

  const right = WORLD.width - 28;
  sword(ctx, right - 12, 26, 28, BLADES[r.weapon]!);
  const next = WEAPONS[r.weapon + 1];
  if (next) {
    bar(ctx, right - 128, 21, 96, 10, r.gold / next.price, GOLD);
    coin(ctx, right - 144, 26, 22);
  }

  const quest = QUESTS[r.quest];
  if (!quest) return;
  const cx = WORLD.width / 2;
  const { hp } = MONSTERS[quest.kind];
  const king = quest.kind === "king";
  pips(ctx, cx - 60, 12, 120, 5, QUESTS.length, r.quest + 1, INK);
  monsterIcon(ctx, quest.kind, cx - 148, 44, king ? 0.42 : 0.9, clock);
  if (king) bar(ctx, cx - 115, 38, 260, 12, (r.monsters.find((m) => m.kind === "king")?.hp ?? hp) / hp, RED);
  else pips(ctx, cx - 115, 38, 260, 12, quest.goal, r.defeated, GOLD);
  if (r.announce > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, r.announce / 0.5, (ANNOUNCE_SECONDS - r.announce) / 0.25 + 0.01);
    monsterIcon(ctx, quest.kind, cx, 160, king ? 1.3 : 2.6, clock);
    ctx.restore();
  }
}
