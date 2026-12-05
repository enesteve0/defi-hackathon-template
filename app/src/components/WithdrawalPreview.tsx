"use client";

import { useMutation } from "@tanstack/react-query";
import { BaseError, ContractFunctionRevertedError, type PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { chain, fuji, hookAbi, poolIdOf, positionManagerAbi, type Pool } from "@/config/contracts";
import { demoWithdrawalPlan } from "@/lib/withdrawal";
import { AddressLink } from "./ui";

async function previewWithdrawal(client: PublicClient, pool: Pool, tokenId: bigint) {
  const block = await client.getBlock({ blockTag: "latest" });
  const manager = {
    address: fuji.organizer.positionManager,
    abi: positionManagerAbi,
    blockNumber: block.number,
  } as const;
  const args = [tokenId] as const;
  const [owner, liquidity, [key], [isProtected]] = await Promise.all([
    client.readContract({ ...manager, functionName: "ownerOf", args }),
    client.readContract({ ...manager, functionName: "getPositionLiquidity", args }),
    client.readContract({ ...manager, functionName: "getPoolAndPositionInfo", args }),
    client.readContract({
      address: pool.key.hooks,
      abi: hookAbi,
      functionName: "status",
      blockNumber: block.number,
    }),
  ]);
  if (poolIdOf(key) !== pool.id) return { kind: "different-pool" } as const;
  const plan = demoWithdrawalPlan(tokenId, liquidity, owner, key.currency0, key.currency1);
  if (!plan) return { kind: "too-small" } as const;

  // The call uses the NFT owner as both caller and recipient at the same block as the reads.
  // Only eth_call is issued; the simulated request is never handed to a wallet.
  await client.simulateContract({
    ...manager,
    account: owner,
    functionName: "modifyLiquidities",
    args: [plan.unlockData, block.timestamp + 600n],
  });
  return { kind: "passed", block: block.number, amount: plan.amount, owner, isProtected } as const;
}

export function WithdrawalPreview({ pool, tokenId }: { pool: Pool; tokenId: bigint }) {
  const client = usePublicClient({ chainId: chain.id });
  const preview = useMutation({
    retry: false,
    mutationFn: () => {
      if (!client) throw new Error("Fuji client unavailable");
      return previewWithdrawal(client, pool, tokenId);
    },
  });
  const result = preview.data;
  const reverted = preview.error instanceof BaseError &&
    preview.error.walk((e) => e instanceof ContractFunctionRevertedError) instanceof ContractFunctionRevertedError;

  return (
    <div className="mt-6 border-t border-rule pt-4">
      <button type="button" className="btn" disabled={!client || preview.isPending} onClick={() => preview.mutate()}>
        {preview.isPending ? "Çekim deneniyor…" : "%10 çekimi önizle"}
      </button>
      <p className="mt-2 text-[0.8125rem] text-dim">
        Pozisyon sahibinin hesabından kalan likiditenin onda birini çekmeyi Fuji’de simüle eder. Cüzdan veya imza gerekmez.
      </p>
      <div aria-live="polite" className="mt-2 text-[0.875rem] text-paper">
        {result?.kind === "passed" && (
          <p>
            Çekim simülasyonu geçti. Blok {result.block.toLocaleString("tr-TR")} · {result.isProtected ? "koruma devrede" : "açık seans"}.
            {" "}Pozisyon sahibinin adresi <AddressLink address={result.owner} />.
            {" "}Deneme {result.amount.toLocaleString("tr-TR")} likidite birimiyle yapıldı. Token aktarılmadı.
          </p>
        )}
        {result?.kind === "too-small" && <p>Bu pozisyonda %10 çekim için yeterli likidite kalmamış.</p>}
        {result?.kind === "different-pool" && <p>Bu pozisyon başka bir havuza ait. Demo havuzunun kaydını kontrol edin.</p>}
        {preview.isError && <p>{reverted
          ? "Pozisyon okunurken veya çekim denenirken sözleşme çağrısı geri döndü."
          : "Fuji verisi alınamadı. Yeniden deneyin."}</p>}
      </div>
    </div>
  );
}
