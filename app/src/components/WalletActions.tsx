"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BaseError, parseEventLogs, UserRejectedRequestError, type Hex } from "viem";
import {
  useAccount,
  useConnect,
  useDisconnect,
  usePublicClient,
  useReadContracts,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import { chain, erc20Abi, fuji, pool, poolManagerAbi, swapRouterAbi } from "@/config/contracts";
import { fmtFee, fmtToken, shortHex } from "@/lib/format";
import { quoteExactIn, refusalOf, type Refusal } from "@/lib/quote";
import { RefusalNote } from "./Refusal";
import { SwapFields, useSwapForm } from "./SwapForm";
import { AddressLink, Disclosure, HookPending, StatusNote, TxLink } from "./ui";
import { WithdrawalPreview } from "./WithdrawalPreview";

const PRESETS = ["0,1", "0,5", "2"];
/** Accept up to 1% less than the fresh quote. */
const SLIPPAGE_BPS = 100n;

type Flow =
  | { step: "idle" }
  | { step: "quoting" | "approving" | "simulating" | "swapping" }
  | { step: "confirming"; hash: Hex }
  | { step: "done"; hash: Hex; feePips: number | null; amountOut: bigint | null; buySymbol: string }
  | { step: "refused"; refusal: Refusal }
  | { step: "error"; message: string };

const BUSY: Record<string, string> = {
  quoting: "Taze fiyat soruluyor…",
  approving: "Onay işlemi cüzdanda bekliyor…",
  simulating: "Takas deneniyor…",
  swapping: "Takas cüzdanda bekliyor…",
  confirming: "Zincirde onay bekleniyor…",
};

function messageOf(error: unknown): string {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) return "İşlem cüzdanda reddedildi.";
  }
  return "İşlem tamamlanamadı. Ağ bağlantınızı ve cüzdanınızı kontrol edip yeniden deneyin.";
}

