"use client";

import type { ReactNode } from "react";
import { fuji, pool } from "@/config/contracts";
import { useBoard, type Board, type BoardPhase } from "@/hooks/useBoard";
import {
  fmtAgo,
  fmtFee,
  fmtLocalShort,
  fmtRate,
  fmtSigned,
  fmtUtcFull,
  fmtUtcShort,
  splitDuration,
} from "@/lib/format";
import { aggregatorRound, ratioAtTicks, roundPhase, ticksBetween, usdPerEurFromAnswer } from "@/lib/price";
import { publishedBeforeClose } from "@/lib/session";
import { BandGauge, type BandGaugeLive } from "./BandGauge";
import { HookPending, StatusNote } from "./ui";

const FEE_OPEN = fmtFee(fuji.session.feeOpen);
const FEE_PROTECTED = fmtFee(fuji.session.feeProtected);

const PHASE: Record<BoardPhase, { word: string; lit: boolean; text: string }> = {
  loading: {
    word: "OKUNUYOR",
    lit: false,
    text: "Takvim ve Chainlink turu okunuyor.",
  },
  closed: {
    word: "KORUMALI",
    lit: true,
    text: `FX piyasası kapalı. Her takas bandın içinde bitmeli ya da dışarıda başlıyorsa aynı tarafta referansa kesinlikle yaklaşmalıdır; LP ücreti ${FEE_PROTECTED}.`,
  },
  "awaiting-oracle": {
    word: "KORUMALI",
    lit: true,
    text: "Planlı açılış saati geçti, fakat oracle o saatten sonra yeni bir tur yayımlamadı. Yeni tur gelene kadar koruma sürer.",
  },
  open: {
    word: "AÇIK",
    lit: false,
    text: `FX piyasası açık. Bant uygulanmaz; LP ücreti ${FEE_OPEN}.`,
  },
  unknown: {
    word: "BELİRSİZ",
    lit: false,
    text: "Planlı açılış saati geçti, ancak Chainlink turu okunamadı; seansın açılıp açılmadığı buradan doğrulanamıyor. Okuma yeniden deneniyor.",
  },
};

/** What the clock counts, per phase. `seconds: null` renders empty flaps. */
export function countdownOf({ now, calendar, phase }: Board): { label: string; seconds: number | null } {
  if (now === null || calendar === null) return { label: "GERİ SAYIM", seconds: null };
  switch (phase) {
    case "closed":
      return { label: "PLANLI AÇILIŞA KALAN", seconds: calendar.openTs - now };
    case "open":
      return { label: "PLANLI KAPANIŞA KALAN", seconds: calendar.nextCloseTs - now };
    case "awaiting-oracle":
    case "unknown":
      return { label: "PLANLI AÇILIŞTAN BERİ GEÇEN", seconds: now - calendar.openTs };
    case "loading":
      return { label: "GERİ SAYIM", seconds: null };
  }
}

/** The closure the board talks about: the current one, or the next one while open. */
function windowOf({ calendar, phase }: Board): { label: string; from: number; to: number } | null {
  if (calendar === null || phase === "loading") return null;
  if (phase === "open") {
    return {
      label: "SIRADAKİ KAPALI PENCERE",
      from: calendar.nextCloseTs,
      to: calendar.nextCloseTs + fuji.session.closureLength,
    };
  }
  return { label: "BU KAPALI PENCERE", from: calendar.closeTs, to: calendar.openTs };
}

