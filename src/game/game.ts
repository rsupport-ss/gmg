// The game itself, as rules only: no canvas, no DOM, no clock. `update` moves the world one step.
// This is the part players' prompts change most, so it stays small and testable (test/game.test.ts).
//
// The seed game was a small square picking up stars for 30 seconds. A player asked for the game to be
// over as soon as it starts, so a round now has no time at all. The same player asked for stars to change
// the square's body little by little, so after the end the player can still walk around and eat stars:
// those change the body, never the score. It first became a woman; a later player made it a dinosaur.
// Another asked for a villain who scatters poop: eating one undoes a star's worth of the change and slows
// the player for a while; the third one in a round is deadly. And another asked to get bigger and bigger
// from the tenth star on, and another to catch and eat the villain itself. Then a player asked for the genre to
// become an RPG (rpg.ts): a round is now an adventure that lasts until the hero dies or beats the demon
// king, instead of being over at once. Stars, dinosaur, villain and poop live on in it. A player who wanted
// to go home asked to have the game switched off: the hero can go home at any time, which ends the round
// with the points made so far and turns the screen off. Another asked for a loading time of 100 seconds: the
// game loads that long once, when it is opened. Another asked for robots and for no writing at all: the screen
// tells everything in pictures (renderIcons.ts). Everything else is meant to come from players.

import { adventure, createRpg, fadeRpg, gainXp, heal, STAR_HEAL, STAR_XP, VILLAIN_XP, type Rpg } from "./rpg";

export const WORLD = { width: 960, height: 600 } as const;
export const PLAYER_SIZE = 34;
export const PLAYER_SPEED = 330;
export const STAR_RADIUS = 13;
export const STAR_COUNT = 5;
/** Stars to eat for the whole change from a square to a dinosaur. */
export const STARS_TO_CHANGE = 10;
/** How tall the player is once fully changed. */
export const GROWN_HEIGHT = 84;
/** How wide it is then, snout to tail. */
export const GROWN_WIDTH = 68;
/** Steps of getting bigger, one per star from the one that completes the change. */
export const GROWTH_STEPS = 15;
/** How many times its usual size the player is after all of them. */
export const BIGGEST = 2.2;
/** How much bigger (in times its usual size) the player gets per second, so growing is seen. */
const GROW_SPEED = 0.3;
/** How much of the change is shown per second, so each star is seen to do its part. */
const CHANGE_SPEED = 0.4;
export const VILLAIN_SIZE = 46;
const VILLAIN_SPEED = 170;
/** Seconds of walking around before the villain first shows up, and between its visits. */
export const VILLAIN_AWAY = 5;
/** Seconds the villain stays before it walks off. */
export const VILLAIN_STAY = 12;
/** Stars of change the villain is worth when it is caught and eaten. */
export const VILLAIN_WORTH = 3;
/** Seconds the joy of having eaten the villain lasts. */
export const GULP_SECONDS = 2;
/** Seconds between two throws. */
const THROW_EVERY = 1.5;
export const POOP_RADIUS = 14;
/** Seconds a thrown poop is in the air: it cannot be eaten until it lands. */
export const POOP_FLIGHT = 0.7;
/** Seconds a poop exists, flight included. */
export const POOP_LIFE = 9;
/** Seconds the player is slowed after eating a poop, and how fast it still walks. */
export const SICK_SECONDS = 2.5;
const SICK_SPEED = 0.45;
/** Poops eaten in one round that kill the player. */
export const DEADLY_POOPS = 3;
/** "Play again" on the result screen. Presses anywhere else there walk. */
export const RESTART_BUTTON = { x: WORLD.width / 2 - 110, y: 496, width: 220, height: 50 } as const;

/** "Go home": pressed twice, it switches the game off. */
export const HOME_BUTTON = { x: WORLD.width - 28 - 172, y: 96, width: 172, height: 48 } as const;
/** Seconds in which the second press has to come, so a stray one does not end an adventure. */
export const HOME_ASK_SECONDS = 2.5;
/** Seconds the screen takes to go off. It can be switched on again after them. */
export const HOME_OFF_SECONDS = 0.7;

/** Seconds the game loads when it is opened, before the title. */
export const LOADING_SECONDS = 100;

/** "loading": the game was just opened. "off": the hero went home and the game is switched off, until it is switched on again. */
export type Phase = "loading" | "ready" | "playing" | "over" | "off";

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

/** Where it lands is (x, y); it is thrown from `from`. */
export interface Poop extends Vec {
  from: Vec;
  /** Seconds since it was thrown. */
  age: number;
}

