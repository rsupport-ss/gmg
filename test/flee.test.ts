import { describe, expect, it } from "vitest";
import { HOPS, REST, SCARE, createRunner, gap, hop, overlap, scatter } from "../src/make/flee";

const screens = [
  { w: 1280, h: 720 },
  { w: 390, h: 844 },
  { w: 640, h: 320 },
];
const size = { w: 140, h: 42 };
const center = (b: { x: number; y: number }) => ({ x: b.x + size.w / 2, y: b.y + size.h / 2 });

describe("the button that runs from the mouse", () => {
  it.each(screens)("hops clear of the mouse and stays on a $w x $h screen, corners too", (screen) => {
    for (const x of [12, screen.w / 2, screen.w - size.w - 12])
      for (const y of [12, screen.h / 2, screen.h - size.h - 12])
        for (const r of [0, 0.3, 0.7, 0.999]) {
          const box = { x, y, ...size };
          const to = hop(center(box), box, screen, () => r);
          expect(gap(center(box), { ...size, ...to })).toBeGreaterThan(SCARE);
          expect(to.x).toBeGreaterThanOrEqual(12);
          expect(to.y).toBeGreaterThanOrEqual(12);
          expect(to.x + size.w).toBeLessThanOrEqual(screen.w - 12);
          expect(to.y + size.h).toBeLessThanOrEqual(screen.h - 12);
        }
  });

  it.each(screens)("starts at random spots with its ten clones, apart and all on a $w x $h screen", (screen) => {
    // A fixed sequence, so a failure can be repeated.
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sizes = Array.from({ length: 11 }, () => size);
    let before = "";
    for (let round = 0; round < 50; round++) {
      const boxes = scatter(sizes, screen, random).map((p) => ({ ...p, ...size }));
      expect(boxes).toHaveLength(11);
      boxes.forEach((b, i) => {
        expect(b.x).toBeGreaterThanOrEqual(12);
        expect(b.y).toBeGreaterThanOrEqual(12);
        expect(b.x + b.w).toBeLessThanOrEqual(screen.w - 12);
        expect(b.y + b.h).toBeLessThanOrEqual(screen.h - 12);
        for (const other of boxes.slice(i + 1)) expect(overlap(b, other)).toBe(false);
      });
      expect(JSON.stringify(boxes)).not.toBe(before);
      before = JSON.stringify(boxes);
    }
  });

  it("hops to a spot no other button is on when there is one", () => {
    const box = { x: 570, y: 340, ...size };
    const other = { x: 700, y: 0, w: 580, h: 720 };
    for (const r of [0, 0.3, 0.7, 0.999]) expect(overlap({ ...size, ...hop(center(box), box, screens[0]!, () => r, [other]) }, other)).toBe(false);
  });

  it("does not mind a mouse far away", () => {
    expect(createRunner().scare({ x: 100, y: 100 }, { x: 900, y: 600, ...size }, screens[0]!, 0)).toBeNull();
  });

  it("is out of breath after a few hops, so it can always be clicked, and runs again once rested", () => {
    const runner = createRunner(() => 0.5);
    let box = { x: 1128, y: 666, ...size };
    for (let i = 0; i < HOPS; i++) {
      expect(runner.tired(i)).toBe(false);
      const to = runner.scare(center(box), box, screens[0]!, i);
      expect(to).not.toBeNull();
      box = { ...box, ...to! };
    }
    expect(runner.tired(HOPS)).toBe(true);
    expect(runner.scare(center(box), box, screens[0]!, HOPS)).toBeNull();
    expect(runner.scare(center(box), box, screens[0]!, HOPS + REST)).not.toBeNull();
  });
});