/** Why the feed's latest round is, or is not, the reference. It is never assumed to be. */
function latestRoundNote({ calendar, phase, oracle, chain }: Board): string | null {
  const round = oracle.round;
  if (!round || calendar === null) return null;
  if (round.answer <= 0n) return "Bu turun değeri pozitif değil; referans olamaz ve seansı açamaz.";
  const frozenRef = chain?.reference.state === "frozen" ? chain.reference : null;
  switch (phase) {
    case "closed":
      if (frozenRef) {
        return frozenRef.roundId === round.roundId
          ? "Kapanıştan önce yayımlandı ve bu kapanışın referansı olarak zincirde donduruldu."
          : "Kapanıştan sonra yayımlandı; zincirde dondurulmuş referansı değiştirmez.";
      }
      if (!publishedBeforeClose(round, calendar.closeTs)) {
        return "Kapanıştan sonra yayımlandı: referans bu tur değil, kapanıştan önce yayımlanan son turdur.";
      }
      // A candidate only when the hook says so (or before any hook exists); while
      // its reads fail the reference may well be frozen, so say nothing.
      return !chain || chain.reference.state === "candidate"
        ? "Kapanıştan önce yayımlandı ve daha yeni bir tur yok: şu an bu kapanışın referans adayı."
        : null;
    case "awaiting-oracle":
      return "Planlı açılıştan önce yayımlandı: seansı açmaya yetmez.";
    case "open":
      return "Piyasa açıkken referans yoktur. Sıradaki kapanışın referansı, Cuma 22:00 UTC'den önce yayımlanan son tur olacak.";
    default:
      return null;
  }
}

function Countdown({ seconds }: { seconds: number | null }) {
  const parts = seconds === null ? null : splitDuration(seconds);
  const flaps = [
    { unit: "GÜN", value: parts ? String(parts.days) : "–" },
    { unit: "SAAT", value: parts ? parts.hours : "––" },
    { unit: "DAKİKA", value: parts ? parts.minutes : "––" },
    { unit: "SANİYE", value: parts ? parts.seconds : "––" },
  ];
  const spoken = parts
    ? `${parts.days} gün ${Number(parts.hours)} saat ${Number(parts.minutes)} dakika`
    : "hesaplanıyor";

  return (
    <div role="timer" aria-label={spoken} className="flex gap-2 sm:gap-2.5">
      {flaps.map((flap) => (
        <div key={flap.unit} aria-hidden="true" className="text-center">
          <span className="flap num text-[clamp(1.875rem,8.4vw,3.25rem)] font-medium text-paper">
            {flap.value}
          </span>
          <span className="eyebrow mt-2 block">{flap.unit}</span>
        </div>
      ))}
    </div>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 px-5 py-5 sm:px-6 sm:py-6">
      <h3 className="eyebrow">{label}</h3>
      <div className="mt-3">{children}</div>
    </div>
  );
}

const Muted = ({ children }: { children: ReactNode }) => (
  <p className="text-[0.8125rem] leading-relaxed text-dim">{children}</p>
);

const Figure = ({ value, unit }: { value: string; unit: string }) => (
  <p className="num text-[1.625rem] leading-none font-medium text-paper">
    {value}
    <span className="ml-2 text-[0.75rem] font-normal text-dim">{unit}</span>
  </p>
);

type Live = NonNullable<Board["chain"]>;

/** What the pool price is measured against: the reference when protected, else the latest round. */
export function anchorOf(board: Board, live: Live): { usdPerEur: number; lower: number; upper: number; enforced: boolean } | null {
  const ref = live.reference;
  if (ref.state === "frozen" || ref.state === "candidate") {
    return { usdPerEur: ref.usdPerEur, lower: ref.lowerUsdPerEur, upper: ref.upperUsdPerEur, enforced: true };
  }
  if (ref.state === "none" && board.oracle.round && board.oracle.round.answer > 0n) {
    const usdPerEur = usdPerEurFromAnswer(board.oracle.round.answer, fuji.feed.decimals);
    const band = ratioAtTicks(fuji.session.bandTicks);
    return { usdPerEur, lower: usdPerEur / band, upper: usdPerEur * band, enforced: false };
  }
  return null;
}

export function gaugeOf(board: Board, live: Live): BandGaugeLive | null {
  const anchor = anchorOf(board, live);
  if (!anchor) return null;
  return {
    referenceUsdPerEur: anchor.usdPerEur,
    lowerUsdPerEur: anchor.lower,
    upperUsdPerEur: anchor.upper,
    lowerTicks: ticksBetween(anchor.lower, anchor.usdPerEur),
    upperTicks: ticksBetween(anchor.upper, anchor.usdPerEur),
    enforced: anchor.enforced,
    centerLabel: anchor.enforced
      ? live.reference.state === "candidate"
        ? "REFERANS ADAYI"
        : "REFERANS"
      : "SON CHAINLINK TURU",
    pool: live.pool
      ? { usdPerEur: live.pool.usdPerEur, ticks: ticksBetween(live.pool.usdPerEur, anchor.usdPerEur) }
      : null,
  };
}

