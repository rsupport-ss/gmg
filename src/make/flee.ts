// A player asked for the "게임 고치기" button to run away from the mouse. It is also the only way to
// change the game, so it must stay usable: after a few hops it is out of breath and stands still until
// it has rested. A finger and the keyboard are never run from.
//
// Another player asked for ten clones of it that are duds, all of them at random spots and running too.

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

const keep = (v: number, max: number) => Math.max(MARGIN, Math.min(v, max - MARGIN));

export function overlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Where a button at `b` hops to: a spot on the screen clear of the mouse, or else the farthest one.
    It keeps off the `others` when it can. */
export function hop(mouse: Point, b: Box, screen: { w: number; h: number }, random: () => number, others: Box[] = []): Point {
  const spots = Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * Math.PI * 2;
    const spot = { x: keep(b.x + Math.cos(angle) * HOP, screen.w - b.w), y: keep(b.y + Math.sin(angle) * HOP, screen.h - b.h) };
    return { spot, far: gap(mouse, { ...b, ...spot }) };
  });
  const away = spots.filter((s) => s.far > SCARE * 1.5);
  const free = away.filter((s) => !others.some((o) => overlap({ ...b, ...s.spot }, o)));
  const clear = free.length ? free : away;
  if (clear.length) return clear[Math.min(clear.length - 1, Math.floor(random() * clear.length))]!.spot;
  return spots.reduce((a, s) => (s.far > a.far ? s : a)).spot;
}

export interface Runner {
  /** The mouse moved: where the button goes now, or null when it stays. */
  scare(mouse: Point, button: Box, screen: { w: number; h: number }, now: number, others?: Box[]): Point | null;
  tired(now: number): boolean;
}

export function createRunner(random: () => number = Math.random): Runner {
  let hops = 0;
  let restUntil = 0;
  return {
    scare(mouse, button, screen, now, others) {
      if (now < restUntil || gap(mouse, button) > SCARE) return null;
      hops++;
      if (hops >= HOPS) {
        hops = 0;
        restUntil = now + REST;
      }
      return hop(mouse, button, screen, random, others);
    },
    tired: (now) => now < restUntil,
  };
}

/** Random spots for buttons of these sizes, clear of each other as long as the screen has the room. */
export function scatter(sizes: { w: number; h: number }[], screen: { w: number; h: number }, random: () => number): Point[] {
  const placed: Box[] = [];
  for (const { w, h } of sizes) {
    const spot = (): Box => ({
      x: MARGIN + random() * Math.max(0, screen.w - w - MARGIN * 2),
      y: MARGIN + random() * Math.max(0, screen.h - h - MARGIN * 2),
      w,
      h,
    });
    let box = spot();
    for (let i = 0; i < 300 && placed.some((b) => overlap(box, b)); i++) box = spot();
    placed.push(box);
  }
  return placed.map(({ x, y }) => ({ x, y }));
}

export interface Herd {
  /** Sends every button to a new random spot. */
  shuffle(): void;
  /** Brings back in a button that grew over the edge of the screen. */
  settle(): void;
}

/** Scatters the buttons over the screen and makes each run from the mouse, except while `calm()`. */
export function runFromMouse(buttons: HTMLElement[], calm: () => boolean): Herd {
  const herd = buttons.map((button) => ({ button, runner: createRunner(), at: { x: 0, y: 0 } as Point, resting: undefined as number | undefined }));
  type Member = (typeof herd)[number];

  const screen = () => ({ w: window.innerWidth, h: window.innerHeight });
  // Where it is going to be, not where it is half-way through a hop.
  const boxOf = (m: Member): Box => ({ ...m.at, w: m.button.offsetWidth, h: m.button.offsetHeight });
  const move = (m: Member, to: Point) => {
    m.at = to;
    m.button.style.transform = `translate(${to.x}px, ${to.y}px)`;
  };
  const shuffle = () => {
    const spots = scatter(herd.map(boxOf), screen(), Math.random);
    herd.forEach((m, i) => move(m, spots[i]!));
  };

  window.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || calm()) return;
    const now = performance.now();
    const boxes = herd.map(boxOf);
    herd.forEach((m, i) => {
      // One that was caught has nothing to run for. Someone who reached one with the Tab key is about to press it.
      if (m.button.classList.contains("caught") || m.button.matches(":focus-visible")) return;
      const to = m.runner.scare({ x: e.clientX, y: e.clientY }, boxes[i]!, screen(), now, boxes.filter((_, j) => j !== i));
      if (!to) return;
      move(m, to);
      boxes[i] = { ...boxes[i]!, ...to };
      if (m.runner.tired(now)) {
        m.button.classList.add("tired");
        window.clearTimeout(m.resting);
        m.resting = window.setTimeout(() => m.button.classList.remove("tired"), REST);
      }
    });
  });
  // The spots they ran to may not be on the screen any more.
  window.addEventListener("resize", shuffle);
  shuffle();

  return {
    shuffle,
    settle() {
      const { w, h } = screen();
      for (const m of herd) {
        const box = boxOf(m);
        const to = { x: keep(box.x, w - box.w), y: keep(box.y, h - box.h) };
        if (to.x !== box.x || to.y !== box.y) move(m, to);
      }
    },
  };
}
