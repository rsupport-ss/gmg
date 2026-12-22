// The game itself, as rules only: no canvas, no DOM, no clock. `update` moves the world one step.
// This is the part players' prompts change most, so it stays small and testable (test/game.test.ts).
//
// The seed game was a small square picking up stars for 30 seconds. A player asked for the game to be
// over as soon as it starts, so a round now has no time at all. Everything else is meant to come from
// players.

export const WORLD = { width: 960, height: 600 } as const;
/** 0: the round is over on the first step after it starts. */
export const ROUND_SECONDS: number = 0;
export const PLAYER_SIZE = 34;
export const PLAYER_SPEED = 330;
export const STAR_RADIUS = 13;
export const STAR_COUNT = 5;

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
}

export type Random = () => number;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function spawnStar(state: GameState, random: Random): Star {
  const margin = STAR_RADIUS + 24;
  // Not on top of the player: try a few places and keep the first that is far enough.
  let x = 0;
  let y = 0;
  for (let i = 0; i < 8; i++) {
    x = margin + random() * (WORLD.width - margin * 2);
    y = margin + 56 + random() * (WORLD.height - margin * 2 - 56);
    if (Math.hypot(x - state.player.x, y - state.player.y) > 120) break;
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

/** Advances the game by `dt` seconds. Returns what happened, for sound, telemetry and scores. */
export function update(state: GameState, input: Input, dt: number, random: Random): { collected: number; ended: boolean } {
  state.phaseTime += dt;
  for (const s of state.sparks) s.life -= dt;
  state.sparks = state.sparks.filter((s) => s.life > 0);

  if (state.phase !== "playing") {
    // A short pause after a round so a held key does not skip the result.
    if (input.action && (state.phase === "ready" || state.phaseTime > 0.6)) startRound(state, random);
    return { collected: 0, ended: false };
  }

  const h = heading(state, input);
  if (h.x !== 0 || h.y !== 0) state.facing = h;
  const half = PLAYER_SIZE / 2;
  state.player.x = clamp(state.player.x + h.x * PLAYER_SPEED * dt, half, WORLD.width - half);
  state.player.y = clamp(state.player.y + h.y * PLAYER_SPEED * dt, half, WORLD.height - half);

  let collected = 0;
  for (const star of state.stars) star.age += dt;
  state.stars = state.stars.filter((star) => {
    if (Math.hypot(star.x - state.player.x, star.y - state.player.y) > STAR_RADIUS + half) return true;
    collected++;
    for (let i = 0; i < 6; i++) state.sparks.push({ x: star.x + (random() - 0.5) * 30, y: star.y + (random() - 0.5) * 30, life: 0.35 + random() * 0.2 });
    return false;
  });
  state.score += collected;
  while (state.stars.length < STAR_COUNT) state.stars.push(spawnStar(state, random));

  state.timeLeft = Math.max(0, state.timeLeft - dt);
  if (state.timeLeft === 0) {
    state.phase = "over";
    state.phaseTime = 0;
    return { collected, ended: true };
  }
  return { collected, ended: false };
}
