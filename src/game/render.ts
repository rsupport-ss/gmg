// Draws a GameState on the canvas. The world is WORLD.width × WORLD.height and is scaled to fit,
// centered, whatever the shape of the screen.

import { DEADLY_POOPS, homeButtonShown, playerHalfHeight, POOP_FLIGHT, POOP_LIFE, POOP_RADIUS, RESTART_BUTTON, STAR_RADIUS, VILLAIN_SIZE, WORLD, type GameState, type Poop, type Vec, type Villain } from "./game";
import { drawHomeButton, drawOff } from "./renderHome";
import { again, arrow, at, crown, DARK, GOLD, GREEN, heart, INK, keyboard, KEYBOARD_HEIGHT, KEYBOARD_WIDTH, number, pips, RED, tap, trophy } from "./renderIcons";
import { antenna, HEAD_FORWARD, part, player, rivets, visor } from "./renderRobot";
import { bar, drawActors, drawFloaters, drawLand, drawLevel, drawStatus, drawSword, groundColor, monsterIcon } from "./renderRpg";
import { QUESTS } from "./rpg";

const COLOR = {
  page: "#11131c",
  star: "#7ee0c3",
  spark: "#ffffff",
  poop: "#9a6238",
  poopEdge: "#6b4023",
  villain: "#8d6be8",
  villainEdge: "#5f41b5",
  horn: "#ff7b6b",
  sick: "#9bd46a",
};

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

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/** A poop around the origin. */
function poopShape(ctx: CanvasRenderingContext2D) {
  const r = POOP_RADIUS;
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
  poopShape(ctx);
  ctx.restore();
}

