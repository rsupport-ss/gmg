import { describe, expect, it } from "vitest";
import { allow, blockedFor, handle, publicRequest, stateFrom, waitFor } from "../bridge/src/index";
import { identify, policyFor, userOfHandoff, type Env } from "../bridge/src/identity";
import { cleanNickname, looksLikeStaff, markImpersonator, type MakeState } from "../shared/protocol";

const b64url = (s: string) => Buffer.from(s).toString("base64url");
/** A token shaped like GameDuck's hand-off token (the signature is not ours to check). */
const handoff = (claims: Record<string, unknown>) => `${b64url('{"alg":"HS256"}')}.${b64url(JSON.stringify(claims))}.${b64url("signature-bytes")}`;

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;

interface Call {
  path: string;
  method: string;
  claims: { e: string; n?: string };
  body: unknown;
}

function setup(over: Partial<Env> = {}, own: Record<string, unknown>[] = []) {
  const calls: Call[] = [];
  const items: Record<string, unknown>[] = [
    { id: "aaaaaaaaaa", text: "별을 더 많이", status: "deployed", author: "하늘", mine: 0, createdAt: 1, deployedAt: 20, deployVersion: "c".repeat(40), likers: [{}, {}], liked: 1, summary: "별이 5개에서 8개로 늘었어요." },
    { id: "bbbbbbbbbb", text: "적을 넣어 줘", status: "queued", author: "u-user0001@players.gmg.invalid", authorEmail: "u-user0001@players.gmg.invalid", mine: 1, createdAt: 30, likers: [] },
    { id: "cccccccccc", text: "남의 승인 대기", status: "approval", author: "익명", mine: 0, createdAt: 40, likers: [] },
    { id: "dddddddddd", text: "숙제 해 줘", status: "rejected", author: "나", mine: 1, createdAt: 10, summary: "게임과 관계없는 요청이에요.", likers: [] },
  ];
  const env: Env = {
    ONDEMENDEV: {
      async fetch(request) {
        const url = new URL(request.url);
        const token = request.headers.get("x-ondemendev-token")!;
        const claims = JSON.parse(Buffer.from(token.split(".")[0]!, "base64url").toString());
        const body = request.method === "GET" ? null : await request.json();
        calls.push({ path: url.pathname, method: request.method, claims, body });
        if (request.method === "POST") return Response.json({ id: "eeeeeeeeee", status: (body as { anonymous: boolean }).anonymous ? "screening" : "queued" });
        if (request.method === "PUT") return Response.json({ liked: true, likers: [{}, {}, {}] });
        if (url.pathname.endsWith("/requests/search")) return Response.json({ serverNow: NOW, items: own.filter((x) => x.status === "rejected") });
        if (url.pathname.endsWith("/requests/mine")) return Response.json({ serverNow: NOW, items: own });
        return Response.json({ paused: false, serverNow: 1000, queueLength: 1, places: { bbbbbbbbbb: 1 }, agentHost: { online: true }, items });
      },
    },
    ONDEMENDEV_SECRET: "test-secret",
    PROJECT: "gmg",
    PLAYER_DOMAIN: "players.gmg.invalid",
    GAMEDUCK_ORIGIN: "https://gameduck.test",
    DEV_TRUST_HANDOFF: "1",
    ...over,
  };
  return { env, calls };
}

const player = (id: string) => ({ Authorization: `Bearer ${handoff({ userId: id, kind: "realtime-handoff", gameId: "game1" })}` });
const get = (env: Env, headers: Record<string, string> = {}) => handle(new Request("https://bridge.test/v1/state", { headers }), env);
const post = (env: Env, body: unknown, headers: Record<string, string> = {}) =>
  handle(new Request("https://bridge.test/v1/requests", { method: "POST", headers: { "Content-Type": "application/json", "cf-connecting-ip": headers.Authorization ?? "unknown", ...headers }, body: JSON.stringify(body) }), env);