function ReferenceCell({ live, now }: { live: Live; now: number | null }) {
  const ref = live.reference;
  if (ref.state === "loading") return <Muted>Okunuyor…</Muted>;
  if (ref.state === "none") {
    return (
      <Muted>
        <span className="num text-paper">Seans açık: referans yok.</span> Kapanışta, Cuma 22:00
        UTC&apos;den önce yayımlanan son Chainlink turu referans olur.
      </Muted>
    );
  }
  if (ref.state === "unavailable") {
    return (
      <Muted>
        <span className="num text-lamp">Uygun referans bulunamadı.</span> Bu durumda takaslar durur;
        likidite çekme açık kalır.
      </Muted>
    );
  }
  return (
    <>
      <Figure value={fmtRate(ref.usdPerEur)} unit="USD / EUR" />
      <dl className="num mt-3 space-y-1 text-[0.75rem] leading-snug text-dim">
        <div className="flex gap-2">
          <dt className="text-faint">tur</dt>
          <dd className="text-paper">
            #{aggregatorRound(ref.roundId).toString()}
            <span className="text-faint"> · faz {roundPhase(ref.roundId).toString()}</span>
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-faint">yayım</dt>
          <dd>
            <span className="block text-paper">{fmtUtcFull(ref.updatedAt)} UTC</span>
            {now !== null ? <span className="block">{fmtAgo(now - Number(ref.updatedAt))}</span> : null}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">
        {ref.state === "frozen" ? (
          <>
            <span className="text-lamp">Zincirde donduruldu.</span> Kapanıştan önce yayımlanan son
            pozitif tur; akış sabit saatle değil, nominal sapma veya kalp atışıyla güncellenir.
          </>
        ) : (
          <>
            <span className="num text-lamp">Referans henüz dondurulmadı.</span> Kancanın findRound()
            çağrısı bu turu seçiyor; ilk korumalı takas ya da freeze() onu dondurur.
          </>
        )}
      </p>
    </>
  );
}

function PoolCell({ live }: { live: Live }) {
  if (!live.pool) {
    return live.isError ? (
      <StatusNote tone="error" title="Havuz okunamadı.">
        <Muted>Okuma yeniden deneniyor.</Muted>
      </StatusNote>
    ) : (
      <Muted>Okunuyor…</Muted>
    );
  }
  return (
    <>
      <Figure value={fmtRate(live.pool.usdPerEur)} unit="USD / EUR" />
      <dl className="num mt-3 space-y-1 text-[0.75rem] leading-snug text-dim">
        <div className="flex gap-2">
          <dt className="text-faint">havuz tick&apos;i</dt>
          <dd className="text-paper">{fmtSigned(live.pool.tick, 0)}</dd>
        </div>
        {live.feePips !== null ? (
          <div className="flex gap-2">
            <dt className="text-faint">LP ücreti şu an</dt>
            <dd className="text-paper">{fmtFee(live.feePips)}</dd>
          </div>
        ) : null}
      </dl>
      <p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">
        Zincirden, StateView.getSlot0 ile okundu.
      </p>
    </>
  );
}

function DeviationCell({ board, live }: { board: Board; live: Live }) {
  const anchor = anchorOf(board, live);
  if (!live.pool || !anchor) {
    return (
      <Muted>
        {live.reference.state === "unavailable" ? "Referans olmadığı için sapma hesaplanamıyor." : "Okunuyor…"}
      </Muted>
    );
  }
  const ticks = ticksBetween(live.pool.usdPerEur, anchor.usdPerEur);
  const inside = live.pool.usdPerEur >= anchor.lower && live.pool.usdPerEur <= anchor.upper;
  return (
    <>
      <Figure value={fmtSigned(ticks, 1)} unit="tick" />
      <p className="num mt-3 text-[0.75rem] leading-snug text-paper">
        {fmtSigned((live.pool.usdPerEur / anchor.usdPerEur - 1) * 100, 3)} %
        <span className="text-faint"> · USD/EUR yönünde</span>
      </p>
      <p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">
        {anchor.enforced ? (
          inside ? (
            <>Havuz fiyatı bandın içinde.</>
          ) : (
            <>
              <span className="text-lamp">Havuz fiyatı bandın dışında.</span> Yalnızca referansa
              yaklaştıran takaslar geçer.
            </>
          )
        ) : (
          <>
            Seans açıkken referans yoktur; bu uzaklık son Chainlink turuna göredir ve hiçbir takası
            engellemez.
          </>
        )}
      </p>
    </>
  );
}

