import { fmtNumber, fmtRate } from "@/lib/format";
import { ticksBetween, usdPerEurFromSqrtX96 } from "@/lib/price";
import type { Refusal } from "@/lib/quote";

/** A hook or pool refusal, explained in Turkish with the numbers it carries. */
export function RefusalNote({ refusal }: { refusal: Refusal }) {
  if (refusal.kind === "outside-band") {
    // Display space is USD per EUR = 1 / pool price, so the hook's `hi` is the lower edge.
    const start = usdPerEurFromSqrtX96(refusal.startPrice);
    const end = usdPerEurFromSqrtX96(refusal.endPrice);
    const lower = usdPerEurFromSqrtX96(refusal.hi);
    const upper = usdPerEurFromSqrtX96(refusal.lo);
    const below = end < lower;
    const edge = below ? lower : upper;
    const startedOutside = start < lower || start > upper;

    return (
      <div>
        <p className="num text-[0.8125rem] text-lamp">Kanca reddetti: OutsideBand</p>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-paper">
          Bu takas havuz fiyatını {fmtRate(start)} USD/EUR&apos;dan {fmtRate(end)} USD/EUR&apos;a
          taşıyacaktı. Bandın {below ? "alt" : "üst"} kenarı {fmtRate(edge)}; bitiş fiyatı kenarın{" "}
          {fmtNumber(Math.abs(ticksBetween(end, edge)), 1)} tick dışında kalıyor
          {startedOutside ? " ve takas, bandın dışındaki başlangıç fiyatını referansa yaklaştırmıyor" : ""}.
          Takas geri alınır; havuz fiyatı değişmez.
        </p>
        <dl className="num mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[0.75rem]">
          {[
            { label: "başlangıç", value: start },
            { label: "bitiş", value: end },
            { label: "alt kenar", value: lower },
            { label: "üst kenar", value: upper },
          ].map(({ label, value }) => (
            <div key={label}>
              <dt className="text-faint">{label}</dt>
              <dd className="text-paper">{fmtRate(value)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[0.75rem] leading-relaxed text-faint">
          Hata üç katmandan çözüldü: V4Quoter&apos;ın UnexpectedRevertBytes sarmalı, PoolManager&apos;ın
          WrappedError sarmalı ve kancanın OutsideBand hatası.
        </p>
      </div>
    );
  }

  const text =
    refusal.kind === "reference-unavailable"
      ? "Kanca reddetti: ReferenceUnavailable. Bu kapanış için uygun bir Chainlink turu bulunamadı; referans olmadan takaslar durur, likidite çekme açık kalır."
      : refusal.kind === "not-enough-liquidity"
        ? "Havuzda bu tutarı karşılayacak likidite yok. Bu bir bant reddi değildir; daha küçük bir tutar deneyin."
        : refusal.name
          ? `Çağrı geri döndü: ${refusal.name}.`
          : "Çağrı geri döndü; neden çözülemedi.";

  return <p className="text-[0.9375rem] leading-relaxed text-paper">{text}</p>;
}