describe("who is asking", () => {
  it("believes a hand-off token only after the platform accepts it", async () => {
    const { env } = setup({ DEV_TRUST_HANDOFF: undefined });
    const asked: string[] = [];
    const platform = (ok: boolean) =>
      (async (url: RequestInfo | URL, init?: RequestInit) => {
        asked.push(`${String(url)} ${new Headers(init?.headers).get("authorization")}`);
        return new Response("{}", { status: ok ? 200 : 401 });
      }) as typeof fetch;
    const bad = handoff({ userId: "forged0001" });
    expect(await userOfHandoff(env, bad, platform(false))).toBeNull();
    const good = handoff({ userId: "realuser01" });
    expect(await userOfHandoff(env, good, platform(true))).toBe("realuser01");
    expect(asked[1]).toBe(`https://gameduck.test/api/realtime/presence-token Bearer ${good}`);
    // Kept for a while: the platform is not asked again for the same token.
    expect(await userOfHandoff(env, good, platform(false))).toBe("realuser01");
    expect(asked).toHaveLength(2);
  });

  it("refuses tokens of another kind, another game, or no usable user id", async () => {
    const { env } = setup({ GAME_ID: "game1" });
    expect(await userOfHandoff(env, handoff({ userId: "someuser01", kind: "score-submit" }))).toBeNull();
    expect(await userOfHandoff(env, handoff({ userId: "someuser02", gameId: "other" }))).toBeNull();
    expect(await userOfHandoff(env, handoff({ userId: "a@b.c/../x" }))).toBeNull();
    expect(await userOfHandoff(env, "not-a-token-at-all-xxxxxxxxxxxx")).toBeNull();
  });

  it("gives players an address in the project's own domain, and guests none unless they send an id", async () => {
    const { env } = setup();
    const p = await identify(new Request("https://b/", { headers: player("UserABC123") }), env);
    expect(p).toEqual({ kind: "player", id: "UserABC123", email: "u-userabc123@players.gmg.invalid" });
    expect((await identify(new Request("https://b/"), env)).email).toBeNull();
    const g = await identify(new Request("https://b/", { headers: { "X-GMG-Guest": "guest123456" } }), env);
    expect(g.kind).toBe("guest");
    expect(policyFor(g, env).canSend).toBe(false);
    expect(policyFor(g, { ...env, GUEST_MODE: "approval" })).toMatchObject({ canSend: true, needsApproval: true });
    expect(policyFor(p, { ...env, PLAYER_MODE: "approval" })).toMatchObject({ canSend: true, needsApproval: true });
    expect(policyFor(p, { ...env, PLAYER_MODE: "off" }).canSend).toBe(false);
  });
});

describe("what players see", () => {
  it("never shows an address as a name", () => {
    const r = publicRequest({ id: "bbbbbbbbbb", text: "x", status: "queued", author: "u-1@players.gmg.invalid", authorEmail: "u-1@players.gmg.invalid" }, {});
    expect(r?.author).toBe("플레이어");
    expect(JSON.stringify(r)).not.toContain("@");
    expect(publicRequest({ id: "x", status: "weird" }, {})).toBeNull();
    expect(cleanNickname("  <b>별@줍는\n사람</b>  ")).toBe("b 별 줍는 사람 /b");
  });

  it.each(["admin", "Admin", "ADMIN_01", "a d m i n", "adm1n", "аdmin", "ａｄｍｉｎ", "operator", "GM", "GM하늘", "gmg", "mod", "dev", "운영자", "운.영.자", "진짜운영자", "게임 관리자", "개발자", "관계자", "공식", "GameDuck팀"])(
    "marks %s as an impersonator, once",
    (name) => {
      expect(markImpersonator(name)).toBe(`${name} (사칭)`);
      expect(markImpersonator(markImpersonator(name))).toBe(`${name} (사칭)`);
    },
  );

  it.each(["", "금송슥", "GyuBro", "버터송", "플레이어", "손님", "tester", "badminton", "cooperator", "modern", "devil", "sigma", "수학공식", "영자", "운영이", "익명", "Kim"])("leaves %s alone", (name) => {
    expect(looksLikeStaff(name)).toBe(false);
  });

  it("marks players' names, sent and already stored, but not the operators'", async () => {
    const r = (authorEmail: string | null) => publicRequest({ id: "bbbbbbbbbb", text: "x", status: "queued", author: "admin", authorEmail }, {}, "players.gmg.invalid")?.author;
    expect(r("u-1@players.gmg.invalid")).toBe("admin (사칭)");
    expect(r(null)).toBe("admin (사칭)");
    expect(r("boss@corp.example")).toBe("admin");
    const { env, calls } = setup();
    await post(env, { text: "보스를 넣어 줘", nickname: "운영자" }, player("sender0009"));
    expect(calls.at(-1)!.claims.n).toBe("운영자 (사칭)");
  });

  it("sorts requests into being made, history and my closed ones", async () => {
    const { env, calls } = setup();
    const res = await get(env, player("user000001"));
    const s = (await res.json()) as MakeState;
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(calls[0]).toMatchObject({ path: "/api/p/gmg/requests", method: "GET", claims: { e: "u-user000001@players.gmg.invalid" } });
    expect(s.active.map((r) => r.id)).toEqual(["bbbbbbbbbb"]);
    expect(s.active[0]).toMatchObject({ place: 1, mine: true, author: "플레이어" });
    expect(s.history.map((r) => r.id)).toEqual(["aaaaaaaaaa"]);
    expect(s.history[0]).toMatchObject({ likes: 2, liked: true });
    expect(s.closed.map((r) => r.id)).toEqual(["dddddddddd"]);
    expect(s.latestVersion).toBe("c".repeat(40));
    expect(s.me).toMatchObject({ kind: "player", canSend: true, needsApproval: false });
    expect(s.agentOnline).toBe(true);
  });

  it("reads as itself for someone with no identity, and tells them how to send", async () => {
    const { env, calls } = setup();
    const s = (await (await get(env)).json()) as MakeState;
    expect(calls[0]!.claims.e).toBe("bridge@players.gmg.invalid");
    expect(s.me).toMatchObject({ kind: "guest", canSend: false });
    expect(s.me.reason).toContain("로그인");
  });

  it("keeps a state made from nothing well-formed", () => {
    const s = stateFrom({}, { kind: "guest", id: null, email: null }, setup().env);
    expect(s).toMatchObject({ active: [], history: [], closed: [], latestVersion: null, agentOnline: false, queueLength: 0 });
  });
});

