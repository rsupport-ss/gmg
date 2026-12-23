// The role-playing part of the rules: a hero with hit points and levels, monsters, gold, a merchant
// and a list of quests that ends with the demon king. Pure like game.ts, which calls it every step.
// The hero swings by itself at whatever comes near, so walking is the only control, by key or finger.

import type { GameState, Random, Vec } from "./game";

export type MonsterKind = "slime" | "bat" | "goblin" | "king";

export interface MonsterStats {
  name: string;
  hp: number;
  attack: number;
  speed: number;
  /** Across, in the world. */
  size: number;
  xp: number;
  gold: number;
}

export const MONSTERS: Record<MonsterKind, MonsterStats> = {
  slime: { name: "슬라임", hp: 12, attack: 4, speed: 75, size: 34, xp: 4, gold: 4 },
  bat: { name: "박쥐", hp: 22, attack: 9, speed: 135, size: 32, xp: 6, gold: 5 },
  goblin: { name: "고블린", hp: 46, attack: 14, speed: 115, size: 42, xp: 9, gold: 8 },
  king: { name: "마왕", hp: 600, attack: 17, speed: 95, size: 84, xp: 60, gold: 0 },
};

export interface Quest {
  place: string;
  kind: MonsterKind;
  /** How many to defeat. Exactly this many come, so a round's score has an upper end. */
  goal: number;
}

export const QUESTS: readonly Quest[] = [
  { place: "초원", kind: "slime", goal: 8 },
  { place: "어두운 숲", kind: "bat", goal: 12 },
  { place: "고블린 언덕", kind: "goblin", goal: 14 },
  { place: "마왕성", kind: "king", goal: 1 },
];

export interface Weapon {
  name: string;
  attack: number;
  price: number;
}

export const WEAPONS: readonly Weapon[] = [
  { name: "나무 검", attack: 0, price: 0 },
  { name: "쇠 검", attack: 4, price: 40 },
  { name: "용사의 검", attack: 10, price: 100 },
];

/** Where the merchant stands: walking into it buys the next weapon. Clear of the texts on the field. */
export const MERCHANT = { x: 190, y: 500 } as const;
const MERCHANT_RADIUS = 20;

const START_HP = 34;
const HP_PER_LEVEL = 8;
/** Hit points and experience a star gives. */
export const STAR_HEAL = 3;
export const STAR_XP = 1;
export const VILLAIN_XP = 8;
/** Extra strength of a complete dinosaur. */
export const DINO_ATTACK = 3;
/** How far beyond the hero's body the sword reaches. */
export const SWORD_REACH = 46;
const SWING_EVERY = 0.45;
/** Seconds a swing is drawn. */
export const SWING_SECONDS = 0.18;
/** Seconds nothing can hurt the hero after a hit. */
const SAFE_SECONDS = 0.9;
/** Monsters on the field at a time, and seconds between two of them. */
const CROWD = 4;
const SPAWN_EVERY = 0.9;
/** Seconds a quest's title is announced. */
export const ANNOUNCE_SECONDS = 2.4;
const KING_WALK = 2.6;
/** Seconds the king stands shaking before it charges: the time to step aside. */
export const KING_WARN = 0.7;
const KING_CHARGE = 0.65;
const KING_CHARGE_SPEED = 470;
/** Points for beating the king, and the most that being quick adds. */
export const CLEAR_POINTS = 200;
export const QUICK_POINTS = 300;

export interface Monster extends Vec {
  id: number;
  kind: MonsterKind;
  hp: number;
  /** Seconds since it came. */
  age: number;
  /** Seconds left of flashing from a hit. */
  hurt: number;
  /** The king only: what it is doing, and for how long still. */
  mood: "walk" | "warn" | "charge";
  moodLeft: number;
  /** The way it charges (unit vector). */
  aim: Vec;
}

/** A number that floats up from a hit, or what was gained. */
export interface Floater extends Vec {
  text: string;
  tone: "hit" | "pain" | "gain";
  life: number;
}

export interface Rpg {
  level: number;
  /** Experience towards the next level. */
  xp: number;
  hp: number;
  gold: number;
  /** Index into WEAPONS. */
  weapon: number;
  /** Index into QUESTS; QUESTS.length once all are done. */
  quest: number;
  /** Defeated, and come so far, in this quest. */
  defeated: number;
  arrived: number;
  spawnIn: number;
  monsters: Monster[];
  nextId: number;
  swingIn: number;
  /** Seconds left of drawing the swing, and the angle it goes to. */
  swing: number;
  swingAngle: number;
  safe: number;
  announce: number;
  /** Seconds left of showing a new level. */
  levelUp: number;
  floaters: Floater[];
  /** Seconds the adventure has taken. */
  time: number;
}