/** The villain: a horned purple robot with an angry screen, hopping on its spring as it goes. */
function villain(ctx: CanvasRenderingContext2D, v: Villain, clock: number) {
  const s = VILLAIN_SIZE;
  const look = Math.sign(v.goal.x - v.x) * 3;
  ctx.save();
  ctx.translate(v.x, v.y - Math.abs(Math.sin(clock * 8)) * 6);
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
  antenna(ctx, 0, -s / 2, 10, clock, COLOR.villainEdge);
  roundRect(ctx, -s / 2, -s / 2, s, s, 7);
  ctx.fillStyle = COLOR.villain;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = COLOR.villainEdge;
  ctx.stroke();
  visor(ctx, look, -4, 36, 17, 9, 7, RED);
  // Its brows: the plate comes down over the eyes.
  ctx.fillStyle = COLOR.villain;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(look + side * 19, -14);
    ctx.lineTo(look, -14);
    ctx.lineTo(look, -4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = COLOR.villainEdge;
  for (let i = -2; i <= 2; i++) ctx.fillRect(i * 6 - 1.5, 10, 3, 7);
  rivets(ctx, [[-18, 18], [18, 18], [-18, -18], [18, -18]], COLOR.villainEdge);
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

/** Poops eaten, out of those that kill. */
function poopsEaten(ctx: CanvasRenderingContext2D, state: GameState, right: number, y: number) {
  for (let i = 0; i < DEADLY_POOPS; i++) {
    ctx.save();
    ctx.globalAlpha = i < state.poopsEaten ? 1 : 0.22;
    at(ctx, right - 11 - (DEADLY_POOPS - 1 - i) * 27, y, 0.8, () => poopShape(ctx));
    ctx.restore();
  }
}

/** The title without words: whom to beat on the way to the crown, what is good and bad, and how to walk. */
function title(ctx: CanvasRenderingContext2D, extras: Extras) {
  const cx = WORLD.width / 2;
  QUESTS.forEach((q, i) => {
    const x = cx - 270 + i * 150;
    monsterIcon(ctx, q.kind, x, 78, q.kind === "king" ? 0.75 : 1.25, extras.clock);
    arrow(ctx, x + 75, 78, 24, 0, GOLD);
  });
  crown(ctx, cx + 330, 78, 54);

  star(ctx, cx - 150, 178, 15, 0);
  ctx.fillStyle = COLOR.star;
  ctx.fill();
  arrow(ctx, cx - 115, 178, 20, 0, GREEN);
  heart(ctx, cx - 80, 178, 28);
  at(ctx, cx + 80, 180, 1, () => poopShape(ctx));
  arrow(ctx, cx + 115, 178, 20, 0, RED);
  heart(ctx, cx + 150, 178, 28, "#4b4f59");

  if (extras.touch) tap(ctx, cx, 470, 110, extras.clock, GOLD);
  else keyboard(ctx, cx - (KEYBOARD_WIDTH * 22) / 2, 410, 22, true);
}

/** How it went: at the edges, as after a victory the player can still walk around and eat stars in between. */
function result(ctx: CanvasRenderingContext2D, state: GameState, extras: Extras) {
  const cx = WORLD.width / 2;
  drawLevel(ctx, state, 28, 28);
  QUESTS.forEach((q, i) => {
    const done = i < state.rpg.quest;
    ctx.save();
    ctx.globalAlpha = done ? 1 : 0.3;
    monsterIcon(ctx, q.kind, 44 + i * 48, 68, q.kind === "king" ? 0.36 : 0.75, 0);
    ctx.restore();
    if (done) pips(ctx, 28 + i * 48, 92, 34, 4, 1, 1, GREEN);
  });
  poopsEaten(ctx, state, WORLD.width - 28, 28);
  for (let i = 0; i < Math.min(5, state.villainsEaten); i++)
    at(ctx, WORLD.width - 42 - i * 32, 68, 0.55, () => villain(ctx, { x: 0, y: 0, goal: { x: 0, y: 0 }, stay: 0, nextThrow: 0 }, 0));

  // The points, and under them how far they are to the best ones, next to the cup. All golden once they are the best.
  const best = state.score > 0 && state.score >= extras.best;
  number(ctx, state.score, cx, 34, 46, "center", best ? GOLD : INK);
  bar(ctx, cx - 115, 64, 230, 10, state.score / Math.max(1, extras.best, state.score), best ? GOLD : COLOR.star);
  trophy(ctx, cx + 138, 69, 26, GOLD);
  number(ctx, Math.max(extras.best, state.score), cx + 157, 70, 22, "left", GOLD);
  if (state.won) crown(ctx, cx, 122, 70);
  if (state.dead) {
    // What did it.
    if (state.poopsEaten >= DEADLY_POOPS) at(ctx, cx, 140, 2.6, () => poopShape(ctx));
    else {
      const kind = QUESTS[state.rpg.quest]?.kind ?? "king";
      monsterIcon(ctx, kind, cx, 150, kind === "king" ? 1 : 2, extras.clock);
    }
  }
  const b = RESTART_BUTTON;
  roundRect(ctx, b.x, b.y, b.width, b.height, 14);
  ctx.fillStyle = GOLD;
  ctx.fill();
  again(ctx, cx, b.y + b.height / 2 + 1, 30, DARK);
}

export interface Extras {
  /** The best score this player has made in this visit (or their platform best, once known). */
  best: number;
  /** Time on a steady clock, seconds: for idle motion. */
  clock: number;
  /** Whether the pointer is a finger: the title shows a tap instead of the keyboard. */
  touch: boolean;
}

export function render(ctx: CanvasRenderingContext2D, width: number, height: number, view: View, state: GameState, extras: Extras): void {
  ctx.fillStyle = COLOR.page;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(view.offsetX, view.offsetY);
  ctx.scale(view.scale, view.scale);

  roundRect(ctx, 0, 0, WORLD.width, WORLD.height, 22);
  ctx.fillStyle = groundColor(state);
  ctx.fill();
  ctx.save();
  ctx.clip();

  if (state.phase === "off") {
    drawOff(ctx, state, extras.clock);
    ctx.restore();
    ctx.restore();
    return;
  }

  drawLand(ctx, state);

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
    // Dims the field and the villain: the body and the result stand out.
    ctx.globalAlpha = 0.65 * fall;
    ctx.fillStyle = COLOR.page;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.globalAlpha = 1;
  }
  // Lying down it is as wide as it was tall: keep all of it on the field.
  const reach = playerHalfHeight(state.change, state.size) * fall;
  const x = Math.min(WORLD.width - reach, Math.max(reach, state.player.x));
  if (!state.dead && state.phase !== "ready") drawSword(ctx, state, { x, y: state.player.y + idle });
  // Blinks while nothing can hurt it.
  if (state.phase === "playing" && state.rpg.safe > 0 && Math.floor(extras.clock * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  player(ctx, x, state.player.y + idle, state.facing, state.side, state.change, state.phase === "ready" ? 2.4 : state.size, fall, extras.clock);
  ctx.globalAlpha = 1;
  if (state.sick > 0 && !state.dead) sickness(ctx, state, extras.clock);
  if (!state.dead) villainAndThrown();
  drawFloaters(ctx, state);
  ctx.restore();

  if (state.phase === "playing") {
    drawStatus(ctx, state, extras.clock);
    poopsEaten(ctx, state, WORLD.width - 28, 72);
    number(ctx, state.score, WORLD.width - 28, 108, 28, "right", INK);
    if (!extras.touch) {
      ctx.globalAlpha = 0.7;
      keyboard(ctx, (WORLD.width - KEYBOARD_WIDTH * 11) / 2, WORLD.height - 8 - KEYBOARD_HEIGHT * 11, 11, true);
      ctx.globalAlpha = 1;
    }
  } else if (state.phase === "ready") title(ctx, extras);
  else result(ctx, state, extras);
  if (homeButtonShown(state)) drawHomeButton(ctx, state);
  ctx.restore();
}
