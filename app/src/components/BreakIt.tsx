"use client";

import { useRef, useState } from "react";
import { formatUnits } from "viem";
import { usePublicClient } from "wagmi";
import { chain, fuji, pool } from "@/config/contracts";
import { useBoard, type Board } from "@/hooks/useBoard";
import { fmtRate, fmtSigned, fmtToken } from "@/lib/format";
import {
  estimateAmountToBandEdge,
  estimateEndSqrtX96,
  isDirectionBlockedByBand,
  ticksBetween,
  usdPerEurFromSqrtX96,
} from "@/lib/price";
import { largestPassing, quoteExactIn, type LargestPassingResult, type Quote } from "@/lib/quote";
import { RefusalNote } from "./Refusal";
import { SwapFields, useSwapForm } from "./SwapForm";
import { Disclosure, HookPending, StatusNote } from "./ui";

const PRESETS = ["0,5", "2", "10"];
const SEARCH_CALLS = 12;

/** The search can fail on the network after the refusal itself was read; the refusal still stands. */
type SearchOutcome = LargestPassingResult | { status: "search-failed" };

type Preview =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "failed"; zeroForOne: boolean; amountIn: bigint }
  | {
      state: "done";
      quote: Quote;
      zeroForOne: boolean;
      amountIn: bigint;
      /** `undefined` while the search runs. */
      largest?: SearchOutcome;
    };

/** A finished result is shown only while the form still holds the inputs it answers. */
function freshFor(preview: Preview, zeroForOne: boolean, amountIn: bigint | null): Preview {
  if (preview.state !== "done" && preview.state !== "failed") return preview;
  return preview.zeroForOne === zeroForOne && preview.amountIn === amountIn ? preview : { state: "idle" };
}

/** Format an exact token base-unit amount for the Turkish decimal input field without rounding up. */
function toInputAmount(amount: bigint, decimals: number): string {
  return formatUnits(amount, decimals).replace(".", ",");
}

