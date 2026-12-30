// How the game reaches the prompt queue: the bridge when one is configured, otherwise a pretend
// queue in memory so the panel can be tried on a developer's machine.

import { cleanNickname, cleanPrompt, markImpersonator, type ApiError, type MakeState, type PublicRequest, type SendResult } from "../../shared/protocol";

export interface MakeClient {
  /** False: prompts go nowhere (the pretend queue). The panel says so. */
  readonly real: boolean;
  state(): Promise<MakeState>;
  send(text: string, nickname: string): Promise<SendResult>;
  like(id: string, liked: boolean): Promise<{ liked: boolean; likes: number }>;
}

/** An error whose message is already in words for the player. */
export class MakeError extends Error {}

export interface Identity {
  /** GameDuck hand-off token of a signed-in player. */
  handoff: string | null;
  /** A value kept in this browser for a player who is not signed in. */
  guestId: string | null;
}

export function createHttpClient(baseUrl: string, identity: Identity, fetchImpl: typeof fetch = fetch.bind(globalThis)): MakeClient {
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (identity.handoff) headers.set("Authorization", `Bearer ${identity.handoff}`);
    else if (identity.guestId) headers.set("X-GMG-Guest", identity.guestId);
    if (init.body) headers.set("Content-Type", "application/json");
    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, { ...init, headers });
    } catch {
      throw new MakeError("서버에 닿지 않아요. 인터넷 연결을 확인해 주세요.");
    }
    const body = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
    if (!res.ok || body === null) throw new MakeError(typeof body?.error === "string" ? body.error : "문제가 생겼어요. 잠시 뒤에 다시 해 주세요.");
    return body;
  }
  return {
    real: true,
    state: () => call<MakeState>("/v1/state"),
    send: (text, nickname) => call<SendResult>("/v1/requests", { method: "POST", body: JSON.stringify({ text, nickname }) }),
    like: (id, liked) => call(`/v1/requests/${encodeURIComponent(id)}/like`, { method: "PUT", body: JSON.stringify({ liked }) }),
  };
}

/** A queue that only pretends: a prompt waits, is "built" and "deployed" within half a minute. Nothing is sent anywhere. */
export function createMockClient(now: () => number = Date.now): MakeClient {
  const items: PublicRequest[] = [
    {
      id: "seed000001",
      text: "네모가 별을 줍는 30초짜리 게임으로 시작해 주세요.",
      author: "첫 플레이어",
      status: "deployed",
      progress: null,
      summary: "네모, 별, 30초 타이머를 만들었어요.",
      createdAt: now() - 86_400_000,
      deployedAt: now() - 86_000_000,
      deployVersion: "seed",
      likes: 3,
      mine: false,
      place: null,
      liked: false,
    },
  ];
  let serial = 1;

  function advance() {
    for (const r of items) {
      if (!r.mine || r.status === "deployed") continue;
      const age = now() - r.createdAt;
      if (age > 24_000) Object.assign(r, { status: "deployed", progress: null, summary: "(연습 모드) 실제로는 아무것도 바뀌지 않았어요.", deployedAt: now(), deployVersion: `mock-${r.id}` });
      else if (age > 8000) Object.assign(r, { status: "running", progress: age > 16_000 ? "검사하고 배포하는 중" : "코드를 고치는 중" });
    }
  }

  return {
    real: false,
    async state() {
      advance();
      const view = items.map((r) => ({ ...r }));
      const queued = view.filter((r) => r.status === "queued");
      queued.forEach((r, i) => (r.place = queued.length - i));
      return {
        serverNow: now(),
        paused: false,
        agentOnline: true,
        queueLength: queued.length,
        latestVersion: null,
        me: { kind: "guest", canSend: true, needsApproval: false, reason: null },
        active: view.filter((r) => r.status === "queued" || r.status === "running"),
        history: view.filter((r) => r.status === "deployed").sort((a, b) => (b.deployedAt ?? 0) - (a.deployedAt ?? 0)),
        closed: [],
      };
    },
    async send(text, nickname) {
      const body = cleanPrompt(text);
      if (!body) throw new MakeError("무엇을 바꾸고 싶은지 적어 주세요.");
      const id = `mock${String(serial++).padStart(6, "0")}`;
      items.unshift({
        id,
        text: body,
        author: markImpersonator(cleanNickname(nickname)) || "플레이어",
        status: "queued",
        progress: null,
        summary: null,
        createdAt: now(),
        deployedAt: null,
        deployVersion: null,
        likes: 0,
        mine: true,
        place: 1,
        liked: false,
      });
      return { id, status: "queued" };
    },
    async like(id, liked) {
      const r = items.find((x) => x.id === id);
      if (!r) throw new MakeError("없는 프롬프트예요.");
      if (r.liked !== liked) {
        r.liked = liked;
        r.likes += liked ? 1 : -1;
      }
      return { liked: r.liked, likes: r.likes };
    },
  };
}
