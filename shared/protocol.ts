// What the game and the bridge say to each other. The bridge (bridge/) stands between the game,
// which runs in a public sandboxed iframe on GameDuck, and the dogfooding request service.

export type RequestStatus = "screening" | "approval" | "queued" | "running" | "deployed" | "exists" | "failed" | "rejected" | "canceled";

/** A request as any player may see it: no email, no internal notes. */
export interface PublicRequest {
  id: string;
  text: string;
  /** The sender's nickname ("익명" when the request was sent without a name). */
  author: string;
  status: RequestStatus;
  /** What the worker says it is doing now (running requests). */
  progress: string | null;
  /** What the worker says it did (finished requests). */
  summary: string | null;
  createdAt: number;
  deployedAt: number | null;
  /** The build that first carried this change (a commit id, the same value as the game's BUILD_ID). */
  deployVersion: string | null;
  likes: number;
  /** The player who asked has voted for it. */
  liked: boolean;
  /** Sent by the player who asked. */
  mine: boolean;
  /** 1-based place in the worker queue, while queued. */
  place: number | null;
}

export interface MakeIdentity {
  /** player: signed in on GameDuck. guest: not signed in. */
  kind: "player" | "guest";
  /** Whether this player may send prompts at all. */
  canSend: boolean;
  /** Their prompts wait for the operator's approval before a worker takes them. */
  needsApproval: boolean;
  /** Why they cannot send, in words for the player. */
  reason: string | null;
}

export interface MakeState {
  serverNow: number;
  /** The operator has paused the project: prompts are not taken now. */
  paused: boolean;
  /** Whether the machine that runs the workers is on. Prompts are kept while it is off. */
  agentOnline: boolean;
  queueLength: number;
  /** The newest deployed build, to compare with the running game's BUILD_ID. */
  latestVersion: string | null;
  me: MakeIdentity;
  /** Waiting or being built now, newest first. */
  active: PublicRequest[];
  /** Deployed changes, newest first: how the game came to be what it is. */
  history: PublicRequest[];
  /** Prompts of the player who asked that did not make it (rejected, failed, canceled), newest first. */
  closed: PublicRequest[];
}

export interface SendBody {
  text: string;
  nickname: string;
}

export interface SendResult {
  id: string;
  status: RequestStatus;
}

export interface ApiError {
  error: string;
}

export const MAX_PROMPT_LENGTH = 600;
export const MAX_NICKNAME_LENGTH = 16;

/** A nickname as it may be shown and stored: one line, no markup, nothing that looks like an address. */
export function cleanNickname(raw: unknown): string {
  const s = String(raw ?? "")
    .replace(/[<>\r\n\t@]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return [...s].slice(0, MAX_NICKNAME_LENGTH).join("");
}

export function cleanPrompt(raw: unknown): string {
  return String(raw ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .trim();
}
