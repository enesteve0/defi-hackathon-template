"use client";

import { useReadContract } from "wagmi";
import { chain, feedAbi, fuji } from "@/config/contracts";

export type OracleRound = {
  roundId: bigint;
  answer: bigint;
  startedAt: bigint;
  updatedAt: bigint;
  answeredInRound: bigint;
};

/** The feed's newest round. This is NOT the reference round; see `lib/session`. */
export function useOracleLatest() {
  const query = useReadContract({
    address: fuji.feed.address,
    abi: feedAbi,
    functionName: "latestRoundData",
    chainId: chain.id,
    query: { refetchInterval: 30_000 },
  });

  const round: OracleRound | undefined = query.data
    ? {
        roundId: query.data[0],
        answer: query.data[1],
        startedAt: query.data[2],
        updatedAt: query.data[3],
        answeredInRound: query.data[4],
      }
    : undefined;

  return { round, isPending: query.isPending, isError: query.isError, refetch: query.refetch };
}