function LatestRound({ board }: { board: Board }) {
  const { round, isError } = board.oracle;

  if (!round) {
    return isError ? (
      <StatusNote tone="error" title="Chainlink turu okunamadı.">
        <Muted>Okuma yeniden deneniyor.</Muted>
      </StatusNote>
    ) : (
      <Muted>Okunuyor…</Muted>
    );
  }

  const note = latestRoundNote(board);

  return (
    <>
      <p className="num text-[1.625rem] leading-none font-medium text-paper">
        {fmtRate(usdPerEurFromAnswer(round.answer, fuji.feed.decimals))}
        <span className="ml-2 text-[0.75rem] font-normal text-dim">USD / EUR</span>
      </p>
      <dl className="num mt-3 space-y-1 text-[0.75rem] leading-snug text-dim">
        <div className="flex gap-2">
          <dt className="text-faint">tur</dt>
          <dd className="text-paper">
            #{aggregatorRound(round.roundId).toString()}
            <span className="text-faint"> · faz {roundPhase(round.roundId).toString()}</span>
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-faint">yayım</dt>
          <dd>
            <span className="block text-paper">{fmtUtcFull(round.updatedAt)} UTC</span>
            {board.now !== null ? (
              <span className="block">{fmtAgo(board.now - Number(round.updatedAt))}</span>
            ) : null}
          </dd>
        </div>
      </dl>
      {note ? <p className="mt-3 text-[0.8125rem] leading-relaxed text-dim">{note}</p> : null}
      {isError ? (
        <StatusNote tone="error" title="Son okuma başarısız oldu." className="mt-3">
          <Muted>Son bilinen tur gösteriliyor.</Muted>
        </StatusNote>
      ) : null}
    </>
  );
}

