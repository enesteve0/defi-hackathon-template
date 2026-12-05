"use client";

import { useMutation } from "@tanstack/react-query";
import { BaseError, ContractFunctionRevertedError, type PublicClient } from "viem";
import { usePublicClient } from "wagmi";
import { chain, fuji, hookAbi, poolIdOf, positionManagerAbi, type Pool } from "@/config/contracts";
import { demoWithdrawalPlan } from "@/lib/withdrawal";
import { AddressLink, StatusNote } from "./ui";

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

/**
 * `primary` makes this the section's amber action. It is, while no wallet is
 * connected: then it is the one thing a visitor can do here without a wallet.
 */
export function WithdrawalPreview({ pool, tokenId, primary }: { pool: Pool; tokenId: bigint; primary: boolean }) {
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
      <button
        type="button"
        className={primary ? "btn" : "btn btn-quiet"}
        disabled={!client}
        aria-disabled={preview.isPending}
        aria-busy={preview.isPending}
        onClick={() => {
          if (!preview.isPending) preview.mutate();
        }}
      >
        {preview.isPending ? "Çekim deneniyor…" : "%10 çekimi önizle"}
      </button>
      <p className="mt-2 text-[0.8125rem] text-dim">
        Pozisyon sahibinin hesabından kalan likiditenin onda birini çekmeyi Fuji’de simüle eder. Cüzdan veya imza gerekmez.
      </p>
      <div aria-live="polite" aria-busy={preview.isPending} className="mt-3 text-[0.875rem] text-paper">
        {result?.kind === "passed" && (
          <StatusNote
            tone="ok"
            title={
              <>
                Çekim simülasyonu geçti. Blok {result.block.toLocaleString("tr-TR")} ·{" "}
                {result.isProtected ? "koruma devrede" : "açık seans"}.
              </>
            }
          >
            <p className="text-[0.875rem] leading-relaxed text-dim">
              Pozisyon sahibinin adresi <AddressLink address={result.owner} />. Deneme{" "}
              {result.amount.toLocaleString("tr-TR")} likidite birimiyle yapıldı. Token aktarılmadı.
            </p>
          </StatusNote>
        )}
        {result?.kind === "too-small" && (
          <StatusNote tone="info" title="Bu pozisyonda %10 çekim için yeterli likidite kalmamış." />
        )}
        {result?.kind === "different-pool" && (
          <StatusNote tone="error" title="Bu pozisyon başka bir havuza ait.">
            <p className="text-[0.875rem] leading-relaxed text-dim">Demo havuzunun kaydını kontrol edin.</p>
          </StatusNote>
        )}
        {preview.isError && (
          <StatusNote
            tone="error"
            title={
              reverted
                ? "Pozisyon okunurken veya çekim denenirken sözleşme çağrısı geri döndü."
                : "Fuji verisi alınamadı. Yeniden deneyin."
            }
          />
        )}
      </div>
    </div>
  );
}
