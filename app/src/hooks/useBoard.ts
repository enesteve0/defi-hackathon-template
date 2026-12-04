"use client";

import { fuji } from "@/config/contracts";
import { calendarAt, phaseAt, type Calendar, type Phase } from "@/lib/session";
import { useNow } from "./useNow";
import { useOracleLatest, type OracleRound } from "./useOracle";

export type BoardPhase = Phase | "loading";

export type Board = {
  /** Unix seconds; `null` until the page has mounted. */
  now: number | null;
  calendar: Calendar | null;
  phase: BoardPhase;
  /** Where `phase` comes from. Slice 2 adds "chain" (the hook's `status()`). */
  source: "client";
  oracle: {
    round: OracleRound | undefined;
    isPending: boolean;
    /** The last read failed; `round`, if present, is the last known value. */
    isError: boolean;
  };
};

/**
 * Everything the state card shows. Today it is the calendar plus the feed's
 * latest round, evaluated in the browser with the rule the hook applies on
 * chain. Hook reads (`status()`, `frozen()`, pool price) plug in here later.
 */
export function useBoard(): Board {
  const now = useNow();
  const oracle = useOracleLatest();

  const calendar =
    now === null ? null : calendarAt(now, fuji.session.closeOffset, fuji.session.closureLength);

  let phase: BoardPhase = "loading";
  if (now !== null && calendar !== null) {
    if (now < calendar.openTs) phase = "closed";
    else if (oracle.round) phase = phaseAt(now, calendar, oracle.round);
    else if (oracle.isError) phase = "unknown";
  }

  return {
    now,
    calendar,
    phase,
    source: "client",
    oracle: { round: oracle.round, isPending: oracle.isPending, isError: oracle.isError },
  };
}