export const createRpg = (): Rpg => ({
  level: 1,
  xp: 0,
  hp: START_HP,
  gold: 0,
  weapon: 0,
  quest: 0,
  defeated: 0,
  arrived: 0,
  spawnIn: 1.2,
  monsters: [],
  nextId: 1,
  swingIn: 0,
  swing: 0,
  swingAngle: 0,
  safe: 0,
  announce: ANNOUNCE_SECONDS,
  levelUp: 0,
  floaters: [],
  time: 0,
});

export const maxHp = (level: number) => START_HP + HP_PER_LEVEL * (level - 1);
export const xpForNext = (level: number) => 8 + level * 8;
export const attackPower = (state: GameState) => 4 + state.rpg.level * 2 + WEAPONS[state.rpg.weapon]!.attack + (state.change >= 1 ? DINO_ATTACK : 0);

function float(state: GameState, at: Vec, text: string, tone: Floater["tone"]): void {
  state.rpg.floaters.push({ x: at.x, y: at.y, text, tone, life: 0.8 });
}

export function gainXp(state: GameState, amount: number): void {
  const r = state.rpg;
  r.xp += amount;
  while (r.xp >= xpForNext(r.level)) {
    r.xp -= xpForNext(r.level);
    r.level++;
    // A new level heals all of it.
    r.hp = maxHp(r.level);
    r.levelUp = 1.8;
  }
}

export function heal(state: GameState, amount: number): void {
  state.rpg.hp = Math.min(maxHp(state.rpg.level), state.rpg.hp + amount);
}

/** Comes in from a random side of the field. */
function spawn(state: GameState, kind: MonsterKind, world: { width: number; height: number }, random: Random): void {
  const r = state.rpg;
  const { size, hp } = MONSTERS[kind];
  const side = Math.floor(random() * 3);
  const along = 130 + random() * (world.height - 200);
  const at = kind === "king" ? { x: world.width / 2, y: -size } : side === 0 ? { x: -size, y: along } : side === 1 ? { x: world.width + size, y: along } : { x: 60 + random() * (world.width - 120), y: world.height + size };
  r.monsters.push({ ...at, id: r.nextId++, kind, hp, age: 0, hurt: 0, mood: "walk", moodLeft: KING_WALK, aim: { x: 0, y: 1 } });
  r.arrived++;
}

function walkMonster(state: GameState, m: Monster, world: { width: number; height: number }, dt: number): void {
  const { speed, size } = MONSTERS[m.kind];
  const dx = state.player.x - m.x;
  const dy = state.player.y - m.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (m.kind === "king") {
    m.moodLeft -= dt;
    if (m.moodLeft <= 0) {
      if (m.mood === "walk") {
        m.mood = "warn";
        m.moodLeft = KING_WARN;
        m.aim = { x: dx / dist, y: dy / dist };
      } else if (m.mood === "warn") {
        m.mood = "charge";
        m.moodLeft = KING_CHARGE;
      } else {
        m.mood = "walk";
        m.moodLeft = KING_WALK;
      }
    }
    if (m.mood === "warn") return;
    if (m.mood === "charge") {
      m.x = Math.min(world.width - size / 2, Math.max(size / 2, m.x + m.aim.x * KING_CHARGE_SPEED * dt));
      m.y = Math.min(world.height - size / 2, Math.max(size / 2, m.y + m.aim.y * KING_CHARGE_SPEED * dt));
      return;
    }
  }
  if (dist < 4) return;
  // Bats weave from side to side on their way.
  const weave = m.kind === "bat" ? Math.sin(m.age * 5 + m.id) * 0.8 : 0;
  m.x += (dx / dist - (dy / dist) * weave) * speed * dt;
  m.y += (dy / dist + (dx / dist) * weave) * speed * dt;
}

/** Keeps monsters from standing inside each other. */
function spread(monsters: Monster[]): void {
  for (let i = 0; i < monsters.length; i++)
    for (let j = i + 1; j < monsters.length; j++) {
      const a = monsters[i]!;
      const b = monsters[j]!;
      const room = (MONSTERS[a.kind].size + MONSTERS[b.kind].size) * 0.45;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      if (dist >= room) continue;
      const push = (room - dist) / 2 / dist;
      a.x -= dx * push;
      a.y -= dy * push;
      b.x += dx * push;
      b.y += dy * push;
    }
}