function PreviewResult({
  preview,
  live,
  isOpen,
  onTryExactAmount,
}: {
  preview: Preview;
  live: Board["chain"];
  isOpen: boolean;
  onTryExactAmount: (zeroForOne: boolean, amountIn: bigint, decimals: number) => void;
}) {
  const { usdc, eurc } = fuji.tokens;

  if (preview.state === "idle") {
    return (
      <>
        <p className="text-[0.875rem] leading-relaxed text-dim">
          Bir tutar girip Önizle&apos;ye basın. Cüzdan, bakiye ya da onay gerekmez.
        </p>
        <Disclosure className="mt-2">
          Soru, organizatörün V4Quoter sözleşmesine salt okunur bir çağrıyla (eth_call) gider;
          hiçbir işlem gönderilmez.
        </Disclosure>
      </>
    );
  }
  if (preview.state === "loading") return <p className="num text-[0.8125rem] text-dim">Soruluyor…</p>;
  if (preview.state === "failed") {
    return (
      <StatusNote tone="error" title="Fuji RPC ucuna ulaşılamadı.">
        <p className="text-[0.875rem] leading-relaxed text-dim">
          Bu bir ret değildir; birazdan yeniden deneyin.
        </p>
      </StatusNote>
    );
  }

  const sell = preview.zeroForOne ? usdc : eurc;
  const buy = preview.zeroForOne ? eurc : usdc;
  const { quote } = preview;

  if (!quote.ok) {
    const largest = preview.largest;
    return (
      <div>
        <RefusalNote refusal={quote.refusal} />
        {quote.refusal.kind === "not-enough-liquidity" ? (
          <div className="mt-4">
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => onTryExactAmount(preview.zeroForOne, 2_000_000n, sell.decimals)}
            >
              2 {sell.symbol} ile bandı dene
            </button>
          </div>
        ) : null}
        {quote.refusal.kind === "outside-band" ? (
          <div className="mt-4 border-t border-rule pt-4">
            <h4 className="eyebrow">AYNI YÖNDE GEÇEN EN BÜYÜK TUTAR</h4>
            {largest === undefined ? (
              <p className="num mt-2 text-[0.8125rem] text-dim">
                Aranıyor… (en çok {SEARCH_CALLS} sorgu)
              </p>
            ) : largest.status === "search-failed" ? (
              <p className="mt-2 text-[0.875rem] leading-relaxed text-dim">
                Ağ hatası yüzünden arama yarıda kaldı. Yukarıdaki ret geçerlidir; birazdan yeniden
                önizleyin.
              </p>
            ) : largest.status === "none-in-direction" ? (
              <p className="mt-2 text-[0.875rem] leading-relaxed text-paper">
                Havuz zaten bu kenarda ya da dışında; bu yöndeki hiçbir takas fiyatı banda veya
                referansa yaklaştıramaz.
              </p>
            ) : largest.status === "not-found-in-budget" ? (
              <p className="mt-2 text-[0.875rem] leading-relaxed text-dim">
                Denenen tutarlar için geçerli teklif bulunamadı ({largest.calls} çağrı; en küçük
                denenen{" "}
                <span className="num text-paper">
                  {fmtToken(largest.smallestTried, sell.decimals)} {sell.symbol}
                </span>
                ). Daha küçük bir tutarla yeniden deneyin.
              </p>
            ) : (
              <>
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
                  <p className="num text-[1.25rem] leading-tight text-paper">
                    ≈ {fmtToken(largest.amountIn, sell.decimals)}{" "}
                    <span className="text-[0.75rem] text-dim">{sell.symbol}</span>
                  </p>
                  <button
                    type="button"
                    className="btn btn-quiet btn-sm"
                    onClick={() => onTryExactAmount(preview.zeroForOne, largest.amountIn, sell.decimals)}
                  >
                    Bu tutarı önizle
                  </button>
                </div>
                  <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-dim">
                    Karşılığı {fmtToken(largest.amountOut, buy.decimals)} {buy.symbol}.{" "}
                    {fmtToken(largest.amountIn, sell.decimals) === fmtToken(largest.upperBound, sell.decimals) ? (
                      <>{largest.calls} önizleme sorgusuyla bulundu; gerçek sınır bu değerin hemen üstündedir.</>
                    ) : (
                      <>
                        {largest.calls} önizleme sorgusuyla bulundu; gerçek sınır bu tutarla{" "}
                        <span className="num text-paper">
                          {fmtToken(largest.upperBound, sell.decimals)} {sell.symbol}
                        </span>{" "}
                        arasındadır.
                      </>
                    )}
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
    <StatusNote tone="ok" title="Takas geçer">
      <p className="num text-[1.5rem] leading-tight text-paper">
        {fmtToken(quote.amountOut, buy.decimals)} <span className="text-[0.75rem] text-dim">{buy.symbol}</span>
      </p>
      <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-dim">
        {fmtToken(quote.amountIn, sell.decimals)} {sell.symbol} karşılığında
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
    </StatusNote>
  );
}

/** "Try to break it": preview a swap through the V4Quoter and explain a refusal. */
export function BreakIt() {
  const form = useSwapForm();
  const board = useBoard();
  const client = usePublicClient({ chainId: chain.id });
  const [preview, setPreview] = useState<Preview>({ state: "idle" });
  const request = useRef(0);
  const previewButton = useRef<HTMLButtonElement>(null);
  const loading = preview.state === "loading";

  const live = board.chain;
  const isOpen = live?.reference.state === "none";
  const shown = freshFor(preview, form.zeroForOne, form.amountIn);

  async function run(override?: { zeroForOne: boolean; amountIn: bigint }) {
    const zeroForOne = override ? override.zeroForOne : form.zeroForOne;
    const amountIn = override ? override.amountIn : form.amountIn;
    if (!client || !pool || amountIn === null) return;

    const id = ++request.current;
    setPreview({ state: "loading" });
    try {
      const quote = await quoteExactIn(client, zeroForOne, amountIn);
      if (request.current !== id) return;
      setPreview({ state: "done", quote, zeroForOne, amountIn });
      if (!quote.ok && quote.refusal.kind === "outside-band") {
        const directionImpossible = isDirectionBlockedByBand(
          quote.refusal.startPrice,
          quote.refusal.lo,
          quote.refusal.hi,
          zeroForOne,
        );
        // Compute a single-range analytical hint using the refusal's own exact band edges when liquidity is known.
        const hint =
          !directionImpossible && live?.pool && live.pool.liquidity !== null && live.feePips !== null
            ? estimateAmountToBandEdge(
                quote.refusal.startPrice,
                live.pool.liquidity,
                zeroForOne,
                quote.refusal.lo,
                quote.refusal.hi,
                live.feePips,
              )
            : null;
        // A network error here must not replace the refusal already on screen.
        let largest: SearchOutcome;
        try {
          largest = await largestPassing(client, zeroForOne, amountIn, {
            maxCalls: SEARCH_CALLS,
            hint,
            directionImpossible,
          });
        } catch {
          largest = { status: "search-failed" };
        }
        if (request.current !== id) return;
        setPreview({ state: "done", quote, zeroForOne, amountIn, largest });
      }
    } catch {
      if (request.current === id) setPreview({ state: "failed", zeroForOne, amountIn });
    }
  }

  function handleTryExactAmount(zeroForOne: boolean, amountIn: bigint, decimals: number) {
    form.setZeroForOne(zeroForOne);
    form.setAmount(toInputAmount(amountIn, decimals));
    // The clicked button leaves with the old result; keep the keyboard on the form.
    previewButton.current?.focus();
    void run({ zeroForOne, amountIn });
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <form
        className="panel min-w-0 p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!loading) void run();
        }}
      >
        <SwapFields form={form} presets={PRESETS} />
        <button
          ref={previewButton}
          type="submit"
          className="btn mt-6 w-full"
          disabled={!pool || form.amountIn === null}
          aria-disabled={loading}
          aria-busy={loading}
        >
          {loading ? "Önizleniyor…" : "Önizle"}
        </button>
        <p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">
          {form.sell.symbol} satıp {form.buy.symbol} alırsınız. Önizleme hiçbir işlem göndermez.
          {live?.pool?.liquidity ? " Havuz küçük bir demo havuzudur; birkaç birimlik tutar bandı zorlamaya yeter." : ""}
        </p>
      </form>

      <div className="panel flex min-w-0 flex-col p-5 sm:p-6">
        <h3 className="eyebrow">ÖNİZLEME</h3>
        <div className="mt-2.5" aria-live="polite" aria-busy={loading}>
          {pool ? (
            <PreviewResult
              preview={shown}
              live={live}
              isOpen={isOpen}
              onTryExactAmount={handleTryExactAmount}
            />
          ) : (
            <HookPending>
              Kanca yayımlandığında bu panel, organizatörün V4Quoter sözleşmesine eth_call ile sorar.
            </HookPending>
          )}
        </div>
        <ol className="mt-6 space-y-3 border-t border-rule pt-5 text-[0.875rem] leading-relaxed text-dim">
          <li className="flex gap-3">
            <span className="num text-[0.75rem] text-faint">1</span>
            Korumadayken takas bandın içinde bitiyorsa geçer.
          </li>
          <li className="flex gap-3">
            <span className="num text-[0.75rem] text-faint">2</span>
            Bandın dışında başlayan takas, aynı tarafta kalıp referansa kesinlikle yaklaşarak
            bitiyorsa geçer.
          </li>
          <li className="flex gap-3">
            <span className="num text-[0.75rem] text-faint">3</span>
            Diğer her takası kanca geri çevirir; havuz fiyatı değişmez.
          </li>
        </ol>
      </div>
    </div>
  );
}
