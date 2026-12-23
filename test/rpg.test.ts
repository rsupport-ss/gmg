import { describe, expect, it } from "vitest";
import { createGame, startRound, update, WORLD, type GameState, type Input } from "../src/game/game";
import { attackPower, CLEAR_POINTS, maxHp, MERCHANT, MONSTERS, QUESTS, STAR_HEAL, WEAPONS, xpForNext, type Monster, type MonsterKind } from "../src/game/rpg";

const idle: Input = { dir: { x: 0, y: 0 }, target: null, action: false, press: null, home: false };
/** Always the same: nothing here depends on where things come from. */
const random = () => 0.4;

/** A round without stars near, villain or monsters that come by themselves. */
function quiet(): GameState {
  const g = createGame();
  startRound(g, random);
  g.rpg.spawnIn = Infinity;
  g.villainIn = Infinity;
  g.stars = g.stars.map((s) => ({ ...s, x: 900, y: 80 }));
  return g;
}

function put(g: GameState, kind: MonsterKind, dx: number, hp = MONSTERS[kind].hp): Monster {
  const m: Monster = { id: 500 + g.rpg.monsters.length, kind, x: g.player.x + dx, y: g.player.y, hp, age: 0, hurt: 0, mood: "walk", moodLeft: 2, aim: { x: 0, y: 1 } };
  g.rpg.monsters.push(m);
  return m;
}