export function StatusCard() {
  const board = useBoard();
  const phase = PHASE[board.phase];
  const countdown = countdownOf(board);
  const closure = windowOf(board);
  const live = board.chain;

  return (
    <section id="durum" aria-labelledby="durum-title" className="mx-auto max-w-[1180px] px-5 sm:px-8">
      <div className="board surface-dark">
        {/* strip */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-rule px-5 py-3 sm:px-6">
          <p className="eyebrow">
            <span className="text-faint">01</span> · SEANS DURUMU
          </p>
          <p className="eyebrow">
            {board.source === "chain"
              ? "KAYNAK: ZİNCİR · KANCANIN status() ÇAĞRISI"
              : "KAYNAK: TAKVİM + CHAINLINK · TARAYICIDA HESAPLANDI"}
          </p>
        </div>

        {/* state + clock */}
        <div
          className="slats grid gap-x-10 gap-y-10 px-5 pt-9 pb-9 sm:px-6 lg:grid-cols-12 lg:pt-12 lg:pb-11"
          data-lit={phase.lit ? "true" : "false"}
        >
          <div className="@container lg:col-span-7" aria-live="polite">
            <div className="flex items-center gap-3">
              <span className="lamp" data-on={phase.lit ? "true" : "false"} aria-hidden="true" />
              <p className="eyebrow">
                {phase.lit ? "KORUMA DEVREDE" : board.phase === "open" ? "SEANS AÇIK · KORUMA DEVREDE DEĞİL" : "DURUM"}
              </p>
            </div>
            {/* The section's heading is the state itself, the largest thing on the page. */}
            <h2
              id="durum-title"
              className={`status-word mt-6 ${
                phase.lit ? "text-lamp" : board.phase === "open" ? "text-paper" : "text-faint"
              }`}
            >
              <span className="sr-only">Seans durumu: </span>
              {phase.word}
            </h2>
            <p className="prose-tr mt-9 max-w-[34rem]">{phase.text}</p>
          </div>

          <div className="lg:col-span-5 lg:justify-self-end">
            <p className="eyebrow">{countdown.label}</p>
            <div className="mt-3">
              <Countdown seconds={countdown.seconds} />
            </div>

            <div className="mt-7 border-t border-rule pt-4">
              <p className="eyebrow">{closure ? closure.label : "KAPALI PENCERE"}</p>
              {closure ? (
                <dl className="num mt-2.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-[0.8125rem] leading-snug">
                  {[
                    { label: "kapanış", ts: closure.from },
                    { label: "açılış", ts: closure.to },
                  ].map(({ label, ts }) => (
                    <div key={label} className="contents">
                      <dt className="text-faint">{label}</dt>
                      <dd>
                        <span className="text-paper">{fmtUtcShort(ts)}</span>{" "}
                        <span className="text-dim">UTC</span>
                        <span className="block text-[0.75rem] text-faint">
                          yerel saatinizle {fmtLocalShort(ts)}
                        </span>
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="num mt-2.5 text-[0.8125rem] leading-snug text-faint">
                  Cuma 22:00 ile Pazar 22:00 UTC arası
                </p>
              )}
            </div>
          </div>
        </div>

        {!pool ? (
          <p className="border-t border-rule px-5 py-4 text-[0.8125rem] leading-relaxed text-dim sm:px-6">
            <span className="num text-paper">Kanca henüz deploy edilmedi.</span> Yukarıdaki durum,
            sözleşmenin zincirde uygulayacağı kuralla, takvimden ve Chainlink&apos;in son turundan
            tarayıcınızda hesaplandı; zincirdeki bir havuzun durumu değildir.
          </p>
        ) : null}

        {/* figures */}
        <div className="cells border-t border-rule sm:grid-cols-2 lg:grid-cols-4">
          <Cell label="REFERANS TUR">
            {live ? (
              <ReferenceCell live={live} now={board.now} />
            ) : (
              <HookPending>
                Referans, kapanıştan önce yayımlanan son Chainlink turudur. Kanca onu zincirde
                dondurur; tur numarası, fiyatı ve yayım zamanı burada görünür.
              </HookPending>
            )}
          </Cell>
          <Cell label="SON CHAINLINK TURU">
            <LatestRound board={board} />
          </Cell>
          <Cell label="HAVUZ FİYATI">
            {live ? (
              <PoolCell live={live} />
            ) : (
              <HookPending>Havuzun USD/EUR fiyatı zincirden, StateView sözleşmesinden okunur.</HookPending>
            )}
          </Cell>
          <Cell label="REFERANSTAN SAPMA">
            {live ? (
              <DeviationCell board={board} live={live} />
            ) : (
              <HookPending>Havuz fiyatının referansa uzaklığı, tick ve yüzde olarak.</HookPending>
            )}
          </Cell>
        </div>

        {/* gauge */}
        <div className="border-t border-rule px-5 py-6 sm:px-6 sm:py-7">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h3 className="eyebrow">BANT GÖSTERGESİ</h3>
            <p className="num text-[0.75rem] text-paper">
              {!live
                ? "Kanca henüz deploy edilmedi"
                : live.reference.state === "none"
                  ? "Seans açık: bant uygulanmıyor"
                  : live.reference.state === "candidate"
                    ? "Referans henüz dondurulmadı: aday tura göre"
                    : live.reference.state === "unavailable"
                      ? "Uygun referans yok"
                      : ""}
            </p>
          </div>
          <div className="mt-4">
            <BandGauge
              bandTicks={fuji.session.bandTicks}
              live={live ? gaugeOf(board, live) : null}
              hookDeployed={Boolean(pool)}
            />
          </div>
        </div>

        {/* fixed rules */}
        <dl className="cells grid-cols-2 border-t border-rule lg:grid-cols-4">
          {[
            ["BANT", `±${fuji.session.bandTicks} tick`],
            ["KORUMADA LP ÜCRETİ", FEE_PROTECTED],
            ["AÇIKKEN LP ÜCRETİ", FEE_OPEN],
            ["LİKİDİTE ÇEKME", "her zaman açık"],
          ].map(([label, value]) => (
            <div key={label} className="px-5 py-4 sm:px-6">
              <dt className="eyebrow">{label}</dt>
              <dd className="num mt-1.5 text-[0.9375rem] text-paper">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