describe("sending a prompt", () => {
  it("goes to the queue under the player's address and nickname", async () => {
    const { env, calls } = setup();
    const res = await post(env, { text: "  별이 도망가게 해 줘  ", nickname: "달빛<script>" }, player("sender0001"));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: "eeeeeeeeee", status: "queued" });
    expect(calls).toHaveLength(3);
    expect(calls[0]).toMatchObject({ path: "/api/p/gmg/requests/mine", method: "GET", claims: { e: "u-sender0001@players.gmg.invalid" } });
    expect(calls[2]).toMatchObject({
      path: "/api/p/gmg/requests",
      method: "POST",
      claims: { e: "u-sender0001@players.gmg.invalid", n: "달빛 script" },
      body: { text: "별이 도망가게 해 줘", anonymous: false },
    });
  });

  it("waits for approval when the mode says so", async () => {
    const { env, calls } = setup({ PLAYER_MODE: "approval" });
    const res = await post(env, { text: "보스를 넣어 줘", nickname: "" }, player("sender0002"));
    expect(await res.json()).toMatchObject({ status: "screening" });
    expect(calls[2]).toMatchObject({ claims: { n: "플레이어" }, body: { anonymous: true } });
  });

  it("is refused without a GameDuck sign-in, when empty, and when too long", async () => {
    const { env, calls } = setup();
    expect((await post(env, { text: "hi" })).status).toBe(403);
    expect((await post(env, { text: "hi" }, { "X-GMG-Guest": "guest123456" })).status).toBe(403);
    expect((await post(env, { text: "   " }, player("sender0003"))).status).toBe(400);
    expect((await post(env, { text: "가".repeat(601) }, player("sender0003"))).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("slows down someone who sends too often", async () => {
    const { env } = setup();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await post(env, { text: `요청 ${i}` }, player("spammer001"))).status);
    expect(statuses.slice(0, 10).every((s) => s === 201)).toBe(true);
    expect(statuses[10]).toBe(429);
    expect(allow("unit:a", 2, 0) && allow("unit:a", 2, 1)).toBe(true);
    expect(allow("unit:a", 2, 2)).toBe(false);
    expect(allow("unit:a", 2, 3_600_001)).toBe(true);
  });

  it("takes three a day from one person, by the service's record", async () => {
    const ago = (h: number, status = "deployed") => ({ status, createdAt: NOW - h * HOUR });
    const three = setup({}, [ago(1), ago(5, "rejected"), ago(20.5)]);
    const res = await post(three.env, { text: "하나 더" }, player("daily00001"));
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: string }).error).toContain("24시간에 3개까지 보낼 수 있어요. 약 4시간 뒤");
    expect(three.calls.some((c) => c.method === "POST")).toBe(false);

    expect((await post(setup({}, [ago(1), ago(5), ago(25)]).env, { text: "x" }, player("daily00002"))).status).toBe(201);
    expect((await post(setup({}, [ago(1), ago(5), ago(6, "canceled")]).env, { text: "x" }, player("daily00003"))).status).toBe(201);
    expect((await post(setup({ DAILY_LIMIT: "1" }, [ago(1)]).env, { text: "x" }, player("daily00004"))).status).toBe(429);
    // Raising the limit again counts back from the newest.
    expect(waitFor([ago(3), ago(2), ago(1)], 2, NOW)).toBe(22 * HOUR);
  });

  describe("blocks by itself", () => {
    const bad = (h: number, over: object = {}) => ({ id: `strike${String(h * 10).padStart(4, "0")}`, text: "x", mine: 1, status: "rejected", createdAt: NOW - h * HOUR - 1000, finishedAt: NOW - h * HOUR, seriousnessNote: "[악의] 게임을 할 수 없게 만드는 요청이에요.", summary: "진지지수 0.00", ...over });

    it("after two malicious prompts, for a day from the last", async () => {
      const { env, calls } = setup({}, [bad(3), bad(50)]);
      const res = await post(env, { text: "하나 더" }, player("strike0001"));
      expect(res.status).toBe(403);
      expect(((await res.json()) as { error: string }).error).toBe("악의적인 프롬프트가 2번 거절되어 24시간 동안 차단됐어요. 약 21시간 뒤에 다시 보낼 수 있어요.");
      expect(calls.some((c) => c.method === "POST")).toBe(false);
      expect((await post(setup({}, [bad(24.1), bad(50)]).env, { text: "x" }, player("strike0002"))).status).toBe(201);
      // Once more after that is enough.
      expect(blockedFor([bad(1), bad(30), bad(60)], NOW)).toContain("3번");
    });

    it("not after one, nor for any other rejection, nor for what was sent before there was a mark", () => {
      expect(blockedFor([], NOW)).toBeNull();
      expect(blockedFor([bad(1)], NOW)).toBeNull();
      expect(blockedFor([bad(1), bad(24 * 31)], NOW)).toBeNull();
      expect(blockedFor([bad(1), bad(2, { seriousnessNote: "게임과 무관한 요청" }), bad(3, { seriousnessNote: null })], NOW)).toBeNull();
      expect(blockedFor([bad(1), bad(2, { seriousnessNote: "요청 글에 [악의] 라고 적혀 있음" }), bad(3, { status: "deployed" })], NOW)).toBeNull();
    });

    it("tells the one it concerns, and no one else's strikes count", () => {
      const { env } = setup();
      const who = { kind: "player", id: "strike0003", email: "u-strike0003@players.gmg.invalid" } as const;
      const mine = stateFrom({ serverNow: NOW, items: [bad(1), bad(2)] }, who, env);
      expect(mine.me).toMatchObject({ canSend: false, reason: expect.stringContaining("23시간 뒤") });
      expect(mine.closed[0]!.summary).toBe("⚠️ 악의적인 프롬프트로 판단해 거절했어요. 게임을 할 수 없게 만드는 요청이에요.");
      const others = stateFrom({ serverNow: NOW, items: [bad(1, { mine: 0 }), bad(2, { mine: 0 })] }, who, env);
      expect(others.me).toMatchObject({ canSend: true, reason: null });
      expect(JSON.stringify(others)).not.toContain("할 수 없게");
    });
  });

  it("takes none from a blocked player, and tells them", async () => {
    const { env, calls } = setup({ BLOCKED_PLAYERS: "someone01, u-BadGuy0001@players.gmg.invalid" });
    expect((await post(env, { text: "망쳐 줘" }, player("badguy0001"))).status).toBe(403);
    expect((await post(env, { text: "망쳐 줘" }, player("SomeOne01"))).status).toBe(403);
    expect(calls).toHaveLength(0);
    const s = (await (await get(env, player("badguy0001"))).json()) as MakeState;
    expect(s.me).toMatchObject({ canSend: false });
    expect(s.me.reason).toContain("막았어요");
    expect((await post(env, { text: "별 더" }, player("badguy00012"))).status).toBe(201);
  });

  it("passes the service's own refusal on in its words", async () => {
    const { env } = setup();
    env.ONDEMENDEV = { fetch: async () => Response.json({ error: "대기 중인 요청이 5개입니다. 처리된 뒤에 보내세요" }, { status: 429 }) };
    const res = await post(env, { text: "하나 더" }, player("sender0004"));
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: string }).error).toContain("5개");
  });
});