describe("the RPG", () => {
  it("sends the monsters of the first quest, which come for the hero", () => {
    const g = createGame();
    startRound(g, random);
    for (let i = 0; i < 100; i++) update(g, idle, 0.02, random);
    expect(g.rpg.monsters.length).toBeGreaterThan(0);
    const m = g.rpg.monsters[0]!;
    expect(m.kind).toBe(QUESTS[0]!.kind);
    const far = Math.hypot(m.x - g.player.x, m.y - g.player.y);
    for (let i = 0; i < 20; i++) update(g, idle, 0.02, random);
    expect(Math.hypot(m.x - g.player.x, m.y - g.player.y)).toBeLessThan(far);
  });

  it("swings by itself at what is near, and only at that", () => {
    const g = quiet();
    const near = put(g, "goblin", 60);
    const away = put(g, "goblin", 300);
    update(g, idle, 0.016, random);
    expect(near.hp).toBe(MONSTERS.goblin.hp - attackPower(g));
    expect(away.hp).toBe(MONSTERS.goblin.hp);
    // Not again at once.
    update(g, idle, 0.016, random);
    expect(near.hp).toBe(MONSTERS.goblin.hp - attackPower(g));
  });

  it("gives experience, gold and points for a defeated monster", () => {
    const g = quiet();
    put(g, "slime", 50, 1);
    update(g, idle, 0.016, random);
    expect(g.rpg.monsters).toHaveLength(0);
    expect(g.rpg.defeated).toBe(1);
    expect(g.rpg.xp).toBe(MONSTERS.slime.xp);
    expect(g.rpg.gold).toBe(MONSTERS.slime.gold);
    expect(g.score).toBe(MONSTERS.slime.xp);
  });

  it("makes the hero stronger and whole again with a new level", () => {
    const g = quiet();
    const before = attackPower(g);
    g.rpg.hp = 3;
    g.rpg.xp = xpForNext(1) - 1;
    put(g, "slime", 50, 1);
    update(g, idle, 0.016, random);
    expect(g.rpg.level).toBe(2);
    expect(g.rpg.xp).toBe(MONSTERS.slime.xp - 1);
    expect(g.rpg.hp).toBe(maxHp(2));
    expect(attackPower(g)).toBeGreaterThan(before);
  });

  it("hurts the hero on touch, with a pause between hits, and stars heal up to the most", () => {
    const g = quiet();
    g.rpg.swingIn = 100;
    put(g, "goblin", 0);
    update(g, idle, 0.016, random);
    const hp = maxHp(1) - MONSTERS.goblin.attack;
    expect(g.rpg.hp).toBe(hp);
    update(g, idle, 0.016, random);
    expect(g.rpg.hp).toBe(hp);
    g.rpg.monsters = [];
    const star = () => (g.stars[0] = { id: 900, x: g.player.x, y: g.player.y, age: 1 });
    star();
    update(g, idle, 0.016, random);
    expect(g.rpg.hp).toBe(hp + STAR_HEAL);
    g.rpg.hp = maxHp(1) - 1;
    star();
    update(g, idle, 0.016, random);
    expect(g.rpg.hp).toBe(maxHp(1));
  });

  it("ends the round, once, when the hero has no hit points left; a new one starts from level 1", () => {
    const g = quiet();
    g.rpg.level = 3;
    g.rpg.hp = 1;
    g.rpg.swingIn = 100;
    put(g, "slime", 0);
    expect(update(g, idle, 0.016, random).ended).toBe(true);
    expect(g.phase).toBe("over");
    expect(g.dead).toBe(true);
    expect(g.won).toBe(false);
    expect(update(g, idle, 0.016, random).ended).toBe(false);
    update(g, { ...idle, action: true }, 0.016, random);
    expect(g.phase).toBe("over");
    for (let i = 0; i < 50; i++) update(g, idle, 0.016, random);
    update(g, { ...idle, action: true }, 0.016, random);
    expect(g.phase).toBe("playing");
    expect(g.rpg.level).toBe(1);
    expect(g.rpg.hp).toBe(maxHp(1));
  });

  it("sells the next weapon at the merchant, for enough gold only", () => {
    const g = quiet();
    g.player = { ...MERCHANT };
    g.rpg.gold = WEAPONS[1]!.price - 1;
    update(g, idle, 0.016, random);
    expect(g.rpg.weapon).toBe(0);
    g.rpg.gold += 3;
    update(g, idle, 0.016, random);
    expect(g.rpg.weapon).toBe(1);
    expect(g.rpg.gold).toBe(2);
    g.rpg.gold = 9999;
    for (let i = 0; i < 5; i++) update(g, idle, 0.016, random);
    expect(g.rpg.weapon).toBe(WEAPONS.length - 1);
    expect(g.rpg.gold).toBe(9999 - WEAPONS[2]!.price);
  });

  it("has gold for every weapon before the king", () => {
    const gold = QUESTS.reduce((sum, q) => sum + q.goal * MONSTERS[q.kind].gold, 0);
    expect(gold).toBeGreaterThanOrEqual(WEAPONS.reduce((sum, w) => sum + w.price, 0));
  });

  it("goes from quest to quest with exactly as many monsters as asked, and is won with the king", () => {
    const g = createGame();
    startRound(g, random);
    const came: Record<string, Set<number>> = {};
    let ended = 0;
    for (let i = 0; i < 20000 && g.phase === "playing"; i++) {
      // A hero nothing can harm, to see the whole way.
      g.rpg.hp = maxHp(g.rpg.level);
      g.villainIn = Infinity;
      if (update(g, idle, 0.02, random).ended) ended++;
      for (const m of g.rpg.monsters) (came[m.kind] ??= new Set()).add(m.id);
    }
    expect(ended).toBe(1);
    expect(g.won).toBe(true);
    expect(g.dead).toBe(false);
    for (const q of QUESTS) expect(came[q.kind]!.size).toBe(q.goal);
    expect(g.score).toBeGreaterThanOrEqual(CLEAR_POINTS + QUESTS.reduce((sum, q) => sum + q.goal * MONSTERS[q.kind].xp, 0));
    // Peace: nothing comes any more, and the score stays.
    const { score } = g;
    for (let i = 0; i < 1000; i++) update(g, { ...idle, dir: { x: 1, y: 0 } }, 0.02, random);
    expect(g.rpg.monsters).toHaveLength(0);
    expect(g.villain).toBeNull();
    expect(g.score).toBe(score);
  });

  it("lets the king stand and warn before it charges, inside the field", () => {
    const g = quiet();
    g.rpg.quest = QUESTS.length - 1;
    g.player = { x: 100, y: 300 };
    const king = put(g, "king", 500);
    king.moodLeft = 0.01;
    update(g, idle, 0.02, random);
    expect(king.mood).toBe("warn");
    const x = king.x;
    for (let i = 0; i < 20; i++) update(g, idle, 0.02, random);
    expect(king.x).toBe(x);
    for (let i = 0; i < 30; i++) update(g, idle, 0.02, random);
    expect(king.mood).toBe("charge");
    expect(king.x).toBeLessThan(x - 30);
    expect(king.x).toBeGreaterThan(0);
    expect(king.x).toBeLessThan(WORLD.width);
  });
});
