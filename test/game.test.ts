import { describe, expect, it } from "vitest";
import { BIGGEST, createGame, DEADLY_POOPS, GROWN_HEIGHT, GROWN_WIDTH, GROWTH_STEPS, HOME_ASK_SECONDS, HOME_BUTTON, HOME_OFF_SECONDS, LOADING_SECONDS, PLAYER_SIZE, POOP_FLIGHT, POOP_LIFE, RESTART_BUTTON, SICK_SECONDS, STAR_COUNT, STARS_TO_CHANGE, startRound, update, VILLAIN_AWAY, VILLAIN_STAY, VILLAIN_WORTH, WORLD, type GameState, type Input } from "../src/game/game";

const idle: Input = { dir: { x: 0, y: 0 }, target: null, action: false, press: null, home: false };
/** A repeatable random source. */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** A round in which no monster comes, for the rules that are not about them. */
function startQuietRound(g: GameState, r: () => number) {
  startRound(g, r);
  g.rpg.spawnIn = Infinity;
}

/** As after beating the king: the round is over and the hero may walk about. */
function win(g: GameState) {
  g.phase = "over";
  g.phaseTime = 0;
  g.won = true;
}

describe("loading", () => {
  it("takes 100 seconds, whatever is pressed, and then waits at the title", () => {
    const g = createGame("loading");
    const r = seeded();
    expect(LOADING_SECONDS).toBe(100);
    for (let t = 0; t < 99; t++) update(g, { ...idle, dir: { x: 1, y: 0 }, action: true, home: true }, 1, r);
    expect(g.phase).toBe("loading");
    update(g, { ...idle, action: true }, 1, r);
    expect(g.phase).toBe("ready");
    update(g, { ...idle, action: true }, 0.016, r);
    expect(g.phase).toBe("playing");
  });

  it("does not come back when the game is switched on again", () => {
    const g = createGame("loading");
    const r = seeded();
    update(g, idle, LOADING_SECONDS, r);
    startQuietRound(g, r);
    update(g, { ...idle, home: true }, 0.016, r);
    update(g, { ...idle, home: true }, 0.016, r);
    expect(g.phase).toBe("off");
    update(g, idle, HOME_OFF_SECONDS + 0.1, r);
    update(g, { ...idle, action: true }, 0.016, r);
    expect(g.phase).toBe("ready");
  });
});

describe("going home", () => {
  const press = { x: HOME_BUTTON.x + 10, y: HOME_BUTTON.y + 10 };
  const tap = { ...idle, action: true, press };

  it("switches the game off at the second press and counts the round once", () => {
    for (const go of [tap, { ...idle, home: true }]) {
      const g = createGame();
      const r = seeded();
      startQuietRound(g, r);
      g.score = 12;
      expect(update(g, go, 0.016, r).ended).toBe(false);
      expect(g.phase).toBe("playing");
      expect(update(g, go, 0.016, r).ended).toBe(true);
      expect(g.phase).toBe("off");
      expect(g.score).toBe(12);
      expect(update(g, idle, 0.016, r).ended).toBe(false);
    }
  });

  it("forgets a single press", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    update(g, tap, 0.016, r);
    for (let t = 0; t < HOME_ASK_SECONDS + 0.1; t += 0.05) update(g, idle, 0.05, r);
    update(g, tap, 0.016, r);
    expect(g.phase).toBe("playing");
  });

  it("works after the end too, without counting the round again", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    win(g);
    g.phaseTime = 5;
    update(g, tap, 0.016, r);
    expect(g.phase).toBe("over");
    expect(update(g, tap, 0.016, r).ended).toBe(false);
    expect(g.phase).toBe("off");
  });

  it("stays off until it is switched on, and then waits at the title", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    g.score = 12;
    update(g, tap, 0.016, r);
    update(g, tap, 0.016, r);
    update(g, tap, 0.016, r);
    expect(g.phase).toBe("off");
    for (let t = 0; t < HOME_OFF_SECONDS; t += 0.05) update(g, { ...idle, dir: { x: 1, y: 0 } }, 0.05, r);
    expect(g.phase).toBe("off");
    update(g, { ...idle, action: true }, 0.016, r);
    expect(g).toEqual(createGame());
  });
});

