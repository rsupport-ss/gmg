// "게임 고치기": where a player writes a prompt, watches it being built, and sees every prompt
// that made the game what it is. Plain DOM over the canvas.
//
// Everything players wrote is put on the page with textContent, never as HTML.

import { MAX_NICKNAME_LENGTH, MAX_PROMPT_LENGTH, cleanNickname, type MakeState, type PublicRequest } from "../../shared/protocol";
import { BUILD_ID } from "../build";
import { MakeError, type MakeClient } from "./client";
import { runFromMouse } from "./flee";

const NICKNAME_KEY = "gmg.nickname";
/** How many duds that look like the "게임 고치기" button run around with it. */
const CLONES = 10;
const DUD_TEXT = "꽝이에요~! 재도전하세요";
const DUD_SHOWN = 2200;
const POLL_OPEN = 8000;
const POLL_CLOSED = 45_000;

type Children = (Node | string | null | false)[];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", children: Children = []): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) if (child) node.append(child);
  return node;
}

const stored = {
  get(key: string): string {
    try {
      return localStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Storage can be blocked in an embedded page; the nickname is then asked again next time.
    }
  },
};

function ago(then: number, now: number): string {
  const s = Math.max(0, Math.round((now - then) / 1000));
  if (s < 60) return "방금";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86_400) return `${Math.floor(s / 3600)}시간 전`;
  return `${Math.floor(s / 86_400)}일 전`;
}

function chip(r: PublicRequest): { label: string; tone: string } {
  switch (r.status) {
    case "running":
      return { label: "만드는 중", tone: "run" };
    case "queued":
      return { label: r.place ? `대기 ${r.place}번째` : "대기 중", tone: "wait" };
    case "screening":
      return { label: "검토 중", tone: "wait" };
    case "approval":
      return { label: "승인 기다리는 중", tone: "wait" };
    case "deployed":
      return { label: "반영됨", tone: "done" };
    case "exists":
      return { label: "이미 있는 기능", tone: "closed" };
    case "rejected":
      return { label: "거절됨", tone: "closed" };
    case "failed":
      return { label: "만들지 못함", tone: "closed" };
    case "canceled":
      return { label: "취소됨", tone: "closed" };
  }
}

export interface PanelOptions {
  client: MakeClient;
  /** Called when the panel opens or closes, so the game can pause its input. */
  onToggle?(open: boolean): void;
  /** Called after a prompt was sent. */
  onSent?(): void;
}

export interface Panel {
  readonly open: boolean;
  toggle(open?: boolean): void;
}

