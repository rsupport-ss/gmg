// The game itself, as rules only: no canvas, no DOM, no clock. `update` moves the world one step.
// This is the part players' prompts change most, so it stays small and testable (test/game.test.ts).
//
// The seed game was a small square picking up stars for 30 seconds. A player asked for the game to be
// over as soon as it starts, so a round now has no time at all. The same player asked for stars to turn
// the square into a woman little by little, so after the end the player can still walk around and eat
// stars: those change the body, never the score. Everything else is meant to come from players.

export const WORLD = { width: 960, height: 600 } as const;
/** 0: the round is over on the first step after it starts. */
export const ROUND_SECONDS: number = 0;
export const PLAYER_SIZE = 34;
export const PLAYER_SPEED = 330;
export const STAR_RADIUS = 13;
export const STAR_COUNT = 5;
/** Stars to eat for the whole change from a square to a woman. */
export const STARS_TO_CHANGE = 10;
/** How tall the player is once fully changed. */
export const GROWN_HEIGHT = 84;
/** How much of the change is shown per second, so each star is seen to do its part. */
const CHANGE_SPEED = 0.4;
/** "Play again" on the result screen. Presses anywhere else there walk. */
export const RESTART_BUTTON = { x: WORLD.width / 2 - 110, y: 496, width: 220, height: 50 } as const;

export type Phase = "ready" | "playing" | "over";

export interface Vec {
  x: number;
  y: number;
}

export interface Star extends Vec {
  id: number;
  /** Seconds since it appeared (for its pop-in). */
  age: number;
}

export interface Spark extends Vec {
  /** Seconds left to live. */
  life: number;
}

export interface GameState {
  phase: Phase;
  player: Vec;
  /** The way the player last moved (unit vector), for drawing where it looks. */
  facing: Vec;
  stars: Star[];
  sparks: Spark[];
  score: number;
  /** Stars eaten since the round started, after its end too. */
  eaten: number;
  /** How far the body has changed: 0 a square, 1 a woman. Follows `eaten` smoothly. */
  change: number;
  timeLeft: number;
  /** Seconds since this phase began. */
  phaseTime: number;
  nextStarId: number;
}

/** What the player wants this step. */
export interface Input {
  /** A direction from keys, each part -1..1 (0,0: none). */
  dir: Vec;
  /** A point in the world to walk to (pointer held down), or null. */
  target: Vec | null;
  /** Start or restart was pressed this step. */
  action: boolean;
  /** Where the action was pressed in the world, or null when it came from a key. */
  press: Vec | null;
}

export type Random = () => number;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Half the player's height: it grows taller as the body changes. */
export const playerHalfHeight = (change: number) => (PLAYER_SIZE + (GROWN_HEIGHT - PLAYER_SIZE) * change) / 2;

/** Whether `p` is on the restart button, or within `around` of it. */
function onRestart(p: Vec, around = 0): boolean {
  const b = RESTART_BUTTON;
  return p.x >= b.x - around && p.x <= b.x + b.width + around && p.y >= b.y - around && p.y <= b.y + b.height + around;
}

function spawnStar(state: GameState, random: Random): Star {
  const margin = STAR_RADIUS + 24;
  // Not on top of the player or under the restart button: try a few places and keep the first good one.
  let x = 0;
  let y = 0;
  for (let i = 0; i < 8; i++) {
    x = margin + random() * (WORLD.width - margin * 2);
    y = margin + 56 + random() * (WORLD.height - margin * 2 - 56);
    if (Math.hypot(x - state.player.x, y - state.player.y) > 120 && !onRestart({ x, y }, STAR_RADIUS + 6)) break;
  }
  return { id: state.nextStarId++, x, y, age: 0 };
}

export function createGame(): GameState {
  return {
    phase: "ready",
    player: { x: WORLD.width / 2, y: WORLD.height / 2 },
    facing: { x: 1, y: 0 },
    stars: [],
    sparks: [],
    score: 0,
    eaten: 0,
    change: 0,
    timeLeft: ROUND_SECONDS,
    phaseTime: 0,
    nextStarId: 1,
  };
}