export interface Villain extends Vec {
  /** Where it is walking to. */
  goal: Vec;
  /** Seconds left before it walks off. */
  stay: number;
  nextThrow: number;
}

export interface GameState {
  phase: Phase;
  player: Vec;
  /** The way the player last moved (unit vector), for drawing where it looks. */
  facing: Vec;
  /** The side it last walked to, 1 right or -1 left: a dinosaur is seen from the side. */
  side: 1 | -1;
  stars: Star[];
  sparks: Spark[];
  /** Null while it is away. */
  villain: Villain | null;
  /** Seconds until the villain comes, while it is away. */
  villainIn: number;
  poops: Poop[];
  /** Seconds left of being slowed by a poop. */
  sick: number;
  /** Poops eaten since the round started. Stars do not undo them. */
  poopsEaten: number;
  /** Villains caught and eaten since the round started. */
  villainsEaten: number;
  /** Seconds left of showing that the villain was just eaten. */
  gulp: number;
  /** Killed by poop or a monster: nothing moves until a new round. */
  dead: boolean;
  /** The demon king is beaten. */
  won: boolean;
  rpg: Rpg;
  /** Seconds left in which pressing "go home" once more switches the game off. */
  homeAsk: number;
  /** Experience from quest monsters, plus a bonus for beating the king that is higher when quick. */
  score: number;
  /** Stars eaten since the round started, after a victory too, less one for each poop, plus VILLAIN_WORTH per villain. */
  eaten: number;
  /** How far the body has changed: 0 a square, 1 a dinosaur. Follows `eaten` smoothly. */
  change: number;
  /** How many times its usual size the body is, 1..BIGGEST. Follows `eaten` smoothly. */
  size: number;
  /** Seconds since this phase began. */
  phaseTime: number;
  nextStarId: number;
}

/** What the player wants this step. */
export interface Input {
  /** A direction from keys, each part -1..1 (0,0: none). */
  dir: Vec;
  /** A point in the world to walk to (finger held down), or null. */
  target: Vec | null;
  /** Start or restart was pressed this step. */
  action: boolean;
  /** Where the action was pressed in the world, or null when it came from a key. */
  press: Vec | null;
  /** The key for going home was pressed this step. */
  home: boolean;
}

export type Random = () => number;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Half the player's height: it grows taller as the body changes, and then bigger all over. */
export const playerHalfHeight = (change: number, size: number) => ((PLAYER_SIZE + (GROWN_HEIGHT - PLAYER_SIZE) * change) / 2) * size;

/** Half the player's width, in the same way. */
export const playerHalfWidth = (change: number, size: number) => ((PLAYER_SIZE + (GROWN_WIDTH - PLAYER_SIZE) * change) / 2) * size;

/** Steps of getting bigger that `eaten` stars are worth, 0..GROWTH_STEPS. */
export const growthSteps = (eaten: number) => clamp(eaten - STARS_TO_CHANGE + 1, 0, GROWTH_STEPS);

/** Whether `p` is on the button `b`, or within `around` of it. */
function onButton(b: Vec & { width: number; height: number }, p: Vec, around = 0): boolean {
  return p.x >= b.x - around && p.x <= b.x + b.width + around && p.y >= b.y - around && p.y <= b.y + b.height + around;
}

function spawnStar(state: GameState, random: Random): Star {
  const margin = STAR_RADIUS + 24;
  // Not on top of the player or under a button: try a few places and keep the first good one.
  let x = 0;
  let y = 0;
  for (let i = 0; i < 8; i++) {
    x = margin + random() * (WORLD.width - margin * 2);
    y = margin + 56 + random() * (WORLD.height - margin * 2 - 56);
    if (Math.hypot(x - state.player.x, y - state.player.y) > 120 && !onButton(RESTART_BUTTON, { x, y }, STAR_RADIUS + 6) && !onButton(HOME_BUTTON, { x, y }, STAR_RADIUS + 6)) break;
  }
  return { id: state.nextStarId++, x, y, age: 0 };
}