function Swap() {
  const form = useSwapForm();
  const { address, chainId, isConnected } = useAccount();
  const { connectors, connect, isPending: isConnecting, error: connectError, variables: connecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const client = usePublicClient({ chainId: chain.id });
  const queryClient = useQueryClient();
  const { writeContractAsync } = useWriteContract();
  const [flow, setFlow] = useState<Flow>({ step: "idle" });

  const { usdc, eurc } = fuji.tokens;
  const router = fuji.organizer.swapRouter;

  const wallet = useReadContracts({
    allowFailure: false,
    contracts: [
      { address: usdc.address, abi: erc20Abi, functionName: "balanceOf", args: address ? [address] : undefined, chainId: chain.id },
      { address: eurc.address, abi: erc20Abi, functionName: "balanceOf", args: address ? [address] : undefined, chainId: chain.id },
      { address: usdc.address, abi: erc20Abi, functionName: "allowance", args: address ? [address, router] : undefined, chainId: chain.id },
      { address: eurc.address, abi: erc20Abi, functionName: "allowance", args: address ? [address, router] : undefined, chainId: chain.id },
    ],
    query: { enabled: Boolean(address), refetchInterval: 10_000 },
  });

  const balance = wallet.data ? (form.zeroForOne ? wallet.data[0] : wallet.data[1]) : undefined;
  const allowance = wallet.data ? (form.zeroForOne ? wallet.data[2] : wallet.data[3]) : undefined;
  const wrongChain = isConnected && chainId !== chain.id;
  const short = balance !== undefined && form.amountIn !== null && balance < form.amountIn;
  const busy = flow.step in BUSY;

  // EIP-6963 announces each installed wallet (Core, MetaMask) by name; fall back to the generic one.
  const named = connectors.filter((c) => c.id !== "injected");
  const offered = named.length > 0 ? named : connectors;

  async function swap() {
    if (!client || !pool || !address || form.amountIn === null) return;
    const { zeroForOne, amountIn, sell, buy } = form;
    try {
      setFlow({ step: "quoting" });
      const quote = await quoteExactIn(client, zeroForOne, amountIn);
      if (!quote.ok) return setFlow({ step: "refused", refusal: quote.refusal });

      if ((allowance ?? 0n) < amountIn) {
        setFlow({ step: "approving" });
        const approveHash = await writeContractAsync({
          address: sell.address,
          abi: erc20Abi,
          functionName: "approve",
          args: [router, amountIn],
          chainId: chain.id,
        });
        await client.waitForTransactionReceipt({ hash: approveHash });
      }

      setFlow({ step: "simulating" });
      const params = {
        key: pool.key,
        zeroForOne,
        amountIn,
        amountOutMinimum: (quote.amountOut * (10_000n - SLIPPAGE_BPS)) / 10_000n,
        recipient: address,
        deadline: BigInt(Math.floor(Date.now() / 1000) + 600),
        hookData: "0x" as Hex,
      };
      const call = {
        address: router,
        abi: swapRouterAbi,
        functionName: "exactInputSingle",
        args: [params],
      } as const;
      try {
        // A dry run first: a hook refusal comes back here with decodable revert data.
        await client.simulateContract({ ...call, account: address });
      } catch (error) {
        const refusal = refusalOf(error);
        if (refusal.kind === "other" && refusal.name === null) throw error;
        return setFlow({ step: "refused", refusal });
      }

      setFlow({ step: "swapping" });
      const hash = await writeContractAsync({ ...call, chainId: chain.id });
      setFlow({ step: "confirming", hash });
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        return setFlow({ step: "error", message: "İşlem zincirde geri döndü." });
      }
      const swapLog = parseEventLogs({ abi: poolManagerAbi, eventName: "Swap", logs: receipt.logs }).find(
        (log) => log.args.id.toLowerCase() === pool!.id.toLowerCase(),
      );
      const received = swapLog ? (zeroForOne ? swapLog.args.amount1 : swapLog.args.amount0) : null;
      setFlow({
        step: "done",
        hash,
        feePips: swapLog ? swapLog.args.fee : null,
        amountOut: received !== null && received > 0n ? received : null,
        buySymbol: buy.symbol,
      });
      void wallet.refetch();
      void queryClient.invalidateQueries();
    } catch (error) {
      setFlow({ step: "error", message: messageOf(error) });
    }
  }

  if (!isConnected || !address) {
    return (
      <div>
        <div className="flex flex-wrap gap-2.5">
          {offered.map((connector) => (
            <button
              key={connector.uid}
              type="button"
              className="btn btn-quiet"
              disabled={isConnecting}
              onClick={() => connect({ connector, chainId: chain.id })}
            >
              {isConnecting && connecting?.connector === connector
                ? "Bağlanıyor…"
                : connector.id === "injected"
                  ? "Cüzdan bağla"
                  : `${connector.name} ile bağlan`}
            </button>
          ))}
        </div>
        {connectError ? (
          <StatusNote tone="error" title="Bağlanılamadı." className="mt-4">
            <p className="text-[0.8125rem] leading-relaxed text-dim">
              Tarayıcıda Core ya da MetaMask eklentisinin kurulu ve açık olduğundan emin olun.
            </p>
          </StatusNote>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
        <p className="num text-[0.75rem] text-paper" title={address}>
          {shortHex(address, 8, 6)}
        </p>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => disconnect()}>
          Bağlantıyı kes
        </button>
      </div>

      {wrongChain ? (
        <div className="mt-4">
          <p className="text-[0.875rem] leading-relaxed text-paper">
            Cüzdanınız başka bir ağda. Takas için Avalanche Fuji&apos;ye geçin.
          </p>
          <button
            type="button"
            className="btn mt-3"
            disabled={isSwitching}
            onClick={() => switchChain({ chainId: chain.id })}
          >
            {isSwitching ? "Ağ değiştiriliyor…" : "Fuji'ye geç"}
          </button>
        </div>
      ) : (
        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void swap();
          }}
        >
          <dl className="num mb-5 grid grid-cols-2 gap-3 text-[0.75rem]">
            {[
              { token: usdc, value: wallet.data?.[0] },
              { token: eurc, value: wallet.data?.[1] },
            ].map(({ token, value }) => (
              <div key={token.symbol}>
                <dt className="text-faint">{token.symbol} bakiyesi</dt>
                <dd className="mt-0.5 text-[0.9375rem] text-paper">
                  {value === undefined ? "…" : fmtToken(value, token.decimals)}
                </dd>
              </div>
            ))}
          </dl>

          <SwapFields form={form} presets={PRESETS} />

          <button type="submit" className="btn mt-6 w-full" disabled={busy || form.amountIn === null || short}>
            {short
              ? "Bakiye yetersiz"
              : allowance !== undefined && form.amountIn !== null && allowance < form.amountIn
                ? "Onayla ve takas et"
                : "Takas et"}
          </button>
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">
            En az, taze fiyat teklifinin %1 altı kadar {form.buy.symbol} kabul edilir. Onay yalnızca
            girdiğiniz tutar kadardır.
          </p>
        </form>
      )}

      <div className="mt-4" aria-live="polite">
        {flow.step in BUSY ? <p className="num text-[0.8125rem] text-dim">{BUSY[flow.step]}</p> : null}
        {flow.step === "confirming" ? (
          <p className="mt-2">
            <TxLink hash={flow.hash} />
          </p>
        ) : null}
        {flow.step === "refused" ? <RefusalNote refusal={flow.refusal} /> : null}
        {flow.step === "error" ? <StatusNote tone="error" title={flow.message} /> : null}
        {flow.step === "done" ? (
          <StatusNote tone="ok" title="Takas zincire yazıldı">
            <dl className="num space-y-1.5 text-[0.75rem]">
              {flow.amountOut !== null ? (
                <div className="flex gap-2">
                  <dt className="text-faint">alınan</dt>
                  <dd className="text-paper">
                    {fmtToken(flow.amountOut)} {flow.buySymbol}
                  </dd>
                </div>
              ) : null}
              <div className="flex gap-2">
                <dt className="text-faint">LP ücreti</dt>
                <dd className="text-paper">
                  {flow.feePips !== null ? `${fmtFee(flow.feePips)} (Swap olayından)` : "olay bulunamadı"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-faint">işlem</dt>
                <dd>
                  <TxLink hash={flow.hash} />
                </dd>
              </div>
            </dl>
          </StatusNote>
        ) : null}
      </div>
    </div>
  );
}

/** Real swap through the organizers' router, and where liquidity removal is recorded. */
export function WalletActions() {
  const withdrawals = fuji.receipts.filter((receipt) => receipt.kind === "withdraw");
  // One amber action per section: the wallet-free withdrawal preview until a wallet is connected.
  const { isConnected } = useAccount();

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <article className="panel flex min-w-0 flex-col p-5 sm:p-6">
        <h3 className="text-[1.25rem] leading-tight font-semibold">Gerçek takas</h3>
        <p className="prose-tr mt-3 text-[0.9375rem]">
          Cüzdanınızla, organizatörün takas yönlendiricisi üzerinden zincirde gerçek bir takas
          gönderirsiniz; önce yönlendiriciye tutar kadar bir onay verilir.
        </p>
        <Disclosure className="mt-2">
          Onay, düz bir ERC-20 onayıdır (approve); Permit2 kullanılmaz.
        </Disclosure>
        <dl className="mt-5 space-y-1.5">
          <dt className="eyebrow">TAKAS YÖNLENDİRİCİSİ</dt>
          <dd>
            <AddressLink address={fuji.organizer.swapRouter} />
          </dd>
        </dl>
        <div className="mt-6">
          {pool ? <Swap /> : <HookPending>Kanca adresi yayımlandığında bu panel etkinleşir.</HookPending>}
        </div>
      </article>

      <article className="panel flex min-w-0 flex-col p-5 sm:p-6">
        <h3 className="text-[1.25rem] leading-tight font-semibold">Likidite çekme</h3>
        <p className="prose-tr mt-3 text-[0.9375rem]">
          Koruma devredeyken bile likidite çekilebilir: kancanın likidite çekme izinleri kapalıdır,
          bu yüzden bir LP&apos;nin çıkışını engelleyemez.
        </p>
        <dl className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <dt className="eyebrow">POZİSYON YÖNETİCİSİ</dt>
            <dd>
              <AddressLink address={fuji.organizer.positionManager} />
            </dd>
          </div>
          {fuji.pool.positionTokenId !== null ? (
            <div className="space-y-1.5">
              <dt className="eyebrow">DEMO POZİSYONU</dt>
              <dd className="num text-[0.8125rem] text-paper">token #{fuji.pool.positionTokenId.toString()}</dd>
            </div>
          ) : null}
        </dl>
        {pool && fuji.pool.positionTokenId !== null && (
          <WithdrawalPreview pool={pool} tokenId={fuji.pool.positionTokenId} primary={!isConnected} />
        )}
        <div className="mt-6">
          {!pool ? (
            <HookPending>Kanca adresi yayımlandığında bu panel etkinleşir.</HookPending>
          ) : withdrawals.length > 0 ? (
            <div>
              <h4 className="eyebrow">KAYITLI ÇEKİM İŞLEMİ</h4>
              <ul className="mt-2.5 space-y-2.5">
                {withdrawals.map((receipt) => (
                  <li key={receipt.txHash} className="space-y-1">
                    <p className="text-[0.8125rem] leading-snug text-dim">{receipt.what}</p>
                    <TxLink hash={receipt.txHash} />
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-[0.875rem] leading-relaxed text-dim">
              Kayıtlı bir likidite çekimi henüz eklenmedi.
            </p>
          )}
        </div>
      </article>

      <p className="text-[0.8125rem] leading-relaxed text-dim md:col-span-2">
        Desteklenen cüzdanlar: tarayıcı eklentisi olarak Core ve MetaMask. Ağ: Avalanche Fuji
        (zincir kimliği {fuji.chainId}).
      </p>
    </div>
  );
}