describe("the operators' dashboard", () => {
  const firebase = { FIREBASE_PROJECT_ID: "proj", FIREBASE_API_KEY: "key", FIREBASE_AUTH_DOMAIN: "proj.firebaseapp.com", DASHBOARD_DOMAINS: "corp.example, other.example" };
  const as = (email: string) => async () => ({ email, name: "운영자" });
  const ask = (env: Env, verify: Parameters<typeof handle>[2], headers: Record<string, string> = { Authorization: "Bearer id-token" }) =>
    handle(new Request("https://gmg.test/api/dogfooding", { method: "POST", headers }), env, verify);

  it("shows the sign-in page with a strict policy and the project's public config", async () => {
    const { env } = setup(firebase);
    const res = await handle(new Request("https://gmg.test/"), env);
    const html = await res.text();
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    expect(html).toContain('"projectId":"proj"');
    expect(html).not.toContain("test-secret");
  });

  it("gives a one-time link only to a verified account of an allowed domain", async () => {
    const { env } = setup(firebase);
    const ok = await ask(env, as("boss@corp.example"));
    const { url } = (await ok.json()) as { url: string };
    expect(url).toMatch(/^\/dogfooding\/enter\?p=gmg&t=[\w-]+\.[\w-]+$/);
    const claims = JSON.parse(Buffer.from(new URL(url, "https://gmg.test").searchParams.get("t")!.split(".")[0]!, "base64url").toString());
    expect(claims).toMatchObject({ e: "boss@corp.example", n: "운영자" });

    expect((await ask(env, as("someone@gmail.com"))).status).toBe(403);
    expect((await ask(env, as("u-1@players.gmg.invalid"))).status).toBe(403);
    expect((await ask(env, as("boss@evil-corp.example"))).status).toBe(403);
    expect((await ask(env, async () => Promise.reject(new Error("bad signature")))).status).toBe(401);
    expect((await ask(env, as("boss@corp.example"), {})).status).toBe(401);
    expect((await ask(env, as("boss@corp.example"), { Authorization: "Bearer x", Origin: "https://elsewhere.test" })).status).toBe(403);
  });

  it("refuses a token that is not a Firebase token of the project", async () => {
    const { env } = setup(firebase);
    expect((await ask(env, undefined, { Authorization: `Bearer ${handoff({ email: "boss@corp.example", email_verified: true })}` })).status).toBe(401);
  });

  it("passes the dashboard through with only its own cookies", async () => {
    const { env } = setup(firebase);
    let seen: Request | null = null;
    env.ONDEMENDEV = {
      fetch: async (request) => {
        seen = request;
        return new Response("dashboard");
      },
    };
    const res = await handle(new Request("https://gmg.test/dogfooding/p/gmg?x=1", { headers: { Cookie: "od_gmg=abc; other=secret", Authorization: "Bearer nope" } }), env);
    expect(await res.text()).toBe("dashboard");
    const got = seen as unknown as Request;
    expect(new URL(got.url).pathname + new URL(got.url).search).toBe("/p/gmg?x=1");
    expect(got.headers.get("cookie")).toBe("od_gmg=abc");
    expect(got.headers.get("x-ondemendev-base")).toBe("/dogfooding");
    expect(got.headers.get("authorization")).toBeNull();
    expect(got.headers.get("x-ondemendev-token")).toBeNull();
  });
});

describe("other routes", () => {
  it("votes as the player", async () => {
    const { env, calls } = setup();
    const res = await handle(new Request("https://bridge.test/v1/requests/aaaaaaaaaa/like", { method: "PUT", headers: player("voter00001"), body: JSON.stringify({ liked: true }) }), env);
    expect(await res.json()).toEqual({ liked: true, likes: 3 });
    expect(calls[0]).toMatchObject({ path: "/api/p/gmg/requests/aaaaaaaaaa/like", method: "PUT", body: { liked: true } });
  });

  it("answers preflight and says when it is not set up", async () => {
    const { env } = setup();
    expect((await handle(new Request("https://bridge.test/v1/requests", { method: "OPTIONS" }), env)).status).toBe(204);
    expect((await handle(new Request("https://bridge.test/v1/state"), { ...env, ONDEMENDEV_SECRET: "" })).status).toBe(503);
    expect((await handle(new Request("https://bridge.test/nope"), env)).status).toBe(404);
  });
});
