import { fmtNumber, fmtPercent, fmtRate, fmtSigned } from "@/lib/format";
import { ratioAtTicks } from "@/lib/price";

/**
 * Everything is expressed in DISPLAY space (USD per EUR, rising to the right)
 * as tick offsets from the reference. Because display = 1 / pool, the hook's
 * `hi` sqrt price gives `lowerTicks` (about -band) and `lo` gives `upperTicks`
 * (about +band), and a pool-space deviation of +t is `ticks: -t` here.
 */
export type BandGaugeLive = {
  referenceUsdPerEur: number;
  lowerUsdPerEur: number;
  upperUsdPerEur: number;
  lowerTicks: number;
  upperTicks: number;
  /** `false` while the session is open: the band is drawn for orientation only. */
  enforced: boolean;
  /** Caption of the centre line, in capitals. */
  centerLabel: string;
  /** `null` while the pool price is not available. */
  pool: { usdPerEur: number; ticks: number } | null;
};

/** The band takes the middle three quarters of the ruler, leaving room to show a price outside it. */
const BAND_SHARE = 0.75;
const MINOR_STEP = 5;
const MAJOR_STEP = 25;

export function BandGauge({
  bandTicks,
  live,
  hookDeployed,
  compact = false,
}: {
  bandTicks: number;
  live: BandGaugeLive | null;
  hookDeployed: boolean;
  /** Only the ruler, for a small card: no edge values and no caption. */
  compact?: boolean;
}) {
  const span = bandTicks / BAND_SHARE;
  const pct = (ticks: number) => 50 + (Math.max(-span, Math.min(span, ticks)) / span) * 50;

  const marks: number[] = [];
  for (let t = -Math.floor(span / MINOR_STEP) * MINOR_STEP; t <= span; t += MINOR_STEP) marks.push(t);

  const lower = live ? live.lowerTicks : -bandTicks;
  const upper = live ? live.upperTicks : bandTicks;
  const pool = live?.pool ?? null;
  const outside = pool ? pool.ticks < lower || pool.ticks > upper : false;
  const offScale = pool ? Math.abs(pool.ticks) > span : false;

  const summary = !live
    ? hookDeployed
      ? `Bant göstergesi: referansın iki yanında ${bandTicks} tick. Fiyatlar okunuyor.`
      : `Bant göstergesi: referansın iki yanında ${bandTicks} tick. Kanca henüz deploy edilmedi; fiyat gösterilmiyor.`
    : pool
      ? `Bant göstergesi: havuz fiyatı referanstan ${fmtSigned(pool.ticks, 1)} tick uzakta, bandın ${outside ? "dışında" : "içinde"}.`
      : "Bant göstergesi: havuz fiyatı okunamadı.";

  return (
    <div>
      <div className="gauge" role="img" aria-label={summary}>
        <div
          className="gauge-band"
          data-live={live?.enforced ? "true" : "false"}
          style={{ left: `${pct(lower)}%`, width: `${pct(upper) - pct(lower)}%` }}
        />
        <div className="gauge-axis" />
        {marks.map((t) => (
          <div
            key={t}
            className="gauge-mark"
            data-major={t % MAJOR_STEP === 0 ? "true" : "false"}
            style={{ left: `${pct(t)}%` }}
          />
        ))}
        {marks
          .filter((t) => t % MAJOR_STEP === 0 && Math.abs(t) <= bandTicks)
          .map((t) => (
            <span key={t} className="gauge-label num" style={{ left: `${pct(t)}%` }}>
              {t === 0 ? "0" : fmtSigned(t, 0)}
            </span>
          ))}
        <div className="gauge-ref" data-live={live ? "true" : "false"} />
        {pool ? <div className="gauge-dot" style={{ left: `${pct(pool.ticks)}%` }} /> : null}
      </div>

      {compact ? null : (
        <>
      <dl className="mt-3 grid grid-cols-3 gap-3">
        <div>
          <dt className="eyebrow">ALT KENAR</dt>
          <dd className="num mt-1 text-[0.8125rem] text-paper">
            {live ? fmtRate(live.lowerUsdPerEur) : "—"}
          </dd>
        </div>
        <div className="text-center">
          <dt className="eyebrow">{live ? live.centerLabel : "REFERANS"}</dt>
          <dd className="num mt-1 text-[0.8125rem] text-paper">
            {live ? fmtRate(live.referenceUsdPerEur) : "—"}
          </dd>
        </div>
        <div className="text-right">
          <dt className="eyebrow">ÜST KENAR</dt>
          <dd className="num mt-1 text-[0.8125rem] text-paper">
            {live ? fmtRate(live.upperUsdPerEur) : "—"}
          </dd>
        </div>
      </dl>

      <p className="mt-4 text-[0.8125rem] leading-relaxed text-dim">
        Cetvel USD/EUR yönünde, tick cinsinden çizilir: ortadaki çizgi {live && !live.enforced ? "son Chainlink turu" : "referans"}, iki dikey kenar
        bandın sınırı ({bandTicks} tick, yaklaşık ±{fmtPercent(ratioAtTicks(bandTicks) - 1, 2)}).
        {pool
          ? offScale
            ? ` Havuz fiyatı cetvelin dışında: orta çizgiden ${fmtNumber(Math.abs(pool.ticks), 1)} tick uzakta.`
            : live && !live.enforced
              ? " Nokta havuzun şu anki fiyatıdır. Seans açıkken bant uygulanmaz; kenarlar yalnızca yön göstermek içindir."
              : " Nokta havuzun şu anki fiyatıdır."
          : " Havuz fiyatı bu cetvelin üzerinde bir nokta olarak gösterilir."}
      </p>
        </>
      )}
    </div>
  );
}