export function startRound(state: GameState, random: Random): void {
  state.phase = "playing";
  state.phaseTime = 0;
  state.player = { x: WORLD.width / 2, y: WORLD.height / 2 };
  state.score = 0;
  state.eaten = 0;
  state.change = 0;
  state.timeLeft = ROUND_SECONDS;
  state.sparks = [];
  state.stars = [];
  for (let i = 0; i < STAR_COUNT; i++) state.stars.push(spawnStar(state, random));
}

/** Where the player is heading: keys win over the pointer. */
function heading(state: GameState, input: Input): Vec {
  const len = Math.hypot(input.dir.x, input.dir.y);
  if (len > 0) return { x: input.dir.x / len, y: input.dir.y / len };
  if (input.target) {
    const dx = input.target.x - state.player.x;
    const dy = input.target.y - state.player.y;
    const dist = Math.hypot(dx, dy);
    // Close enough: stand still instead of shaking around the point.
    if (dist > 6) return { x: dx / dist, y: dy / dist };
  }
  return { x: 0, y: 0 };
}

/** Walks the player, lets it eat the stars it touches and changes its body. Returns the stars eaten. */
function walkAndEat(state: GameState, input: Input, dt: number, random: Random): number {
  state.change = Math.min(1, state.eaten / STARS_TO_CHANGE, state.change + CHANGE_SPEED * dt);
  const h = heading(state, input);
  if (h.x !== 0 || h.y !== 0) state.facing = h;
  const half = PLAYER_SIZE / 2;
  const halfHeight = playerHalfHeight(state.change);
  state.player.x = clamp(state.player.x + h.x * PLAYER_SPEED * dt, half, WORLD.width - half);
  state.player.y = clamp(state.player.y + h.y * PLAYER_SPEED * dt, halfHeight, WORLD.height - halfHeight);

  let eaten = 0;
  for (const star of state.stars) star.age += dt;
  state.stars = state.stars.filter((star) => {
    // A tall body touches with its whole height, not only its middle.
    const dy = Math.max(0, Math.abs(star.y - state.player.y) - (halfHeight - half));
    if (Math.hypot(star.x - state.player.x, dy) > STAR_RADIUS + half) return true;
    eaten++;
    for (let i = 0; i < 6; i++) state.sparks.push({ x: star.x + (random() - 0.5) * 30, y: star.y + (random() - 0.5) * 30, life: 0.35 + random() * 0.2 });
    return false;
  });
  state.eaten += eaten;
  while (state.stars.length < STAR_COUNT) state.stars.push(spawnStar(state, random));
  return eaten;
}

/** Advances the game by `dt` seconds. Returns what happened, for sound, telemetry and scores. */
export function update(state: GameState, input: Input, dt: number, random: Random): { collected: number; ended: boolean } {
  state.phaseTime += dt;
  for (const s of state.sparks) s.life -= dt;
  state.sparks = state.sparks.filter((s) => s.life > 0);

  if (state.phase !== "playing") {
    // Walking keys start the first round too, so the whole game can be played without the mouse.
    const walk = input.dir.x !== 0 || input.dir.y !== 0;
    // A short pause after a round so a held key does not skip the result.
    const restart = state.phaseTime > 0.6 && (input.press === null || onRestart(input.press));
    if (state.phase === "ready" ? input.action || walk : input.action && restart) startRound(state, random);
    else if (state.phase === "over") walkAndEat(state, input, dt, random);
    return { collected: 0, ended: false };
  }

  const collected = walkAndEat(state, input, dt, random);
  state.score += collected;

  state.timeLeft = Math.max(0, state.timeLeft - dt);
  if (state.timeLeft === 0) {
    state.phase = "over";
    state.phaseTime = 0;
    return { collected, ended: true };
  }
  return { collected, ended: false };
}