export function createGame(phase: "loading" | "ready" = "ready"): GameState {
  return {
    phase,
    player: { x: WORLD.width / 2, y: WORLD.height / 2 },
    facing: { x: 1, y: 0 },
    side: 1,
    stars: [],
    sparks: [],
    villain: null,
    villainIn: VILLAIN_AWAY,
    poops: [],
    sick: 0,
    poopsEaten: 0,
    villainsEaten: 0,
    gulp: 0,
    dead: false,
    won: false,
    rpg: createRpg(),
    homeAsk: 0,
    score: 0,
    eaten: 0,
    change: 0,
    size: 1,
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
  state.size = 1;
  state.sparks = [];
  state.villain = null;
  state.villainIn = VILLAIN_AWAY;
  state.poops = [];
  state.sick = 0;
  state.poopsEaten = 0;
  state.villainsEaten = 0;
  state.gulp = 0;
  state.dead = false;
  state.won = false;
  state.rpg = createRpg();
  state.homeAsk = 0;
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

/** Whether something round at `p` touches the player: a grown body touches with its whole height and width. */
function touchesPlayer(state: GameState, p: Vec, radius: number): boolean {
  const half = (PLAYER_SIZE / 2) * state.size;
  const dy = Math.max(0, Math.abs(p.y - state.player.y) - (playerHalfHeight(state.change, state.size) - half));
  const dx = Math.max(0, Math.abs(p.x - state.player.x) - (playerHalfWidth(state.change, state.size) - half));
  return Math.hypot(dx, dy) <= radius + half;
}

/** A place in the middle of the field, clear of the bars at its edges and the restart button. */
const villainGoal = (random: Random): Vec => ({ x: 80 + random() * (WORLD.width - 160), y: 130 + random() * 300 });

/** The villain comes, wanders about throwing poop, and walks off. Poop that is touched is eaten, and so is the villain. */
function villainAndPoop(state: GameState, dt: number, random: Random): void {
  state.sick = Math.max(0, state.sick - dt);
  state.gulp = Math.max(0, state.gulp - dt);

  const v = state.villain;
  if (!v) {
    state.villainIn -= dt;
    if (state.villainIn <= 0) {
      const x = random() < 0.5 ? -VILLAIN_SIZE : WORLD.width + VILLAIN_SIZE;
      state.villain = { x, y: 130 + random() * 300, goal: villainGoal(random), stay: VILLAIN_STAY, nextThrow: THROW_EVERY };
    }
  } else {
    const wasStaying = v.stay > 0;
    v.stay -= dt;
    if (wasStaying && v.stay <= 0) v.goal = { x: v.x < WORLD.width / 2 ? -VILLAIN_SIZE : WORLD.width + VILLAIN_SIZE, y: v.y };
    const dx = v.goal.x - v.x;
    const dy = v.goal.y - v.y;
    const dist = Math.hypot(dx, dy);
    const step = VILLAIN_SPEED * dt;
    if (dist > step) {
      v.x += (dx / dist) * step;
      v.y += (dy / dist) * step;
    } else if (v.stay > 0) v.goal = villainGoal(random);
    else {
      state.villain = null;
      state.villainIn = VILLAIN_AWAY;
    }
    if (state.villain && !state.dead && touchesPlayer(state, v, VILLAIN_SIZE * 0.4)) {
      // Caught: it is eaten whole, worth a few stars, and its poison is gone. It comes back later.
      for (let i = 0; i < 14; i++) state.sparks.push({ x: v.x + (random() - 0.5) * 50, y: v.y + (random() - 0.5) * 50, life: 0.4 + random() * 0.3 });
      state.villain = null;
      state.villainIn = VILLAIN_AWAY;
      state.villainsEaten++;
      state.eaten += VILLAIN_WORTH;
      gainXp(state, VILLAIN_XP);
      state.sick = 0;
      state.gulp = GULP_SECONDS;
    } else if (v.stay > 0) {
      v.nextThrow -= dt;
      if (v.nextThrow <= 0) {
        v.nextThrow = THROW_EVERY;
        const angle = random() * Math.PI * 2;
        const far = 70 + random() * 110;
        const x = clamp(v.x + Math.cos(angle) * far, 40, WORLD.width - 40);
        const y = clamp(v.y + Math.sin(angle) * far, 110, RESTART_BUTTON.y - 30);
        state.poops.push({ x, y, from: { x: v.x, y: v.y }, age: 0 });
      }
    }
  }

  state.poops = state.poops.filter((p) => {
    p.age += dt;
    if (p.age >= POOP_LIFE) return false;
    if (state.dead || p.age < POOP_FLIGHT || !touchesPlayer(state, p, POOP_RADIUS * 0.8)) return true;
    // Stars beyond the biggest size do not shield it: every poop is seen to cost something.
    state.eaten = Math.max(0, Math.min(state.eaten, STARS_TO_CHANGE + GROWTH_STEPS - 1) - 1);
    state.sick = SICK_SECONDS;
    state.poopsEaten++;
    state.dead = state.poopsEaten >= DEADLY_POOPS;
    return false;
  });
}

/** Walks the player, lets it eat the stars it touches and changes its body. Returns the stars eaten. */
function walkAndEat(state: GameState, input: Input, dt: number, random: Random): number {
  const goal = Math.min(1, state.eaten / STARS_TO_CHANGE);
  state.change += clamp(goal - state.change, -CHANGE_SPEED * dt, CHANGE_SPEED * dt);
  const size = 1 + ((BIGGEST - 1) * growthSteps(state.eaten)) / GROWTH_STEPS;
  state.size += clamp(size - state.size, -GROW_SPEED * dt, GROW_SPEED * dt);
  const speed = PLAYER_SPEED * (state.sick > 0 ? SICK_SPEED : 1);
  const h = heading(state, input);
  if (h.x !== 0 || h.y !== 0) state.facing = h;
  // Straight up or down keeps the side; so does a pointer that is almost straight above or below.
  if (Math.abs(h.x) > 0.1) state.side = h.x > 0 ? 1 : -1;
  const halfWidth = playerHalfWidth(state.change, state.size);
  const halfHeight = playerHalfHeight(state.change, state.size);
  state.player.x = clamp(state.player.x + h.x * speed * dt, halfWidth, WORLD.width - halfWidth);
  state.player.y = clamp(state.player.y + h.y * speed * dt, halfHeight, WORLD.height - halfHeight);

  let eaten = 0;
  for (const star of state.stars) star.age += dt;
  state.stars = state.stars.filter((star) => {
    if (!touchesPlayer(state, star, STAR_RADIUS)) return true;
    eaten++;
    for (let i = 0; i < 6; i++) state.sparks.push({ x: star.x + (random() - 0.5) * 30, y: star.y + (random() - 0.5) * 30, life: 0.35 + random() * 0.2 });
    return false;
  });
  state.eaten += eaten;
  if (eaten > 0) {
    heal(state, STAR_HEAL * eaten);
    // Experience only while there is a quest to need it for.
    if (state.phase === "playing") gainXp(state, STAR_XP * eaten);
  }
  while (state.stars.length < STAR_COUNT) state.stars.push(spawnStar(state, random));
  return eaten;
}

/** Whether "go home" was pressed for the second time in this step. Presses just beside it count: it is small on a phone. */
function goesHome(state: GameState, input: Input, dt: number): boolean {
  state.homeAsk = Math.max(0, state.homeAsk - dt);
  if (!input.home && !(input.press && onButton(HOME_BUTTON, input.press, 14))) return false;
  if (state.homeAsk > 0) return true;
  state.homeAsk = HOME_ASK_SECONDS;
  return false;
}

/** Advances the game by `dt` seconds. Returns what happened, for sound, telemetry and scores. */
export function update(state: GameState, input: Input, dt: number, random: Random): { collected: number; ended: boolean } {
  state.phaseTime += dt;
  for (const s of state.sparks) s.life -= dt;
  state.sparks = state.sparks.filter((s) => s.life > 0);
  fadeRpg(state.rpg, dt);

  if (state.phase === "loading") {
    // Nothing skips it. A press at the very end does not start the round either: it was meant for the loading.
    if (state.phaseTime >= LOADING_SECONDS) {
      state.phase = "ready";
      state.phaseTime = 0;
    }
    return { collected: 0, ended: false };
  }
  if (state.phase === "off") {
    if (input.action && state.phaseTime > HOME_OFF_SECONDS) Object.assign(state, createGame());
    return { collected: 0, ended: false };
  }
  if (state.phase !== "ready" && goesHome(state, input, dt)) {
    // A round that was already over has been counted.
    const ended = state.phase === "playing";
    state.phase = "off";
    state.phaseTime = 0;
    state.homeAsk = 0;
    return { collected: 0, ended };
  }

  if (state.phase !== "playing") {
    // Walking keys start the first round too, so the whole game can be played without the mouse.
    const walk = input.dir.x !== 0 || input.dir.y !== 0;
    // A short pause after a round so a held key does not skip the result.
    const restart = state.phaseTime > 0.6 && (input.press === null || onButton(RESTART_BUTTON, input.press));
    if (state.phase === "ready" ? input.action || walk : input.action && restart) startRound(state, random);
    // After a victory it is peaceful: the hero walks about and eats stars.
    else if (state.phase === "over" && !state.dead) walkAndEat(state, input, dt, random);
    return { collected: 0, ended: false };
  }

  const collected = walkAndEat(state, input, dt, random);
  villainAndPoop(state, dt, random);
  state.won = adventure(state, WORLD, (p, radius) => touchesPlayer(state, p, radius), dt, random);

  if (state.won || state.dead) {
    state.phase = "over";
    state.phaseTime = 0;
    if (state.won) {
      state.villain = null;
      state.poops = [];
      state.sick = 0;
      state.gulp = 0;
    }
    return { collected, ended: true };
  }
  return { collected, ended: false };
}
