/**
 * The weekly calendar and the protection rule, exactly as the hook computes
 * them on chain. Pure and dependency-free so `node --test` can import it.
 *
 * All timestamps are Unix seconds (UTC).
 */

export const WEEK = 604_800;

export type Calendar = {
  /** The most recent Friday 22:00 UTC at or before `ts`. It identifies the closure. */
  closeTs: number;
  /** The scheduled reopen of that closure (Sunday 22:00 UTC). */
  openTs: number;
  /** The Friday 22:00 UTC that follows `closeTs`. */
  nextCloseTs: number;
};

/** `closeTs = ts - ((ts - closeOffset) % WEEK)`, `openTs = closeTs + closureLength`. */
export function calendarAt(ts: number, closeOffset: number, closureLength: number): Calendar {
  const closeTs = ts - ((ts - closeOffset) % WEEK);
  return { closeTs, openTs: closeTs + closureLength, nextCloseTs: closeTs + WEEK };
}

/** The two fields of a feed round the rule looks at. */
export type RoundLike = { answer: bigint; updatedAt: bigint };

/**
 * - `closed`: inside the calendar closure (`ts < openTs`). Protected.
 * - `awaiting-oracle`: past the scheduled open, but the feed's latest round was
 *   published before `openTs` or is non-positive. Still protected.
 * - `open`: past the scheduled open and the feed has a fresh, positive round.
 * - `unknown`: past the scheduled open and the feed could not be read, so the
 *   rule cannot be evaluated from here.
 */
export type Phase = "closed" | "awaiting-oracle" | "open" | "unknown";

export function phaseAt(ts: number, calendar: Calendar, latest: RoundLike | null | undefined): Phase {
  if (ts < calendar.openTs) return "closed";
  if (!latest) return "unknown";
  const fresh = latest.answer > 0n && latest.updatedAt >= BigInt(calendar.openTs);
  return fresh ? "open" : "awaiting-oracle";
}

export function isProtectedPhase(phase: Phase): boolean {
  return phase === "closed" || phase === "awaiting-oracle";
}

/**
 * A round can serve as the reference of the closure that starts at `closeTs`
 * only if it was published strictly before the close with a positive answer.
 * (The hook additionally proves it is the LAST such round.)
 */
export function publishedBeforeClose(round: RoundLike, closeTs: number): boolean {
  return round.answer > 0n && round.updatedAt > 0n && round.updatedAt < BigInt(closeTs);
}
