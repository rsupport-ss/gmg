// Who is asking. The game runs in a public iframe, so nothing it says about its player is taken on
// trust: a signed-in GameDuck player proves it with the platform's hand-off token, which this
// server shows to the platform before believing the user id inside it.

import { cleanNickname, markImpersonator } from "../../shared/protocol";

export interface Env {
  /** Service binding to the dogfooding Worker (it sits behind Cloudflare Access, so no public URL works). */
  ONDEMENDEV?: { fetch(request: Request): Promise<Response> };
  /** Local development only: where a local dogfooding server listens, used when there is no binding. */
  ONDEMENDEV_URL?: string;
  /** The project's signing key (Worker secret). */
  ONDEMENDEV_SECRET: string;
  PROJECT: string;
  /** The made-up email domain players get in the project (must be one of the project's domains). */
  PLAYER_DOMAIN: string;
  /** The platform whose hand-off tokens are believed. */
  GAMEDUCK_ORIGIN: string;
  /** If set, only hand-off tokens issued for this game are believed. */
  GAME_ID?: string;
  /** Signed-in players: "direct" (straight to the queue) | "approval" (the operator approves first) | "off". */
  PLAYER_MODE?: string;
  /** Players who are not signed in: "off" | "approval". Their id is only a value kept in the browser. */
  GUEST_MODE?: string;
  /** Prompts one person may send in 24 hours. Not set: 3. */
  DAILY_LIMIT?: string;
  /** Players who may not send prompts: GameDuck user ids (or their u-…@… addresses), separated by commas or spaces. A secret, so the public repository names no one. */
  BLOCKED_PLAYERS?: string;
  /** The operators' dashboard (dashboard.ts): the Firebase project people sign in to with Google. */
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_API_KEY?: string;
  FIREBASE_AUTH_DOMAIN?: string;
  /** Email domains whose Google accounts may open the dashboard, comma-separated. */
  DASHBOARD_DOMAINS?: string;
  /** Local development only: "1" believes hand-off tokens without asking the platform. */
  DEV_TRUST_HANDOFF?: string;
}

export interface Who {
  kind: "player" | "guest";
  /** Stable id of this person within its kind, or null for a guest who sent none. */
  id: string | null;
  /** Their address in the project (never shown to players). */
  email: string | null;
}

const ID = /^[A-Za-z0-9_-]{6,64}$/;

/** Verified tokens, by hash, so a player's polling does not ask the platform every time. */
const verified = new Map<string, { userId: string; until: number }>();
const VERIFIED_FOR = 10 * 60_000;
const VERIFIED_MAX = 5000;

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function claimsOf(token: string): Record<string, unknown> | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
    const claims: unknown = JSON.parse(json);
    return claims && typeof claims === "object" ? (claims as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * The GameDuck user a hand-off token was issued to, or null. The token's signature cannot be checked
 * here (the key is the platform's), so the platform is asked to accept it: it gives a presence
 * token only for a hand-off token it signed and that has not expired.
 */
export async function userOfHandoff(env: Env, token: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  if (token.length < 20 || token.length > 4000) return null;
  const claims = claimsOf(token);
  if (!claims) return null;
  const userId = String(claims.userId ?? claims.sub ?? "");
  if (!ID.test(userId)) return null;
  if (claims.kind !== undefined && claims.kind !== "realtime-handoff") return null;
  if (env.GAME_ID && claims.gameId !== undefined && claims.gameId !== env.GAME_ID) return null;

  const key = await sha256(token);
  const hit = verified.get(key);
  if (hit && hit.until > Date.now()) return hit.userId;
  verified.delete(key);

  if (env.DEV_TRUST_HANDOFF !== "1") {
    let res: Response;
    try {
      res = await fetchImpl(`${env.GAMEDUCK_ORIGIN.replace(/\/+$/, "")}/api/realtime/presence-token`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ sdkVersion: "0.15.0" }),
      });
    } catch {
      return null;
    }
    if (!res.ok) return null;
  }
  if (verified.size >= VERIFIED_MAX) verified.clear();
  verified.set(key, { userId, until: Date.now() + VERIFIED_FOR });
  return userId;
}

export async function identify(request: Request, env: Env, fetchImpl: typeof fetch = fetch): Promise<Who> {
  const auth = request.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const userId = await userOfHandoff(env, auth.slice(7).trim(), fetchImpl);
    if (userId) return { kind: "player", id: userId, email: `u-${userId.toLowerCase()}@${env.PLAYER_DOMAIN}` };
  }
  const guest = request.headers.get("x-gmg-guest") ?? "";
  if (ID.test(guest)) return { kind: "guest", id: guest, email: `g-${guest.toLowerCase()}@${env.PLAYER_DOMAIN}` };
  return { kind: "guest", id: null, email: null };
}

export interface Policy {
  canSend: boolean;
  needsApproval: boolean;
  reason: string | null;
}

/** Blocked by the operator (BLOCKED_PLAYERS). Addresses are lower case, so ids are compared so too. */
export function isBlocked(who: Who, env: Env): boolean {
  if (!who.id) return false;
  const id = who.id.toLowerCase();
  return (env.BLOCKED_PLAYERS ?? "")
    .toLowerCase()
    .split(/[\s,]+/)
    .some((entry) => entry !== "" && entry.replace(/^u-/, "").replace(/@.*$/, "") === id);
}

export function policyFor(who: Who, env: Env): Policy {
  if (isBlocked(who, env)) return { canSend: false, needsApproval: false, reason: "운영자가 이 계정의 프롬프트를 막았어요." };
  if (who.kind === "player") {
    const mode = env.PLAYER_MODE ?? "direct";
    if (mode === "off") return { canSend: false, needsApproval: false, reason: "지금은 프롬프트를 받지 않아요." };
    return { canSend: true, needsApproval: mode === "approval", reason: null };
  }
  const mode = env.GUEST_MODE ?? "off";
  if (mode !== "approval" || !who.id)
    return { canSend: false, needsApproval: false, reason: "GameDuck에 로그인하면 프롬프트를 보낼 수 있어요." };
  return { canSend: true, needsApproval: true, reason: null };
}

/** The name a person goes by in the project. Always set, so their made-up address is never shown instead. */
export function nameFor(who: Who, nickname: unknown): string {
  return markImpersonator(cleanNickname(nickname)) || (who.kind === "player" ? "플레이어" : "손님");
}
