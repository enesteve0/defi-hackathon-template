"use client";

import { useId, useState } from "react";
import { fuji, pool } from "@/config/contracts";
import { fmtNumber } from "@/lib/format";
import { HookPending } from "./ui";

const PRESETS = [1_000, 100_000, 5_000_000];

/** Digits with at most one decimal comma and six decimals (both tokens have 6). */
function cleanAmount(input: string): string {
  const normalised = input.replace(/\./g, ",").replace(/[^\d,]/g, "");
  const [int, ...rest] = normalised.split(",");
  if (rest.length === 0) return int;
  return `${int},${rest.join("").slice(0, 6)}`;
}

/**
 * "Try to break it": pick a direction and a size, then preview the swap.
 * Slice 1 ships the form; the preview needs the pool key, which needs the hook.
 */
export function BreakIt() {
  const amountId = useId();
  // zeroForOne = true sells USDC (currency0) for EURC (currency1).
  const [zeroForOne, setZeroForOne] = useState(true);
  const [amount, setAmount] = useState("");

  const { usdc, eurc } = fuji.tokens;
  const sell = zeroForOne ? usdc : eurc;
  const buy = zeroForOne ? eurc : usdc;
  const hasAmount = Number(amount.replace(",", ".")) > 0;

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <form className="panel p-5 sm:p-6" onSubmit={(event) => event.preventDefault()}>
        <fieldset>
          <legend className="eyebrow">YÖN</legend>
          <div className="seg num mt-2.5 text-[0.8125rem]">
            <button type="button" aria-pressed={zeroForOne} onClick={() => setZeroForOne(true)}>
              {usdc.symbol} → {eurc.symbol}
            </button>
            <button type="button" aria-pressed={!zeroForOne} onClick={() => setZeroForOne(false)}>
              {eurc.symbol} → {usdc.symbol}
            </button>
          </div>
        </fieldset>

        <label htmlFor={amountId} className="eyebrow mt-6 block">
          SATILACAK TUTAR
        </label>
        <div className="field mt-2.5">
          <input
            id={amountId}
            className="num"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder="0"
            value={amount}
            onChange={(event) => setAmount(cleanAmount(event.target.value))}
          />
          <span className="num text-[0.8125rem] text-dim">{sell.symbol}</span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {PRESETS.map((preset) => (
            <button key={preset} type="button" className="chip num" onClick={() => setAmount(String(preset))}>
              {fmtNumber(preset)}
            </button>
          ))}
        </div>

        <button type="submit" className="btn mt-6 w-full" disabled={!pool || !hasAmount}>
          Önizle
        </button>
        <p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">
          {sell.symbol} satıp {buy.symbol} alırsınız. Önizleme hiçbir işlem göndermez.
        </p>
      </form>

      <div className="panel flex flex-col p-5 sm:p-6">
        <h3 className="eyebrow">ÖNİZLEME</h3>
        <div className="mt-2.5">
          {pool ? (
            <p className="text-[0.875rem] leading-relaxed text-dim">
              Kanca deploy edildi; canlı önizleme bu panele henüz bağlanmadı.
            </p>
          ) : (
            <HookPending>
              Kanca yayımlandığında bu panel, organizatörün V4Quoter sözleşmesine eth_call ile sorar:
              takas geçiyorsa alacağınız tutarı, kanca reddediyorsa nedenini rakamlarıyla gösterir.
              Cüzdan, bakiye ya da onay gerekmez.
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
