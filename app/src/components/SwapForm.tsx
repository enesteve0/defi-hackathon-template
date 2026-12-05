"use client";

import { useId, useState } from "react";
import { parseUnits } from "viem";
import { fuji, type Token } from "@/config/contracts";
import { ArrowRight } from "./icons";

/** Digits with at most one decimal comma and six decimals (both tokens have 6). */
function cleanAmount(input: string): string {
  const normalised = input.replace(/\./g, ",").replace(/[^\d,]/g, "");
  const [int, ...rest] = normalised.split(",");
  if (rest.length === 0) return int;
  return `${int},${rest.join("").slice(0, 6)}`;
}

export type SwapFormState = {
  /** `true` sells USDC (currency0) for EURC (currency1). */
  zeroForOne: boolean;
  setZeroForOne: (value: boolean) => void;
  amount: string;
  setAmount: (value: string) => void;
  sell: Token;
  buy: Token;
  /** The amount in token base units, or `null` when empty, zero or malformed. */
  amountIn: bigint | null;
};

export function useSwapForm(): SwapFormState {
  const [zeroForOne, setZeroForOne] = useState(true);
  const [amount, setAmountRaw] = useState("");
  const { usdc, eurc } = fuji.tokens;
  const sell = zeroForOne ? usdc : eurc;

  let amountIn: bigint | null = null;
  try {
    const parsed = parseUnits(amount.replace(",", ".") || "0", sell.decimals);
    amountIn = parsed > 0n ? parsed : null;
  } catch {
    amountIn = null;
  }

  return {
    zeroForOne,
    setZeroForOne,
    amount,
    setAmount: (value) => setAmountRaw(cleanAmount(value)),
    sell,
    buy: zeroForOne ? eurc : usdc,
    amountIn,
  };
}

/** Direction, amount and quick amounts. Shared by the preview and the real swap. */
export function SwapFields({ form, presets }: { form: SwapFormState; presets: string[] }) {
  const amountId = useId();
  const { usdc, eurc } = fuji.tokens;

  return (
    <>
      <fieldset>
        <legend className="eyebrow">YÖN</legend>
        <div className="seg num mt-2.5 text-[0.8125rem]">
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2"
            aria-pressed={form.zeroForOne}
            aria-label={`${usdc.symbol} sat, ${eurc.symbol} al`}
            onClick={() => form.setZeroForOne(true)}
          >
            {usdc.symbol} <ArrowRight className="size-3.5" /> {eurc.symbol}
          </button>
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2"
            aria-pressed={!form.zeroForOne}
            aria-label={`${eurc.symbol} sat, ${usdc.symbol} al`}
            onClick={() => form.setZeroForOne(false)}
          >
            {eurc.symbol} <ArrowRight className="size-3.5" /> {usdc.symbol}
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
          value={form.amount}
          onChange={(event) => form.setAmount(event.target.value)}
        />
        <span className="num text-[0.8125rem] text-dim">{form.sell.symbol}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {presets.map((preset) => (
          <button key={preset} type="button" className="chip num" onClick={() => form.setAmount(preset)}>
            {preset}
          </button>
        ))}
      </div>
    </>
  );
}
