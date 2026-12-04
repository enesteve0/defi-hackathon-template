"use client";

import { useRef, useState } from "react";
import { usePublicClient } from "wagmi";
import { chain, fuji, pool } from "@/config/contracts";
import { useBoard } from "@/hooks/useBoard";
import { fmtRate, fmtSigned, fmtToken } from "@/lib/format";
import { estimateEndSqrtX96, ticksBetween, usdPerEurFromSqrtX96 } from "@/lib/price";
import { largestPassing, quoteExactIn, type Quote } from "@/lib/quote";
import { RefusalNote } from "./Refusal";
import { SwapFields, useSwapForm } from "./SwapForm";
import { HookPending } from "./ui";

const PRESETS = ["0,5", "2", "10"];
const SEARCH_CALLS = 12;

type Preview =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "failed" }
  | {
      state: "done";
      quote: Quote;
      zeroForOne: boolean;
      /** `undefined` while the bisection runs, `null` when no size passes. */
      largest?: { amountIn: bigint; amountOut: bigint } | null;
    };

/** "Try to break it": preview a swap through the V4Quoter and explain a refusal. */
export function BreakIt() {
  const form = useSwapForm();
  const board = useBoard();
  const client = usePublicClient({ chainId: chain.id });
  const [preview, setPreview] = useState<Preview>({ state: "idle" });
  const request = useRef(0);

  const { usdc, eurc } = fuji.tokens;
  const live = board.chain;
  const isOpen = live?.reference.state === "none";

  async function run() {
    if (!client || !pool || form.amountIn === null) return;
    const id = ++request.current;
    const { zeroForOne, amountIn } = form;
    setPreview({ state: "loading" });
    try {
      const quote = await quoteExactIn(client, zeroForOne, amountIn);
      if (request.current !== id) return;
      setPreview({ state: "done", quote, zeroForOne });
      if (!quote.ok && quote.refusal.kind === "outside-band") {
        const largest = await largestPassing(client, zeroForOne, amountIn, SEARCH_CALLS);
        if (request.current !== id) return;
        setPreview({ state: "done", quote, zeroForOne, largest });
      }
    } catch {
      if (request.current === id) setPreview({ state: "failed" });
    }
  }

  function renderResult() {
    if (preview.state === "idle") {
      return (
        <p className="text-[0.875rem] leading-relaxed text-dim">
          Bir tutar girip Önizle&apos;ye basın. Soru, organizatörün V4Quoter sözleşmesine eth_call ile
          gider; cüzdan, bakiye ya da onay gerekmez.
        </p>
      );
    }
    if (preview.state === "loading") return <p className="num text-[0.8125rem] text-dim">Soruluyor…</p>;
    if (preview.state === "failed") {
      return (
        <p className="text-[0.9375rem] leading-relaxed text-paper">
          Fuji RPC ucuna ulaşılamadı. Bu bir ret değildir; birazdan yeniden deneyin.
        </p>
      );
    }

    const sell = preview.zeroForOne ? usdc : eurc;
    const buy = preview.zeroForOne ? eurc : usdc;
    const { quote } = preview;

    if (!quote.ok) {
      return (
        <div>
          <RefusalNote refusal={quote.refusal} />
          {quote.refusal.kind === "outside-band" ? (
            <div className="mt-4 border-t border-rule pt-4">
              <h4 className="eyebrow">AYNI YÖNDE GEÇEN EN BÜYÜK TUTAR</h4>
              {preview.largest === undefined ? (
                <p className="num mt-2 text-[0.8125rem] text-dim">
                  Aranıyor… (en çok {SEARCH_CALLS} çağrı)
                </p>
              ) : preview.largest === null ? (
                <p className="mt-2 text-[0.875rem] leading-relaxed text-paper">
                  Bu yönde denenen hiçbir tutar geçmedi: bu yön fiyatı referanstan uzaklaştırıyor.
                </p>
              ) : (
                <>
                  <p className="num mt-2 text-[1.25rem] leading-tight text-paper">
                    ≈ {fmtToken(preview.largest.amountIn)}{" "}
                    <span className="text-[0.75rem] text-dim">{sell.symbol}</span>
                  </p>
                  <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-dim">
                    Karşılığı {fmtToken(preview.largest.amountOut)} {buy.symbol}. {SEARCH_CALLS} çağrılık
                    ikili aramayla bulundu; gerçek sınır bunun biraz üstünde olabilir.
                  </p>
                </>
              )}
            </div>
          ) : null}
        </div>
      );
    }

    // USD per EUR actually paid or received, fee included.
    const usdcSide = preview.zeroForOne ? quote.amountIn : quote.amountOut;
    const eurcSide = preview.zeroForOne ? quote.amountOut : quote.amountIn;
    const fill = eurcSide > 0n ? Number(usdcSide) / Number(eurcSide) : null;

    const ref = live?.reference;
    const enforced = ref && (ref.state === "frozen" || ref.state === "candidate") ? ref : null;
    const endSqrt =
      live?.pool && live.pool.liquidity !== null && live.feePips !== null
        ? estimateEndSqrtX96(live.pool.sqrtPriceX96, live.pool.liquidity, preview.zeroForOne, quote.amountIn, live.feePips)
        : null;
    const end = endSqrt ? usdPerEurFromSqrtX96(endSqrt) : null;

    return (
      <div>
        <p className="num text-[0.8125rem] text-paper">Takas geçer</p>
        <p className="num mt-2 text-[1.5rem] leading-tight text-paper">
          {fmtToken(quote.amountOut)} <span className="text-[0.75rem] text-dim">{buy.symbol}</span>
        </p>
        <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-dim">
          {fmtToken(quote.amountIn)} {sell.symbol} karşılığında
          {fill !== null ? `; ücret dahil gerçekleşme fiyatı ${fmtRate(fill)} USD/EUR` : ""}.
        </p>
        {end !== null ? (
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">
            Takas sonrası tahmini havuz fiyatı{" "}
            <span className="num text-paper">{fmtRate(end)}</span> USD/EUR
            {enforced ? (
              <>
                : referanstan{" "}
                <span className="num text-paper">{fmtSigned(ticksBetween(end, enforced.usdPerEur), 1)} tick</span>,
                bandın {end >= enforced.lowerUsdPerEur && end <= enforced.upperUsdPerEur ? "içinde" : "dışında ama referansa daha yakın"}
              </>
            ) : null}
            . Bu bir tahmindir: tek likidite aralığı varsayılarak hesaplandı.
          </p>
        ) : null}
        {isOpen ? (
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">
            Seans şu an açık: bant uygulanmadığı için hiçbir tutar banttan dolayı reddedilmez. Reddi
            görmek için Cuma 22:00 UTC&apos;den sonra deneyin.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <form
        className="panel min-w-0 p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          void run();
        }}
      >
        <SwapFields form={form} presets={PRESETS} />
        <button
          type="submit"
          className="btn mt-6 w-full"
          disabled={!pool || form.amountIn === null || preview.state === "loading"}
        >
          Önizle
        </button>
        <p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">
          {form.sell.symbol} satıp {form.buy.symbol} alırsınız. Önizleme hiçbir işlem göndermez.
          {live?.pool?.liquidity ? " Havuz küçük bir demo havuzudur; birkaç birimlik tutar bandı zorlamaya yeter." : ""}
        </p>
      </form>

      <div className="panel flex min-w-0 flex-col p-5 sm:p-6">
        <h3 className="eyebrow">ÖNİZLEME</h3>
        <div className="mt-2.5" aria-live="polite">
          {pool ? (
            renderResult()
          ) : (
            <HookPending>
              Kanca yayımlandığında bu panel, organizatörün V4Quoter sözleşmesine eth_call ile sorar.
            </HookPending>
          )}
        </div>
        <ol className="mt-6 space-y-3 border-t border-rule pt-5 text-[0.875rem] leading-relaxed text-dim">
          <li className="flex gap-3">
            <span className="num text-[0.75rem] text-lamp">1</span>
            Korumadayken takas bandın içinde bitiyorsa geçer.
          </li>
          <li className="flex gap-3">
            <span className="num text-[0.75rem] text-lamp">2</span>
            Bandın dışında başlayan takas, aynı tarafta kalıp referansa kesinlikle yaklaşarak
            bitiyorsa geçer.
          </li>
          <li className="flex gap-3">
            <span className="num text-[0.75rem] text-lamp">3</span>
            Diğer her takası kanca geri çevirir; havuz fiyatı değişmez.
          </li>
        </ol>
      </div>
    </div>
  );
}
