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

export const IMPERSONATOR_MARK = "(사칭)";

/** Letters and digits that stand in for others: "adm1n", "аdmin" with a Cyrillic а. */
const LOOKALIKES: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "а": "a", "е": "e", "і": "i", "о": "o", "р": "p", "с": "c", "м": "m", "т": "t" };

/** Found anywhere in the name, with everything but letters and digits taken out ("운.영.자"). "badminton" and "cooperator" are no one's office. */
const STAFF_ANYWHERE =
  /admin(?!ton)|(?<!co)operator|moderator|gamemaster|gameduck|(?<!un)official|developer|sysop|webmaster|운영자|운영진|운영팀|운영관리|관리자|관리인|관리팀|관계자|어드민|오퍼레이터|모더레이터|개발자|개발진|개발팀|제작자|제작진|스태프|스탭|게임마스터|매니저|게임덕|공식계정/;
/** Only as a word of its own: too short, or too common inside other words. */
const STAFF_WORD = /(?<![a-z])(?:gmg?|mods?|devs?|staff|owner|system|manager)(?![a-z])|(?<![가-힣])(?:지엠|공식|운영|시스템)(?![가-힣])/;

/** Whether a nickname looks like that of someone who runs the game. Players choose theirs freely, so it never proves anything. */
export function looksLikeStaff(name: string): boolean {
  const plain = name.normalize("NFKC").toLowerCase();
  const read = [...plain].map((ch) => LOOKALIKES[ch] ?? ch).join("");
  return [plain, read].some((s) => STAFF_WORD.test(s) || STAFF_ANYWHERE.test(s.replace(/[^\p{L}\p{N}]/gu, "")));
}

/** A player's nickname as others see it: marked when it passes for someone who runs the game. */
export function markImpersonator(name: string): string {
  return looksLikeStaff(name) && !name.endsWith(IMPERSONATOR_MARK) ? `${name} ${IMPERSONATOR_MARK}` : name;
}

export function cleanPrompt(raw: unknown): string {
  return String(raw ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .trim();
}
