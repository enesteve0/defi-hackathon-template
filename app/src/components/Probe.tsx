"use client";

import { useOracleLatest } from "@/hooks/useOracle";

export function Probe() {
  const { round, isPending, isError } = useOracleLatest();
  if (isPending) return <p>okunuyor</p>;
  if (isError || !round) return <p>okunamadı</p>;
  return (
    <p>
      {round.roundId.toString()} {round.answer.toString()} {round.updatedAt.toString()}
    </p>
  );
}