export function mountPanel(root: HTMLElement, { client, onToggle, onSent }: PanelOptions): Panel {
  let open = false;
  let state: MakeState | null = null;
  let loadError: string | null = null;
  let sending = false;
  let notice: { text: string; tone: "ok" | "bad" } | null = null;
  let timer: number | undefined;
  /** Prompts of mine seen waiting or running, to tell when one of them gets deployed. */
  const watching = new Set<string>();

  // ── fixed parts ────────────────────────────────────────────────────────────────────────────────
  function makeOpenButton() {
    const badge = el("span", "make-badge");
    const button = el("button", "make-open", [el("span", "make-open-icon", ["🦴"]), el("span", "", ["게임 고치기"]), badge]);
    button.type = "button";
    return { button, badge };
  }
  const real = makeOpenButton();
  const openButton = real.button;
  // The clones trick the eye only: the Tab key and a screen reader go straight to the real button.
  const clones = Array.from({ length: CLONES }, () => {
    const clone = makeOpenButton();
    clone.button.tabIndex = -1;
    clone.button.setAttribute("aria-hidden", "true");
    return clone;
  });
  const dud = el("div", "make-dud");
  dud.setAttribute("role", "status");

  const banner = el("div", "make-banner");
  banner.hidden = true;

  const footer = el("div", "make-foot");

  const nickname = el("input", "make-nick");
  nickname.type = "text";
  nickname.maxLength = MAX_NICKNAME_LENGTH;
  nickname.placeholder = "닉네임";
  nickname.autocomplete = "off";
  nickname.value = cleanNickname(stored.get(NICKNAME_KEY));
  nickname.setAttribute("aria-label", "닉네임");

  const prompt = el("textarea", "make-text");
  prompt.rows = 3;
  prompt.maxLength = MAX_PROMPT_LENGTH;
  prompt.placeholder = "예: 별을 10개 모으면 네모가 점점 커지게 해 주세요";
  prompt.setAttribute("aria-label", "프롬프트");

  const counter = el("span", "make-count", [`0 / ${MAX_PROMPT_LENGTH}`]);
  const sendButton = el("button", "make-send", ["보내기"]);
  sendButton.type = "submit";
  const noticeLine = el("p", "make-notice");
  noticeLine.hidden = true;
  const form = el("form", "make-form", [
    prompt,
    el("div", "make-form-row", [nickname, counter, sendButton]),
    noticeLine,
    el("p", "make-fine", ["보낸 프롬프트와 닉네임은 모든 플레이어에게 보여요. AI가 읽고 게임에 맞지 않으면 거절할 수 있어요."]),
  ]);

  const status = el("p", "make-status");
  status.hidden = true;
  const blocked = el("p", "make-blocked");
  blocked.hidden = true;
  const lists = el("div", "make-lists");
  const closeButton = el("button", "make-close", ["✕"]);
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "닫기");

  const sheet = el("section", "make-sheet", [
    el("header", "make-head", [
      el("div", "", [
        el("h2", "make-title", ["이 게임을 고쳐 주세요"]),
        el("p", "make-sub", ["바꾸고 싶은 것을 글로 보내면 AI가 실제로 만들어서 배포해요."]),
      ]),
      closeButton,
    ]),
    status,
    form,
    blocked,
    lists,
  ]);
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-label", "게임 고치기");
  const scrim = el("div", "make-scrim", [sheet]);
  scrim.hidden = true;

  // The real button lies over the clones and the banner, so nothing ever covers it.
  root.append(banner, footer, ...clones.map((c) => c.button), openButton, dud, scrim);
  const herd = runFromMouse([openButton, ...clones.map((c) => c.button)], () => open);

  // ── drawing ────────────────────────────────────────────────────────────────────────────────────
  function card(r: PublicRequest, now: number): HTMLElement {
    const c = chip(r);
    const like = el("button", `make-like${r.liked ? " on" : ""}`, [r.liked ? "♥" : "♡", r.likes ? ` ${r.likes}` : ""]);
    like.type = "button";
    like.setAttribute("aria-label", r.liked ? "응원 취소" : "응원하기");
    like.addEventListener("click", async () => {
      like.disabled = true;
      try {
        const out = await client.like(r.id, !r.liked);
        r.liked = out.liked;
        r.likes = out.likes;
        draw();
      } catch (e) {
        show(e instanceof MakeError ? e.message : "응원하지 못했어요.", "bad");
        like.disabled = false;
      }
    });
    const when = r.status === "deployed" && r.deployedAt ? ago(r.deployedAt, now) : ago(r.createdAt, now);
    return el("li", `make-card ${c.tone}${r.mine ? " mine" : ""}`, [
      el("div", "make-card-top", [el("span", `make-chip ${c.tone}`, [c.label]), el("span", "make-meta", [`${r.author}${r.mine ? " (나)" : ""} · ${when}`]), like]),
      el("p", "make-card-text", [r.text]),
      r.progress && el("p", "make-card-note", [`▸ ${r.progress}`]),
      r.summary && el("p", "make-card-note", [r.summary]),
    ]);
  }

  function section(title: string, items: PublicRequest[], now: number, empty: string | null): HTMLElement | null {
    if (!items.length && !empty) return null;
    return el("div", "make-section", [
      el("h3", "make-section-title", [title, items.length ? el("span", "make-section-n", [` ${items.length}`]) : null]),
      items.length ? el("ul", "make-cards", items.map((r) => card(r, now))) : el("p", "make-empty", [empty]),
    ]);
  }

  function show(text: string, tone: "ok" | "bad") {
    notice = { text, tone };
    draw();
  }

  function draw() {
    const mineActive = state?.active.filter((r) => r.mine).length ?? 0;
    for (const { badge } of [real, ...clones]) {
      badge.textContent = mineActive ? String(mineActive) : "";
      badge.hidden = !mineActive;
    }
    herd.settle();

    const made = state?.history.length ?? 0;
    footer.textContent = `빌드 ${BUILD_ID.slice(0, 7)}${state ? ` · 프롬프트 ${made}${made >= 40 ? "+" : ""}개로 만들어진 게임` : ""}`;

    // A build newer than the one running has been deployed. The page is not reloaded from here:
    // a reload inside the frame would lose the player's GameDuck sign-in for this visit.
    const newer = Boolean(state?.latestVersion) && BUILD_ID !== "dev" && state!.latestVersion !== BUILD_ID;
    banner.hidden = !newer;
    if (newer) banner.textContent = "새 버전이 배포됐어요. 페이지를 새로고침하면 바뀐 게임이 나와요.";

    if (!open) return;
    const lines: string[] = [];
    if (!client.real) lines.push("연습 모드예요. 프롬프트는 실제로 보내지지 않아요.");
    if (loadError) lines.push(loadError);
    if (state?.paused) lines.push("지금은 프롬프트를 잠시 받지 않아요.");
    else if (state && !state.agentOnline) lines.push("게임을 만드는 컴퓨터가 꺼져 있어요. 프롬프트는 받아 두었다가 켜지면 만들어요.");
    status.hidden = !lines.length;
    status.textContent = lines.join(" ");

    const canSend = state?.me.canSend ?? false;
    form.hidden = !canSend || Boolean(state?.paused);
    blocked.hidden = !state || canSend;
    blocked.textContent = state?.me.reason ?? "";
    sendButton.disabled = sending;
    sendButton.textContent = sending ? "보내는 중…" : state?.me.needsApproval ? "보내기 (승인 뒤 반영)" : "보내기";
    counter.textContent = `${[...prompt.value].length} / ${MAX_PROMPT_LENGTH}`;
    noticeLine.hidden = !notice;
    noticeLine.textContent = notice?.text ?? "";
    noticeLine.className = `make-notice ${notice?.tone ?? ""}`;

    if (!state) {
      lists.replaceChildren(el("p", "make-empty", [loadError ? "" : "불러오는 중…"]));
      return;
    }
    const now = state.serverNow;
    lists.replaceChildren(
      ...[
        section("지금 만드는 중", state.active, now, "기다리는 프롬프트가 없어요. 지금 보내면 바로 만들기 시작해요."),
        section("반영되지 않은 내 프롬프트", state.closed, now, null),
        section("이 게임을 만든 프롬프트", state.history, now, "아직 반영된 프롬프트가 없어요. 첫 번째가 되어 보세요."),
      ].filter((n): n is HTMLElement => n !== null),
    );
  }

  // ── talking to the bridge ──────────────────────────────────────────────────────────────────────
  async function refresh() {
    try {
      const next = await client.state();
      for (const r of next.history) {
        if (watching.delete(r.id)) notice = { text: `내 프롬프트가 반영됐어요: “${r.text.slice(0, 40)}”`, tone: "ok" };
      }
      for (const r of next.active) if (r.mine) watching.add(r.id);
      state = next;
      loadError = null;
    } catch (e) {
      loadError = e instanceof MakeError ? e.message : "프롬프트 목록을 불러오지 못했어요.";
    }
    draw();
  }

  function schedule() {
    window.clearTimeout(timer);
    if (document.hidden) return;
    timer = window.setTimeout(async () => {
      await refresh();
      schedule();
    }, open ? POLL_OPEN : POLL_CLOSED);
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    const text = prompt.value.trim();
    if (!text) {
      show("무엇을 바꾸고 싶은지 적어 주세요.", "bad");
      prompt.focus();
      return;
    }
    const name = cleanNickname(nickname.value);
    nickname.value = name;
    stored.set(NICKNAME_KEY, name);
    sending = true;
    notice = null;
    draw();
    try {
      const sent = await client.send(text, name);
      watching.add(sent.id);
      prompt.value = "";
      notice = { text: sent.status === "queued" ? "보냈어요! 차례가 되면 AI가 만들기 시작해요." : "보냈어요! 검토와 승인을 거친 뒤에 만들어요.", tone: "ok" };
      onSent?.();
      await refresh();
    } catch (err) {
      notice = { text: err instanceof MakeError ? err.message : "보내지 못했어요. 잠시 뒤에 다시 해 주세요.", tone: "bad" };
    } finally {
      sending = false;
      draw();
      schedule();
    }
  });
  prompt.addEventListener("input", () => {
    counter.textContent = `${[...prompt.value].length} / ${MAX_PROMPT_LENGTH}`;
  });
  // Enter sends, Shift+Enter makes a new line (not while a Korean syllable is still being composed).
  prompt.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  function toggle(next = !open) {
    if (next === open) return;
    open = next;
    scrim.hidden = !open;
    openButton.setAttribute("aria-expanded", String(open));
    onToggle?.(open);
    // A new round every time: all the clones are back, everything somewhere else.
    for (const { button } of clones) button.classList.remove("caught");
    dud.textContent = "";
    herd.shuffle();
    if (open) {
      void refresh();
      if (state?.me.canSend) prompt.focus();
    } else openButton.focus();
    draw();
    schedule();
  }

  openButton.addEventListener("click", () => toggle());
  let dudTimer: number | undefined;
  for (const { button } of clones) {
    button.addEventListener("click", () => {
      // A caught clone stays marked until the real button is found, so the search always ends.
      button.classList.add("caught");
      button.blur();
      dud.textContent = DUD_TEXT;
      window.clearTimeout(dudTimer);
      dudTimer = window.setTimeout(() => (dud.textContent = ""), DUD_SHOWN);
      herd.shuffle();
    });
  }
  closeButton.addEventListener("click", () => toggle(false));
  scrim.addEventListener("pointerdown", (e) => {
    if (e.target === scrim) toggle(false);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && open) toggle(false);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refresh();
    schedule();
  });

  draw();
  void refresh().then(schedule);

  return {
    get open() {
      return open;
    },
    toggle,
  };
}
