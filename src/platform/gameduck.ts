// Everything the game uses of the GameDuck platform, in one place.
//
// The platform gives a signed-in player's tokens in the page address's fragment when it opens the
// game. The SDK reads them once at load, so: never read location.hash yourself, and never restart
// with location.reload() (the tokens would be gone and scores would silently stop).

import { createScoreboard, createTelemetry, parseRealtimeHandoff } from "@gameduckhq/sdk";

const scoreboard = createScoreboard();
const telemetry = createTelemetry();

/** The hand-off token that says who the player is, or null (not signed in, or opened outside GameDuck). */
export const handoffToken: string | null = parseRealtimeHandoff();

/** Whether the player is signed in on GameDuck and scores can be kept. */
export const signedIn = scoreboard.enabled;

/** Sends a round's score. Returns the player's best so far, or null when scores are not kept. */
export async function submitScore(score: number): Promise<number | null> {
  if (!scoreboard.enabled || !Number.isInteger(score) || score < 0) return null;
  const result = await scoreboard.submitScore(score).catch(() => null);
  return result?.bestScore ?? null;
}

/** The signed-in player's best score, or null. */
export async function myBest(): Promise<number | null> {
  if (!scoreboard.enabled) return null;
  const rank = await scoreboard.getMyRank().catch(() => null);
  return rank?.bestScore ?? null;
}

/** A play log entry (a no-op outside GameDuck). */
export function track(name: string, payload?: Record<string, unknown>): void {
  telemetry.track(name, payload);
}
