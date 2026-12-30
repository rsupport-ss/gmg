// GMG bridge: the one server the game talks to.
//
//   GET  /v1/state                 what is queued, being built and already deployed (+ the asker's own prompts)
//   POST /v1/requests              { text, nickname } → a new prompt in the dogfooding queue
//   PUT  /v1/requests/:id/like     { liked } → a vote for a prompt
//   /, /api/dogfooding, /dogfooding/*   the operators' dashboard (dashboard.ts)
//
// It holds the project's signing key and calls the dogfooding service (ondemendev) for each player
// the way an app's server calls it for its signed-in person (DESIGN.md §5 "빠른 요청" there).
// Players never get the key, an email, or anything of another project.

import {
  cleanPrompt,
  markImpersonator,
  MAX_PROMPT_LENGTH,
  type MakeState,
  type PublicRequest,
  type RequestStatus,
  type SendBody,
  type SendResult,
} from "../../shared/protocol";
import { dashboard, type VerifyOperator } from "./dashboard";
import { identify, nameFor, policyFor, type Env, type Who } from "./identity";
import { ondemandApi, type OndemandLink, type Service } from "./ondemand";

const CORS: Record<string, string> = {
  // No cookies are used (identity is a bearer token), so any origin may call.
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, X-GMG-Guest",
  "Access-Control-Max-Age": "86400",
};

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS, ...headers },
  });

const fail = (status: number, error: string) => json({ error }, status);

function serviceOf(env: Env): Service {
  // ONDEMENDEV_URL is set only in local development (.dev.vars), where the binding points at nothing.
  const base = env.ONDEMENDEV_URL;
  if (!base) {
    if (env.ONDEMENDEV) return env.ONDEMENDEV;
    throw new Error("ONDEMENDEV binding (or ONDEMENDEV_URL for local development) is not set");
  }
  return {
    fetch: (request) => {
      const from = new URL(request.url);
      return fetch(new Request(new URL(from.pathname + from.search, base), request));
    },
  };
}

const linkFor = (env: Env, email: string, name?: string): OndemandLink => ({
  secret: env.ONDEMENDEV_SECRET,
  project: env.PROJECT,
  email,
  name,
});

/** The identity the bridge reads with when the asker has none of their own. */
const readerEmail = (env: Env) => `bridge@${env.PLAYER_DOMAIN}`;

// ── what players may see of a request ────────────────────────────────────────────────────────────

const STATUSES: readonly RequestStatus[] = ["screening", "approval", "queued", "running", "deployed", "exists", "failed", "rejected", "canceled"];

interface Upstream {
  paused?: boolean;
  serverNow?: number;
  queueLength?: number;
  places?: Record<string, number>;
  agentHost?: { online?: boolean };
  items?: Record<string, unknown>[];
}

const short = (v: unknown, max: number): string | null => {
  if (typeof v !== "string" || !v.trim()) return null;
  const chars = [...v.trim()];
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : chars.join("");
};

/** `playerDomain`: the domain of players' made-up addresses. A sender with another address signed in to the dashboard, so their name is their own. */
export function publicRequest(r: Record<string, unknown>, places: Record<string, number>, playerDomain = ""): PublicRequest | null {
  const status = String(r.status) as RequestStatus;
  const id = String(r.id ?? "");
  if (!id || !STATUSES.includes(status)) return null;
  // A name is always sent with a prompt; if one is missing the service falls back to the address, which stays here.
  const name = typeof r.author === "string" && r.author && !r.author.includes("@") ? r.author : "플레이어";
  const strike = r.mine ? strikeNote(r) : null;
  const operator = typeof r.authorEmail === "string" && playerDomain !== "" && !r.authorEmail.toLowerCase().endsWith(`@${playerDomain.toLowerCase()}`);
  const author = operator ? name : markImpersonator(name);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    id,
    text: short(r.text, 300) ?? "",
    author,
    status,
    progress: status === "running" ? short(r.progress, 200) : null,
    summary: strike === null ? short(r.summary, 400) : short(`⚠️ 악의적인 프롬프트로 판단해 거절했어요. ${strike}`, 400),
    createdAt: num(r.createdAt) ?? 0,
    deployedAt: num(r.deployedAt),
    deployVersion: typeof r.deployVersion === "string" ? r.deployVersion : null,
    likes: Array.isArray(r.likers) ? r.likers.length : 0,
    liked: Boolean(r.liked),
    mine: Boolean(r.mine),
    place: status === "queued" ? (places[id] ?? null) : null,
  };
}