describe("the game", () => {
  it("waits for the player, then starts a round with stars", () => {
    const g = createGame();
    const r = seeded();
    update(g, idle, 0.016, r);
    expect(g.phase).toBe("ready");
    update(g, { ...idle, action: true }, 0.016, r);
    expect(g.phase).toBe("playing");
    expect(g.stars).toHaveLength(STAR_COUNT);
  });

  it("starts with a walking key, which does not restart after the end", () => {
    const g = createGame();
    const r = seeded();
    const right = { ...idle, dir: { x: 1, y: 0 } };
    update(g, right, 0.016, r);
    expect(g.phase).toBe("playing");
    const x = g.player.x;
    for (let i = 0; i < 20; i++) update(g, right, 0.016, r);
    expect(g.player.x).toBeGreaterThan(x);
    g.phase = "over";
    for (let i = 0; i < 60; i++) update(g, right, 0.016, r);
    expect(g.phase).toBe("over");
  });

  it("moves with keys and stays inside the world", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    g.stars = [];
    for (let i = 0; i < 400; i++) update(g, { ...idle, dir: { x: -1, y: -1 } }, 0.016, r);
    expect(g.player.x).toBeCloseTo(PLAYER_SIZE / 2);
    expect(g.player.y).toBeCloseTo(PLAYER_SIZE / 2);
    expect(g.facing.x).toBeLessThan(0);
  });

  it("walks to a held pointer and stops there", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    const target = { x: 200, y: 150 };
    for (let i = 0; i < 300; i++) update(g, { ...idle, target }, 0.016, r);
    expect(Math.hypot(g.player.x - target.x, g.player.y - target.y)).toBeLessThan(8);
  });

  it("counts a star the player touches and puts a new one out", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    g.stars[0]!.x = g.player.x + 4;
    g.stars[0]!.y = g.player.y;
    const taken = g.stars[0]!.id;
    const result = update(g, idle, 0.016, r);
    expect(result.collected).toBeGreaterThanOrEqual(1);
    // Stars are for the body and health: points come from quests.
    expect(g.score).toBe(0);
    expect(g.stars).toHaveLength(STAR_COUNT);
    expect(g.stars.some((s) => s.id === taken)).toBe(false);
    for (const s of g.stars) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(WORLD.width);
      expect(s.y).toBeGreaterThan(0);
      expect(s.y).toBeLessThan(WORLD.height);
    }
  });

  it("lets the player eat stars after a victory: the body changes little by little, the score does not", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    win(g);
    expect(g.phase).toBe("over");
    expect(g.change).toBe(0);
    let before = 0;
    for (let n = 1; n <= STARS_TO_CHANGE; n++) {
      g.stars = [{ id: 1000 + n, x: g.player.x, y: g.player.y, age: 1 }];
      update(g, idle, 0.016, r);
      expect(g.eaten).toBe(n);
      for (let i = 0; i < 20; i++) update(g, idle, 0.016, r);
      expect(g.change).toBeGreaterThan(before);
      expect(g.change).toBeCloseTo(n / STARS_TO_CHANGE);
      before = g.change;
    }
    expect(g.change).toBe(1);
    expect(g.score).toBe(0);
    // The grown body stays inside the world.
    for (let i = 0; i < 200; i++) update(g, { ...idle, dir: { x: 0, y: 1 } }, 0.016, r);
    expect(g.player.y).toBeCloseTo(WORLD.height - (GROWN_HEIGHT / 2) * g.size);
    // A new round starts over as a square.
    update(g, { ...idle, action: true }, 0.016, r);
    expect(g.change).toBe(0);
    expect(g.eaten).toBe(0);
  });

  it("looks to the side it last walked to, also while going straight up or down", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    expect(g.side).toBe(1);
    update(g, { ...idle, dir: { x: -1, y: 0 } }, 0.016, r);
    expect(g.side).toBe(-1);
    update(g, { ...idle, dir: { x: 0, y: -1 } }, 0.016, r);
    update(g, idle, 0.016, r);
    expect(g.side).toBe(-1);
    update(g, { ...idle, dir: { x: 1, y: 1 } }, 0.016, r);
    expect(g.side).toBe(1);
  });

  it("reaches as wide as the dinosaur's body once changed", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    const beside = () => [{ id: 900, x: g.player.x + GROWN_WIDTH / 2 + 5, y: g.player.y, age: 1 }];
    g.stars = beside();
    expect(update(g, idle, 0.016, r).collected).toBe(0);
    g.eaten = STARS_TO_CHANGE;
    g.change = 1;
    g.stars = beside();
    expect(update(g, idle, 0.016, r).collected).toBe(1);
  });

  it("gets bigger with every star from the tenth on, up to a limit", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    update(g, idle, 0.016, r);
    // Nothing else to touch: one star at a time, and no villain.
    const eat = () => {
      g.villainIn = 100;
      g.stars = g.stars.map((s, i) => (i === 0 ? { ...s, x: g.player.x, y: g.player.y } : { ...s, x: 40, y: 560 }));
      update(g, idle, 0.016, r);
      g.stars = g.stars.map((s) => ({ ...s, x: 40, y: 560 }));
      for (let i = 0; i < 40; i++) update(g, idle, 0.016, r);
    };
    for (let n = 1; n < STARS_TO_CHANGE; n++) eat();
    expect(g.eaten).toBe(STARS_TO_CHANGE - 1);
    expect(g.size).toBe(1);
    for (let n = 1; n <= GROWTH_STEPS; n++) {
      const before = g.size;
      eat();
      expect(g.size).toBeGreaterThan(before);
    }
    expect(g.size).toBeCloseTo(BIGGEST);
    eat();
    eat();
    expect(g.size).toBeCloseTo(BIGGEST);
    // The big body stays inside the world and reaches further.
    g.player = { x: 480, y: 300 };
    g.stars = [{ id: 5000, x: 480 + PLAYER_SIZE, y: 300, age: 1 }];
    const eaten = g.eaten;
    update(g, idle, 0.016, r);
    expect(g.eaten).toBeGreaterThan(eaten);
    for (let i = 0; i < 200; i++) update(g, { ...idle, dir: { x: 1, y: 1 } }, 0.016, r);
    expect(g.player.x).toBeCloseTo(WORLD.width - (GROWN_WIDTH / 2) * g.size);
    expect(g.player.y).toBeCloseTo(WORLD.height - (GROWN_HEIGHT / 2) * g.size);
    // A poop takes a step back, however many stars were eaten beyond the limit.
    g.player = { x: 480, y: 300 };
    g.stars = g.stars.map((s) => ({ ...s, x: 40, y: 560 }));
    g.poops = [{ x: 480, y: 300, from: { x: 0, y: 0 }, age: POOP_FLIGHT }];
    for (let i = 0; i < 40; i++) update(g, idle, 0.016, r);
    expect(g.size).toBeLessThan(BIGGEST - 0.05);
    expect(g.score).toBe(0);
    startQuietRound(g, r);
    expect(g.size).toBe(1);
  });

  it("after the end, a press walks unless it is on the restart button", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    win(g);
    for (let i = 0; i < 50; i++) update(g, idle, 0.016, r);
    const away = { x: 200, y: 300 };
    const x = g.player.x;
    update(g, { ...idle, target: away, action: true, press: away }, 0.016, r);
    expect(g.phase).toBe("over");
    expect(g.player.x).toBeLessThan(x);
    // A tap so short that the finger is already up still counts where it was.
    update(g, { ...idle, action: true, press: away }, 0.016, r);
    expect(g.phase).toBe("over");
    const button = { x: RESTART_BUTTON.x + 10, y: RESTART_BUTTON.y + 10 };
    update(g, { ...idle, target: button, action: true, press: button }, 0.016, r);
    expect(g.phase).toBe("playing");
  });

  it("sends a villain who scatters poop inside the field, walks off and comes back", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    // In a corner, out of its way, so it is not eaten.
    g.player = { x: 20, y: 580 };
    const visits: boolean[] = [];
    let thrown = 0;
    for (let i = 0; i < (VILLAIN_AWAY * 2 + VILLAIN_STAY + 8) * 50; i++) {
      const before = g.poops.length;
      update(g, idle, 0.02, r);
      if (g.poops.length > before) thrown++;
      if (i * 0.02 < VILLAIN_AWAY - 0.1) expect(g.villain).toBeNull();
      const here = g.villain !== null;
      if (here !== (visits.at(-1) ?? false)) visits.push(here);
      for (const p of g.poops) {
        expect(p.x).toBeGreaterThanOrEqual(40);
        expect(p.x).toBeLessThanOrEqual(WORLD.width - 40);
        expect(p.y).toBeGreaterThanOrEqual(110);
        expect(p.y).toBeLessThan(RESTART_BUTTON.y);
        expect(p.age).toBeLessThan(POOP_LIFE);
      }
    }
    expect(visits).toEqual([true, false, true]);
    expect(thrown).toBeGreaterThan(4);
  });

  it("punishes eating a landed poop: one step of the change back, and slow for a while", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    update(g, idle, 0.016, r);
    g.eaten = STARS_TO_CHANGE;
    g.change = 1;
    g.poops = [{ x: g.player.x, y: g.player.y, from: { x: 0, y: 0 }, age: 0 }];
    update(g, idle, 0.016, r);
    // Still in the air.
    expect(g.sick).toBe(0);
    g.stars = g.stars.map((s) => ({ ...s, x: 40, y: 560 }));
    g.poops[0]!.age = POOP_FLIGHT;
    update(g, idle, 0.016, r);
    expect(g.poops).toHaveLength(0);
    expect(g.eaten).toBe(STARS_TO_CHANGE - 1);
    expect(g.sick).toBe(SICK_SECONDS);
    expect(g.score).toBe(0);
    const right = { ...idle, dir: { x: 1, y: 0 } };
    let x = g.player.x;
    update(g, right, 0.016, r);
    const slow = g.player.x - x;
    // The body goes back smoothly, not at once.
    expect(g.change).toBeLessThan(1);
    expect(g.change).toBeGreaterThan(0.95);
    g.sick = 0;
    x = g.player.x;
    update(g, right, 0.016, r);
    expect(g.player.x - x).toBeGreaterThan(slow * 2);
    // Nothing left to take away: it never goes below zero.
    g.eaten = 0;
    g.poops = [{ x: g.player.x, y: g.player.y, from: { x: 0, y: 0 }, age: POOP_FLIGHT }];
    update(g, idle, 0.016, r);
    expect(g.eaten).toBe(0);
    // A new round forgets it all.
    startQuietRound(g, r);
    expect(g.sick).toBe(0);
    expect(g.poops).toHaveLength(0);
    expect(g.villain).toBeNull();
  });

  it("lets the player catch and eat the villain: a few stars of change, no more sickness, and it comes back later", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    update(g, idle, 0.016, r);
    g.stars = g.stars.map((s) => ({ ...s, x: 40, y: 560 }));
    g.sick = SICK_SECONDS;
    g.poopsEaten = 1;
    g.villain = { x: g.player.x + 200, y: g.player.y, goal: { x: g.player.x + 200, y: g.player.y }, stay: VILLAIN_STAY, nextThrow: 100 };
    // Not yet touching.
    update(g, idle, 0.016, r);
    expect(g.villain).not.toBeNull();
    for (let i = 0; i < 100 && g.villain; i++) update(g, { ...idle, dir: { x: 1, y: 0 } }, 0.016, r);
    expect(g.villain).toBeNull();
    expect(g.villainsEaten).toBe(1);
    expect(g.eaten).toBe(VILLAIN_WORTH);
    expect(g.sick).toBe(0);
    expect(g.gulp).toBeGreaterThan(0);
    // Poison already eaten stays, and the score does not change.
    expect(g.poopsEaten).toBe(1);
    expect(g.score).toBe(0);
    expect(g.villainIn).toBe(VILLAIN_AWAY);
    for (let i = 0; i < (VILLAIN_AWAY + 0.2) * 50; i++) update(g, idle, 0.02, r);
    expect(g.villain).not.toBeNull();
    // A dead player eats nothing; a new round forgets it all.
    g.dead = true;
    g.villain = { x: g.player.x, y: g.player.y, goal: { x: g.player.x, y: g.player.y }, stay: VILLAIN_STAY, nextThrow: 100 };
    update(g, idle, 0.016, r);
    expect(g.villainsEaten).toBe(1);
    startQuietRound(g, r);
    expect(g.villainsEaten).toBe(0);
    expect(g.gulp).toBe(0);
  });

  it("kills the player with the third poop of a round, until a new one starts", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    update(g, idle, 0.016, r);
    const eatPoop = () => {
      g.villainIn = 100;
      g.poops = [{ x: g.player.x, y: g.player.y, from: { x: 0, y: 0 }, age: POOP_FLIGHT }];
      update(g, idle, 0.016, r);
    };
    for (let n = 1; n < DEADLY_POOPS; n++) {
      eatPoop();
      // Waiting and eating stars do not undo it.
      g.stars[0] = { id: 7000 + n, x: g.player.x, y: g.player.y, age: 1 };
      for (let i = 0; i < 200; i++) update(g, idle, 0.016, r);
      expect(g.poopsEaten).toBe(n);
      expect(g.dead).toBe(false);
    }
    eatPoop();
    expect(g.dead).toBe(true);
    expect(g.phase).toBe("over");
    // It lies still, and a press right away does not skip the end.
    const { x } = g.player;
    update(g, { ...idle, dir: { x: 1, y: 0 }, action: true }, 0.016, r);
    expect(g.dead).toBe(true);
    for (let i = 0; i < 60; i++) update(g, { ...idle, dir: { x: 1, y: 0 } }, 0.016, r);
    expect(g.player.x).toBe(x);
    update(g, { ...idle, action: true }, 0.016, r);
    expect(g.phase).toBe("playing");
    expect(g.dead).toBe(false);
    expect(g.poopsEaten).toBe(0);
  });

  it("ends a running round when the player dies", () => {
    const g = createGame();
    const r = seeded();
    startQuietRound(g, r);
    g.poopsEaten = DEADLY_POOPS - 1;
    g.poops = [0, 1].map(() => ({ x: g.player.x, y: g.player.y, from: { x: 0, y: 0 }, age: POOP_FLIGHT }));
    expect(update(g, idle, 0.016, r).ended).toBe(true);
    expect(g.phase).toBe("over");
    expect(g.poopsEaten).toBe(DEADLY_POOPS);
    expect(update(g, idle, 0.016, r).ended).toBe(false);
  });
});