function defeat(state: GameState, m: Monster, random: Random): void {
  const r = state.rpg;
  const stats = MONSTERS[m.kind];
  r.defeated++;
  r.gold += stats.gold;
  state.score += stats.xp;
  float(state, { x: m.x, y: m.y - 18 }, stats.gold > 0 ? `+${stats.xp} 경험치 +${stats.gold}G` : `+${stats.xp} 경험치`, "gain");
  for (let i = 0; i < 10; i++) state.sparks.push({ x: m.x + (random() - 0.5) * stats.size, y: m.y + (random() - 0.5) * stats.size, life: 0.35 + random() * 0.3 });
  gainXp(state, stats.xp);
}

/**
 * One step of the adventure. `touches` says whether something round touches the hero's body.
 * Returns whether the last quest was finished in it; a hero out of hit points is `state.dead`.
 */
export function adventure(state: GameState, world: { width: number; height: number }, touches: (p: Vec, radius: number) => boolean, dt: number, random: Random): boolean {
  const r = state.rpg;
  const quest = QUESTS[r.quest];
  if (!quest || state.dead) return false;
  r.time += dt;
  r.safe = Math.max(0, r.safe - dt);

  r.spawnIn -= dt;
  if (r.spawnIn <= 0 && r.arrived < quest.goal && r.monsters.length < CROWD) {
    spawn(state, quest.kind, world, random);
    r.spawnIn = SPAWN_EVERY;
  }

  for (const m of r.monsters) {
    m.age += dt;
    m.hurt = Math.max(0, m.hurt - dt);
    walkMonster(state, m, world, dt);
  }
  spread(r.monsters);

  // The sword goes to the nearest one, and hits every one in reach.
  r.swingIn = Math.max(0, r.swingIn - dt);
  if (r.swingIn === 0) {
    const distance = (m: Monster) => Math.hypot(m.x - state.player.x, m.y - state.player.y);
    const near = r.monsters.filter((m) => touches(m, MONSTERS[m.kind].size / 2 + SWORD_REACH)).sort((a, b) => distance(a) - distance(b));
    if (near[0]) {
      r.swingIn = SWING_EVERY;
      r.swing = SWING_SECONDS;
      r.swingAngle = Math.atan2(near[0].y - state.player.y, near[0].x - state.player.x);
      const power = attackPower(state);
      for (const m of near) {
        const dist = distance(m) || 1;
        const push = m.kind === "king" ? 0 : 26;
        m.x += ((m.x - state.player.x) / dist) * push;
        m.y += ((m.y - state.player.y) / dist) * push;
        m.hp -= power;
        m.hurt = 0.15;
        float(state, { x: m.x, y: m.y - MONSTERS[m.kind].size / 2 }, `${power}`, "hit");
      }
      const fallen = r.monsters.filter((m) => m.hp <= 0);
      r.monsters = r.monsters.filter((m) => m.hp > 0);
      for (const m of fallen) defeat(state, m, random);
    }
  }

  if (r.safe === 0) {
    const biter = r.monsters.find((m) => touches(m, MONSTERS[m.kind].size * 0.4));
    if (biter) {
      const { attack } = MONSTERS[biter.kind];
      r.hp = Math.max(0, r.hp - attack);
      r.safe = SAFE_SECONDS;
      float(state, { x: state.player.x, y: state.player.y - 30 }, `-${attack}`, "pain");
      if (r.hp === 0) {
        state.dead = true;
        return false;
      }
    }
  }

  const next = WEAPONS[r.weapon + 1];
  if (next && r.gold >= next.price && touches(MERCHANT, MERCHANT_RADIUS)) {
    r.gold -= next.price;
    r.weapon++;
    float(state, { x: MERCHANT.x, y: MERCHANT.y - 44 }, `${next.name} 구입!`, "gain");
  }

  if (r.defeated < quest.goal) return false;
  r.quest++;
  r.defeated = 0;
  r.arrived = 0;
  r.spawnIn = ANNOUNCE_SECONDS;
  r.announce = ANNOUNCE_SECONDS;
  if (r.quest < QUESTS.length) return false;
  state.score += CLEAR_POINTS + Math.max(0, QUICK_POINTS - Math.floor(r.time));
  return true;
}

/** What only passes with time, also after the end. */
export function fadeRpg(r: Rpg, dt: number): void {
  r.swing = Math.max(0, r.swing - dt);
  r.levelUp = Math.max(0, r.levelUp - dt);
  r.announce = Math.max(0, r.announce - dt);
  for (const f of r.floaters) {
    f.life -= dt;
    f.y -= 34 * dt;
  }
  r.floaters = r.floaters.filter((f) => f.life > 0);
}