export function stateFrom(up: Upstream, who: Who, env: Env): MakeState {
  const items = (up.items ?? []).map((r) => publicRequest(r, up.places ?? {}, env.PLAYER_DOMAIN)).filter((r): r is PublicRequest => r !== null);
  const history = items.filter((r) => r.status === "deployed").sort((a, b) => (b.deployedAt ?? 0) - (a.deployedAt ?? 0));
  const now = up.serverNow ?? Date.now();
  const policy = policyFor(who, env);
  const reason = policy.canSend ? blockedFor((up.items ?? []).filter((r) => r.mine), now) : null;
  return {
    serverNow: now,
    paused: Boolean(up.paused),
    agentOnline: Boolean(up.agentHost?.online),
    queueLength: up.queueLength ?? 0,
    latestVersion: history.find((r) => r.deployVersion)?.deployVersion ?? null,
    me: { kind: who.kind, ...policy, ...(reason ? { canSend: false, reason } : {}) },
    // Prompts still being scored or approved are shown to their sender only (the service sends no others).
    active: items.filter((r) => r.status === "queued" || r.status === "running" || ((r.status === "screening" || r.status === "approval") && r.mine)),
    history: history.slice(0, 40),
    closed: items.filter((r) => r.mine && (r.status === "rejected" || r.status === "failed" || r.status === "canceled" || r.status === "exists")).slice(0, 10),
  };
}

// ── limits ───────────────────────────────────────────────────────────────────────────────────────

/** Sends per person and per address in the last hour. Per isolate, so a floor, not a wall: the service's own limit (5 waiting per person) is the wall. */
const sends = new Map<string, number[]>();
const HOUR = 3_600_000;

export function allow(key: string, max: number, now = Date.now()): boolean {
  const times = (sends.get(key) ?? []).filter((t) => now - t < HOUR);
  if (times.length >= max) {
    sends.set(key, times);
    return false;
  }
  times.push(now);
  sends.set(key, times);
  if (sends.size > 10_000) sends.clear();
  return true;
}

const DAY = 24 * HOUR;

/**
 * How long until this person may send again, in ms (0: now), by the service's own record of what they
 * sent: unlike `sends` it is the same for every isolate. A canceled prompt does not count.
 */
export function waitFor(mine: { status?: unknown; createdAt?: unknown }[], limit: number, now: number): number {
  const times = mine
    .filter((r) => r.status !== "canceled" && typeof r.createdAt === "number" && now - r.createdAt < DAY)
    .map((r) => r.createdAt as number)
    .sort((a, b) => b - a);
  return times.length < limit ? 0 : times[limit - 1]! + DAY - now;
}

/**
 * A worker that turns a prompt down as malicious starts its note with this (ondemendev.json "notes").
 * Prompts rejected for any other reason (off topic, unclear) do not count, nor do those from before the mark.
 */
const STRIKE = /^\s*\[악의\]\s*/;
const STRIKES = 2;
const STRIKES_KEPT = 30 * DAY;

/** What the worker wrote about a prompt it rejected as malicious, or null for any other. */
function strikeNote(r: Record<string, unknown>): string | null {
  const note = r.status === "rejected" && typeof r.seriousnessNote === "string" ? r.seriousnessNote : "";
  return STRIKE.test(note) ? note.replace(STRIKE, "").trim() : null;
}

/**
 * Why this person may not send now, or null. Two malicious prompts within 30 days block them for a day
 * from the last one, and so does each one more.
 */
export function blockedFor(mine: Record<string, unknown>[], now: number): string | null {
  const strikes = mine
    .filter((r) => strikeNote(r) !== null)
    .map((r) => Number(r.finishedAt ?? r.createdAt))
    .filter((t) => now - t < STRIKES_KEPT);
  const left = Math.max(...strikes) + DAY - now;
  if (strikes.length < STRIKES || left <= 0) return null;
  return `악의적인 프롬프트가 ${strikes.length}번 거절되어 24시간 동안 차단됐어요. 약 ${Math.ceil(left / HOUR)}시간 뒤에 다시 보낼 수 있어요.`;
}

const dailyLimit = (env: Env): number => {
  const n = Math.trunc(Number(env.DAILY_LIMIT));
  // The service lists a person's latest 20.
  return n >= 1 ? Math.min(n, 20) : 3;
};

/** The public view, kept a few seconds for askers with no identity of their own. */
let shared: { at: number; body: Upstream } | null = null;
const SHARED_FOR = 8000;

// ── routes ───────────────────────────────────────────────────────────────────────────────────────

async function upstreamError(res: Response): Promise<Response> {
  const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
  const message = typeof body?.error === "string" ? body.error : "요청 서비스가 응답하지 않아요. 잠시 뒤에 다시 해 주세요.";
  // The service's own refusals (too long, too many waiting, paused) are for the player; anything else is ours.
  return fail(res.status === 400 || res.status === 409 || res.status === 429 ? res.status : 502, message);
}

