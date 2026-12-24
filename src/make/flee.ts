// A player asked for the "게임 고치기" button to run away from the mouse. It is also the only way to
// change the game, so it must stay usable: after a few hops it is out of breath and stands still until
// it has rested. A finger and the keyboard are never run from.

export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  w: number;
  h: number;
}

/** How near the mouse may come to the button's edge, in px. */
export const SCARE = 60;
/** How many times it hops away before it is out of breath. */
export const HOPS = 5;
/** How long it stands still then, in ms: enough to walk the mouse over and click. */
export const REST = 6000;
const HOP = 240;
const MARGIN = 12;

/** Distance from a point to the nearest edge of a box; 0 inside it. */
export function gap(p: Point, b: Box): number {
  return Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));
}

/** Where a button at `b` hops to: a spot on the screen clear of the mouse, or else the farthest one. */
export function hop(mouse: Point, b: Box, screen: { w: number; h: number }, random: () => number): Point {
  const keep = (v: number, max: number) => Math.max(MARGIN, Math.min(v, max - MARGIN));
  const spots = Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * Math.PI * 2;
    const spot = { x: keep(b.x + Math.cos(angle) * HOP, screen.w - b.w), y: keep(b.y + Math.sin(angle) * HOP, screen.h - b.h) };
    return { spot, far: gap(mouse, { ...b, ...spot }) };
  });
  const clear = spots.filter((s) => s.far > SCARE * 1.5);
  if (clear.length) return clear[Math.min(clear.length - 1, Math.floor(random() * clear.length))]!.spot;
  return spots.reduce((a, s) => (s.far > a.far ? s : a)).spot;
}

export interface Runner {
  /** The mouse moved: where the button goes now, or null when it stays. */
  scare(mouse: Point, button: Box, screen: { w: number; h: number }, now: number): Point | null;
  tired(now: number): boolean;
}

export function createRunner(random: () => number = Math.random): Runner {
  let hops = 0;
  let restUntil = 0;
  return {
    scare(mouse, button, screen, now) {
      if (now < restUntil || gap(mouse, button) > SCARE) return null;
      hops++;
      if (hops >= HOPS) {
        hops = 0;
        restUntil = now + REST;
      }
      return hop(mouse, button, screen, random);
    },
    tired: (now) => now < restUntil,
  };
}

/** Makes the button run from the mouse, except while `calm()`. */
export function runFromMouse(button: HTMLElement, calm: () => boolean): void {
  const runner = createRunner();
  let shift: Point = { x: 0, y: 0 };
  let resting: number | undefined;

  const move = (to: Point) => {
    shift = to;
    button.style.transform = `translate(${to.x}px, ${to.y}px)`;
  };
  window.addEventListener("pointermove", (e) => {
    // Someone who reached it with the Tab key is about to press it.
    if (e.pointerType !== "mouse" || calm() || button.matches(":focus-visible")) return;
    // Where it is going to be, not where it is half-way through a hop.
    const home = { x: button.offsetLeft, y: button.offsetTop };
    const box = { x: home.x + shift.x, y: home.y + shift.y, w: button.offsetWidth, h: button.offsetHeight };
    const to = runner.scare({ x: e.clientX, y: e.clientY }, box, { w: window.innerWidth, h: window.innerHeight }, performance.now());
    if (!to) return;
    move({ x: to.x - home.x, y: to.y - home.y });
    if (runner.tired(performance.now())) {
      button.classList.add("tired");
      window.clearTimeout(resting);
      resting = window.setTimeout(() => button.classList.remove("tired"), REST);
    }
  });
  // The spot it ran to may not be on the screen any more.
  window.addEventListener("resize", () => move({ x: 0, y: 0 }));
}
