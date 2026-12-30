// @vitest-environment happy-dom
//
// PROTECTED: a player's prompt may not change this file (scripts/guard.mjs). "게임 고치기" is the only
// way players have to change the game: there is one, it stays where it is, it can be seen, and one click
// opens the panel.

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { createMockClient } from "../../src/make/client";
import { mountPanel, type Panel } from "../../src/make/panel";

const CSS = readFileSync("src/styles.css", "utf8").replace(/\r\n/g, "\n");

let panel: Panel;
const buttons = () => [...document.querySelectorAll<HTMLElement>("button, a, [role=button]")].filter((b) => b.textContent?.includes("게임 고치기"));
const alpha = (color: string) => {
  const parts = /^rgba\(([^)]*)\)$/.exec(color)?.[1]?.split(",");
  return color === "transparent" ? 0 : parts?.[3] === undefined ? 1 : Number(parts[3]);
};

beforeEach(() => {
  document.head.innerHTML = `<style>${CSS}</style>`;
  document.body.innerHTML = '<canvas id="game"></canvas><div id="ui"></div>';
  panel = mountPanel(document.querySelector<HTMLElement>("#ui")!, { client: createMockClient() });
});

describe("the 게임 고치기 button", () => {
  it("is the only one of its kind, and lies in the bottom right corner", () => {
    expect(buttons()).toHaveLength(1);
    const style = getComputedStyle(buttons()[0]!);
    expect(style.position).toBe("fixed");
    expect(["", "auto"]).toContain(style.left);
    expect(["", "auto"]).toContain(style.top);
    // The page's own CSS engine knows max() and env(); the one of this test does not, so the rule is read.
    const rule = /^\.make-open \{([^}]*)\}/m.exec(CSS)![1]!;
    expect(rule).toMatch(/^\s*right: max\(12px, env\(safe-area-inset-right\)\);$/m);
    expect(rule).toMatch(/^\s*bottom: max\(12px, env\(safe-area-inset-bottom\)\);$/m);
  });

  it("can be seen and pressed", () => {
    for (let node: HTMLElement | null = buttons()[0]!; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      expect(Number(style.opacity || 1)).toBe(1);
      expect(style.display).not.toBe("none");
      expect(style.visibility).not.toBe("hidden");
      expect(style.pointerEvents).not.toBe("none");
    }
    const style = getComputedStyle(buttons()[0]!);
    expect(alpha(style.backgroundColor)).toBe(1);
    expect(alpha(style.color)).toBe(1);
    expect(parseFloat(style.fontSize)).toBeGreaterThanOrEqual(14);
  });

  it("does not run from the mouse", () => {
    const button = buttons()[0]!;
    const look = () => `${button.getAttribute("style")} ${button.className} ${getComputedStyle(button).transform}`;
    const before = look();
    for (const type of ["pointermove", "mousemove", "pointerover", "mouseenter"])
      for (const target of [window, document.body, button]) for (let i = 0; i < 10; i++) target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "mouse", clientX: i, clientY: i }));
    expect(look()).toBe(before);
    expect(buttons()).toEqual([button]);
  });

  it("opens the panel with one click, with room for a prompt", async () => {
    buttons()[0]!.click();
    expect(panel.open).toBe(true);
    await new Promise((r) => setTimeout(r, 20));
    const text = document.querySelector<HTMLTextAreaElement>("textarea")!;
    expect(text.closest("[hidden]")).toBeNull();
    expect(text.disabled).toBe(false);
    expect(document.querySelector<HTMLButtonElement>(".make-send")!.disabled).toBe(false);
    // Above the prompt: what happens to those who wreck the game.
    const warning = document.querySelector<HTMLElement>(".make-warn")!;
    expect(warning.textContent).toContain("차단");
    expect(warning.closest("[hidden]")).toBeNull();
    expect(warning.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