async function getState(env: Env, who: Who): Promise<Response> {
  let up: Upstream;
  if (!who.email && shared && Date.now() - shared.at < SHARED_FOR) up = shared.body;
  else {
    const res = await ondemandApi(serviceOf(env), linkFor(env, who.email ?? readerEmail(env), who.email ? undefined : "bridge"), "requests");
    if (!res.ok) return upstreamError(res);
    up = (await res.json()) as Upstream;
    if (!who.email) shared = { at: Date.now(), body: up };
  }
  return json(stateFrom(up, who, env));
}

async function postRequest(request: Request, env: Env, who: Who): Promise<Response> {
  const policy = policyFor(who, env);
  if (!policy.canSend || !who.email || !who.id) return fail(403, policy.reason ?? "프롬프트를 보낼 수 없어요.");
  const body = (await request.json().catch(() => null)) as Partial<SendBody> | null;
  const text = cleanPrompt(body?.text);
  if (!text) return fail(400, "무엇을 바꾸고 싶은지 적어 주세요.");
  if ([...text].length > MAX_PROMPT_LENGTH) return fail(400, `${MAX_PROMPT_LENGTH}자까지 쓸 수 있어요.`);

  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const perPerson = who.kind === "player" ? 10 : 3;
  if (!allow(`who:${who.email}`, perPerson) || !allow(`ip:${ip}`, 20)) return fail(429, "프롬프트를 너무 자주 보냈어요. 조금 뒤에 다시 해 주세요.");

  const limit = dailyLimit(env);
  const link = linkFor(env, who.email, nameFor(who, body?.nickname));
  const [own, rejected] = await Promise.all([
    ondemandApi(serviceOf(env), link, "requests/mine?limit=20"),
    ondemandApi(serviceOf(env), link, "requests/search?status=rejected"),
  ]);
  if (!own.ok) return upstreamError(own);
  if (!rejected.ok) return upstreamError(rejected);
  const turnedDown = (await rejected.json()) as Upstream;
  const blocked = blockedFor((turnedDown.items ?? []).filter((r) => r.mine), turnedDown.serverNow ?? Date.now());
  if (blocked) return fail(403, blocked);
  const { items, serverNow } = (await own.json()) as { items?: Record<string, unknown>[]; serverNow?: number };
  const wait = waitFor(items ?? [], limit, serverNow ?? Date.now());
  if (wait > 0) return fail(429, `프롬프트는 24시간에 ${limit}개까지 보낼 수 있어요. 약 ${Math.ceil(wait / HOUR)}시간 뒤에 다시 보내 주세요.`);

  const res = await ondemandApi(serviceOf(env), link, "requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, anonymous: policy.needsApproval }),
  });
  if (!res.ok) return upstreamError(res);
  const sent = (await res.json()) as { id?: unknown; status?: unknown };
  shared = null;
  const result: SendResult = { id: String(sent.id), status: String(sent.status) as RequestStatus };
  return json(result, 201);
}

async function putLike(request: Request, env: Env, who: Who, id: string): Promise<Response> {
  if (!who.email) return fail(403, "GameDuck에 로그인하면 응원할 수 있어요.");
  const body = (await request.json().catch(() => null)) as { liked?: unknown } | null;
  if (typeof body?.liked !== "boolean") return fail(400, "liked는 true 또는 false여야 해요.");
  const res = await ondemandApi(serviceOf(env), linkFor(env, who.email), `requests/${encodeURIComponent(id)}/like`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ liked: body.liked }),
  });
  if (!res.ok) return res.status === 404 ? fail(404, "없는 프롬프트예요.") : upstreamError(res);
  const out = (await res.json()) as { liked?: unknown; likers?: unknown };
  shared = null;
  return json({ liked: Boolean(out.liked), likes: Array.isArray(out.likers) ? out.likers.length : 0 });
}

export async function handle(request: Request, env: Env, verifyOperator?: VerifyOperator): Promise<Response> {
  const { pathname } = new URL(request.url);
  // The operators' dashboard (no CORS: it is used from this server's own pages only).
  const operators = await dashboard(request, env, () => serviceOf(env), verifyOperator);
  if (operators) return operators;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (pathname === "/health") return json({ ok: true, service: "gmg-bridge" });
  if (!env.ONDEMENDEV_SECRET || !env.PROJECT || !env.PLAYER_DOMAIN) return fail(503, "브리지 설정이 끝나지 않았어요.");

  if (pathname === "/v1/state" && request.method === "GET") return getState(env, await identify(request, env));
  if (pathname === "/v1/requests" && request.method === "POST") return postRequest(request, env, await identify(request, env));
  const like = /^\/v1\/requests\/([0-9a-z]{4,32})\/like$/.exec(pathname);
  if (like && request.method === "PUT") return putLike(request, env, await identify(request, env), like[1]!);
  return fail(404, "없는 주소예요.");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handle(request, env);
    } catch (e) {
      console.error("bridge error", e instanceof Error ? e.message : e);
      return fail(502, "브리지에서 오류가 났어요. 잠시 뒤에 다시 해 주세요.");
    }
  },
};
