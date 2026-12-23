import { describe, expect, it } from "vitest";
import { createGame, GROWN_HEIGHT, PLAYER_SIZE, RESTART_BUTTON, ROUND_SECONDS, STAR_COUNT, STARS_TO_CHANGE, startRound, update, WORLD, type GameState, type Input } from "../src/game/game";

const idle: Input = { dir: { x: 0, y: 0 }, target: null, action: false, press: null };
/** A repeatable random source. */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** A round with time on the clock, for the rules that need one to be running. */
function startTimedRound(g: GameState, r: () => number, seconds = 60) {
  startRound(g, r);
  g.timeLeft = seconds;
}

describe("the game", () => {
  it("waits for the player, then starts a round with stars", () => {
    const g = createGame();
    const r = seeded();
    update(g, idle, 0.016, r);
    expect(g.phase).toBe("ready");
    update(g, { ...idle, action: true }, 0.016, r);
    expect(g.phase).toBe("playing");
    expect(g.stars).toHaveLength(STAR_COUNT);
    expect(g.timeLeft).toBe(ROUND_SECONDS);
  });

  it("starts with a walking key, which does not restart after the end", () => {
    const g = createGame();
    const r = seeded();
    const right = { ...idle, dir: { x: 1, y: 0 } };
    update(g, right, 0.016, r);
    expect(g.phase).toBe("playing");
    const x = g.player.x;
    for (let i = 0; i < 60; i++) update(g, right, 0.016, r);
    expect(g.phase).toBe("over");
    expect(g.player.x).toBeGreaterThan(x);
  });

  it("moves with keys and stays inside the world", () => {
    const g = createGame();
    const r = seeded();
    startTimedRound(g, r);
    g.stars = [];
    for (let i = 0; i < 400; i++) update(g, { ...idle, dir: { x: -1, y: -1 } }, 0.016, r);
    expect(g.player.x).toBeCloseTo(PLAYER_SIZE / 2);
    expect(g.player.y).toBeCloseTo(PLAYER_SIZE / 2);
    expect(g.facing.x).toBeLessThan(0);
  });

  it("walks to a held pointer and stops there", () => {
    const g = createGame();
    const r = seeded();
    startTimedRound(g, r);
    const target = { x: 200, y: 150 };
    for (let i = 0; i < 300; i++) update(g, { ...idle, target }, 0.016, r);
    expect(Math.hypot(g.player.x - target.x, g.player.y - target.y)).toBeLessThan(8);
  });

  it("counts a star the player touches and puts a new one out", () => {
    const g = createGame();
    const r = seeded();
    startTimedRound(g, r);
    g.stars[0]!.x = g.player.x + 4;
    g.stars[0]!.y = g.player.y;
    const taken = g.stars[0]!.id;
    const result = update(g, idle, 0.016, r);
    expect(result.collected).toBeGreaterThanOrEqual(1);
    expect(g.score).toBe(result.collected);
    expect(g.stars).toHaveLength(STAR_COUNT);
    expect(g.stars.some((s) => s.id === taken)).toBe(false);
    for (const s of g.stars) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(WORLD.width);
      expect(s.y).toBeGreaterThan(0);
      expect(s.y).toBeLessThan(WORLD.height);
    }
  });

  it("is over on the first step after it starts, with no score", () => {
    const g = createGame();
    const r = seeded();
    update(g, { ...idle, action: true }, 0.016, r);
    expect(update(g, idle, 0.016, r).ended).toBe(true);
    expect(g.phase).toBe("over");
    expect(g.score).toBe(0);
  });

  it("lets the player eat stars after the end: the body changes little by little, the score does not", () => {
    const g = createGame();
    const r = seeded();
    startRound(g, r);
    update(g, idle, 0.016, r);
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
    expect(g.player.y).toBeCloseTo(WORLD.height - GROWN_HEIGHT / 2);
    // A new round starts over as a square.
    update(g, { ...idle, action: true }, 0.016, r);
    expect(g.change).toBe(0);
    expect(g.eaten).toBe(0);
  });

  it("after the end, a press walks unless it is on the restart button", () => {
    const g = createGame();
    const r = seeded();
    startRound(g, r);
    update(g, idle, 0.016, r);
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

  it("ends when time runs out, once, and restarts only after a short pause", () => {
    const g = createGame();
    const r = seeded();
    startTimedRound(g, r, 30);
    let ended = 0;
    for (let i = 0; i < 30 * 25 + 5; i++) if (update(g, idle, 0.04, r).ended) ended++;
    expect(ended).toBe(1);
    expect(g.phase).toBe("over");
    update(g, { ...idle, action: true }, 0.016, r);
    expect(g.phase).toBe("over");
    for (let i = 0; i < 50; i++) update(g, idle, 0.016, r);
    update(g, { ...idle, action: true }, 0.016, r);
    expect(g.phase).toBe("playing");
    expect(g.score).toBe(0);
  });
});
