"use client";

import { useReadContract, useReadContracts } from "wagmi";
import { chain, feedAbi, fuji, hookAbi, pool, stateViewAbi } from "@/config/contracts";
import { ratioAtTicks, usdPerEurFromAnswer, usdPerEurFromSqrtX96 } from "@/lib/price";
import { calendarAt, phaseAt, type Calendar, type Phase } from "@/lib/session";
import { useNow } from "./useNow";
import { useOracleLatest, type OracleRound } from "./useOracle";

export type BoardPhase = Phase | "loading";

/** The band the page draws, in USD per EUR. */
export type Reference = {
  /** `frozen`: stored by the hook for this closure. `candidate`: what `findRound()` would pick; not frozen yet. */
  state: "frozen" | "candidate";
  roundId: bigint;
  updatedAt: bigint;
  usdPerEur: number;
  /** Band edges. Exact (the hook's lo/hi) when frozen, 1.0001^±band around the answer for a candidate. */
  lowerUsdPerEur: number;
  upperUsdPerEur: number;
  /** Exact on-chain pool-space sqrtPriceX96 band bounds when frozen. */
  loSqrtX96?: bigint;
  hiSqrtX96?: bigint;
};

export type ReferenceState =
  | Reference
  /** Session open: no reference applies. */
  | { state: "none" }
  /** Protected, but no eligible round: swaps stop, liquidity removal stays open. */
  | { state: "unavailable" }
  | { state: "loading" };

export type PoolState = { sqrtPriceX96: bigint; tick: number; usdPerEur: number; liquidity: bigint | null };

export type Board = {
  /** Unix seconds; `null` until the page has mounted. */
  now: number | null;
  calendar: Calendar | null;
  phase: BoardPhase;
  /** `chain`: the hook's `status()`. `client`: the same rule evaluated in the browser. */
  source: "chain" | "client";
  oracle: {
    round: OracleRound | undefined;
    isPending: boolean;
    /** The last read failed; `round`, if present, is the last known value. */
    isError: boolean;
  };
  /** `null` when the hook is not deployed. */
  chain: null | {
    pool: PoolState | null;
    reference: ReferenceState;
    /** The current LP fee in hundredths of a bip, per the hook's rule. */
    feePips: number | null;
    isError: boolean;
  };
};

const REFRESH = 10_000;

export function useBoard(): Board {
  const now = useNow();
  const oracle = useOracleLatest();

  const hookAddress = fuji.hook?.address;
  const reads = useReadContracts({
    allowFailure: true,
    contracts: [
      { address: hookAddress, abi: hookAbi, functionName: "status", chainId: chain.id },
      { address: hookAddress, abi: hookAbi, functionName: "frozen", chainId: chain.id },
      { address: hookAddress, abi: hookAbi, functionName: "findRound", chainId: chain.id },
      {
        address: fuji.organizer.stateView,
        abi: stateViewAbi,
        functionName: "getSlot0",
        args: pool ? [pool.id] : undefined,
        chainId: chain.id,
      },
      {
        address: fuji.organizer.stateView,
        abi: stateViewAbi,
        functionName: "getLiquidity",
        args: pool ? [pool.id] : undefined,
        chainId: chain.id,
      },
    ],
    query: { enabled: pool !== null, refetchInterval: REFRESH },
  });

  const status = reads.data?.[0].status === "success" ? reads.data[0].result : undefined;
  const frozen = reads.data?.[1].status === "success" ? reads.data[1].result : undefined;
  const found = reads.data?.[2].status === "success" ? reads.data[2].result : undefined;
  const slot0 = reads.data?.[3].status === "success" ? reads.data[3].result : undefined;
  const liquidity = reads.data?.[4].status === "success" ? reads.data[4].result : undefined;

  const isProtected = status?.[0];
  // The reference counts for this closure only when it was frozen for it.
  const frozenNow = status && frozen && frozen[0] !== 0 && frozen[0] === status[1] ? frozen : undefined;
  const referenceRoundId = isProtected ? (frozenNow ? frozenNow[1] : found) : undefined;

  const referenceRound = useReadContract({
    address: fuji.feed.address,
    abi: feedAbi,
    functionName: "getRoundData",
    args: referenceRoundId !== undefined ? [referenceRoundId] : undefined,
    chainId: chain.id,
    query: { enabled: referenceRoundId !== undefined, staleTime: 60_000 },
  });

  const calendar =
    now === null ? null : calendarAt(now, fuji.session.closeOffset, fuji.session.closureLength);

  let phase: BoardPhase = "loading";
  let source: Board["source"] = "client";
  if (now !== null && calendar !== null) {
    if (status && status[1] === calendar.closeTs) {
      // The hook answered for the same closure the local clock is in: trust it.
      source = "chain";
      phase = status[0] ? (now < calendar.openTs ? "closed" : "awaiting-oracle") : "open";
    } else if (now < calendar.openTs) phase = "closed";
    else if (oracle.round) phase = phaseAt(now, calendar, oracle.round);
    else if (oracle.isError) phase = "unknown";
  }

  let chainState: Board["chain"] = null;
  if (pool) {
    let reference: ReferenceState = { state: "loading" };
    if (status) {
      if (!status[0]) reference = { state: "none" };
      else if (referenceRoundId === undefined) {
        reference = reads.data?.[2].status === "failure" ? { state: "unavailable" } : { state: "loading" };
      } else if (referenceRound.data) {
        const usdPerEur = usdPerEurFromAnswer(referenceRound.data[1], fuji.feed.decimals);
        const band = ratioAtTicks(fuji.session.bandTicks);
        reference = {
          state: frozenNow ? "frozen" : "candidate",
          roundId: referenceRoundId,
          updatedAt: referenceRound.data[3],
          usdPerEur,
          // The pool price is the inverse, so the hook's `hi` is the lower USD/EUR edge.
          lowerUsdPerEur: frozenNow ? usdPerEurFromSqrtX96(frozenNow[3]) : usdPerEur / band,
          upperUsdPerEur: frozenNow ? usdPerEurFromSqrtX96(frozenNow[2]) : usdPerEur * band,
          loSqrtX96: frozenNow ? frozenNow[2] : undefined,
          hiSqrtX96: frozenNow ? frozenNow[3] : undefined,
        };
      }
    }

    chainState = {
      pool: slot0
        ? {
            sqrtPriceX96: slot0[0],
            tick: slot0[1],
            usdPerEur: usdPerEurFromSqrtX96(slot0[0]),
            liquidity: liquidity ?? null,
          }
        : null,
      reference,
      feePips: status ? (status[0] ? fuji.session.feeProtected : fuji.session.feeOpen) : null,
      isError: reads.isError || (reads.data?.[0].status === "failure" && reads.data?.[3].status === "failure"),
    };
  }

  return {
    now,
    calendar,
    phase,
    source,
    oracle: { round: oracle.round, isPending: oracle.isPending, isError: oracle.isError },
    chain: chainState,
  };
}
