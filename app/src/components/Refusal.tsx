import { fmtNumber, fmtRate } from "@/lib/format";
import { ticksBetween, usdPerEurFromSqrtX96 } from "@/lib/price";
import type { Refusal } from "@/lib/quote";
import { StatusNote } from "./ui";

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
    const extremeEnd = !Number.isFinite(end) || end > 10_000 || end < 0.0001;
    // Outside on the same side as the end: the swap fails to bring the price closer.
    // Outside on the other side: the swap crosses the whole band and leaves it again.
    const startedSameSide = below ? start < lower : start > upper;
    const crossed = below ? start > upper : start < lower;

    return (
      <StatusNote
        tone="refused"
        title={
          <>
            Kanca reddetti: <span className="num">OutsideBand</span>
          </>
        }
      >
        <p className="text-[0.9375rem] leading-relaxed text-paper">
          {extremeEnd ? (
            <>
              Bu tutar havuzun aktif likidite aralığını tamamen aşarak fiyatı {fmtRate(start)}{" "}
              USD/EUR&apos;dan bandın {below ? "alt" : "üst"} kenarının ({fmtRate(edge)}) çok ötesine
              taşıyacaktı. Takas geri alınır; havuz fiyatı değişmez.
            </>
          ) : (
            <>
              Bu takas havuz fiyatını {fmtRate(start)} USD/EUR&apos;dan {fmtRate(end)} USD/EUR&apos;a
              taşıyacaktı. Bandın {below ? "alt" : "üst"} kenarı {fmtRate(edge)}; bitiş fiyatı kenarın{" "}
              {fmtNumber(Math.abs(ticksBetween(end, edge)), 1)} tick dışında kalıyor
              {startedSameSide
                ? "; takas, zaten bandın dışında olan fiyatı referansa yaklaştırmıyor"
                : crossed
                  ? "; takas bandın öbür yanından başlayıp bandı boydan boya geçiyor ve karşı kenardan dışarı çıkıyor"
                  : ""}
              . Takas geri alınır; havuz fiyatı değişmez.
            </>
          )}
        </p>
        <dl className="num mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[0.75rem]">
          {[
            { label: "başlangıç", value: fmtRate(start) },
            { label: "bitiş", value: extremeEnd ? (below ? "< 0,0001 (sınır dışı)" : "> 10.000 (sınır dışı)") : fmtRate(end) },
            { label: "alt kenar", value: fmtRate(lower) },
            { label: "üst kenar", value: fmtRate(upper) },
          ].map(({ label, value }) => (
            <div key={label}>
              <dt className="text-faint">{label}</dt>
              <dd className="text-paper">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[0.75rem] leading-relaxed text-faint">
          Rakamlar kancanın OutsideBand hatasından okundu; hata, PoolManager&apos;ın WrappedError
          sarmalının (önizlemede ayrıca V4Quoter&apos;ın UnexpectedRevertBytes sarmalının) içinden
          çözüldü.
        </p>
      </StatusNote>
    );
  }

  if (refusal.kind === "reference-unavailable") {
    return (
      <StatusNote
        tone="refused"
        title={
          <>
            Kanca reddetti: <span className="num">ReferenceUnavailable</span>
          </>
        }
      >
        <p className="text-[0.9375rem] leading-relaxed text-paper">
          Bu kapanış için uygun bir Chainlink turu bulunamadı; referans olmadan takaslar durur,
          likidite çekme açık kalır.
        </p>
      </StatusNote>
    );
  }

  if (refusal.kind === "not-enough-liquidity") {
    return (
      <StatusNote tone="info" title="Havuzda bu tutarı karşılayacak likidite yok.">
        <p className="text-[0.9375rem] leading-relaxed text-paper">
          Bu bir bant reddi değildir; daha küçük bir tutar deneyin.
        </p>
      </StatusNote>
    );
  }

  return (
    <StatusNote
      tone="error"
      title={
        refusal.name ? (
          <>
            Çağrı geri döndü: <span className="num">{refusal.name}</span>.
          </>
        ) : (
          "Çağrı geri döndü; neden çözülemedi."
        )
      }
    />
  );
}
