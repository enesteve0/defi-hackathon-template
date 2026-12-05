"use client";

import { fuji, pool as poolConfig } from "@/config/contracts";
import { useBoard, type BoardPhase } from "@/hooks/useBoard";
import { fmtRate, fmtSigned, splitDuration } from "@/lib/format";
import { ticksBetween } from "@/lib/price";
import { BandGauge } from "./BandGauge";
import { BorderBeam } from "./magicui/border-beam";
import { anchorOf, countdownOf, gaugeOf } from "./StatusCard";
import { Badge } from "./ui";

const STATE: Record<BoardPhase, { label: string; tone: "protected" | "live" | "neutral" }> = {
  loading: { label: "Okunuyor…", tone: "neutral" },
  closed: { label: "Koruma devrede", tone: "protected" },
  "awaiting-oracle": { label: "Koruma devrede", tone: "protected" },
  open: { label: "Seans açık", tone: "live" },
  unknown: { label: "Belirsiz", tone: "neutral" },
};

/**
 * The hero's live card: the same chain reads as the board below, in brief.
 * Nothing here is typed by hand; while a value is unread it shows a dash.
 */
export function HeroLive() {
  const board = useBoard();
  const state = STATE[board.phase];
  const live = board.chain;
  const anchor = live ? anchorOf(board, live) : null;
  const price = live?.pool ?? null;
  const ticks = price && anchor ? ticksBetween(price.usdPerEur, anchor.usdPerEur) : null;
  const inside = price && anchor ? price.usdPerEur >= anchor.lower && price.usdPerEur <= anchor.upper : null;
  const countdown = countdownOf(board);
  const parts = countdown.seconds === null ? null : splitDuration(countdown.seconds);

  return (
    <div className="panel hero-card surface-dark relative overflow-hidden p-6 sm:p-7">
      <BorderBeam size={120} duration={8} borderWidth={1.5} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow">CANLI · ZİNCİRDEN OKUNUYOR</p>
        <Badge tone={state.tone}>{state.label}</Badge>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-4">
        <div>
          <dt className="eyebrow">HAVUZ FİYATI</dt>
          <dd className="num mt-2 text-[1.625rem] leading-none font-medium text-paper">
            {price ? fmtRate(price.usdPerEur) : "—"}
          </dd>
          <dd className="num mt-1.5 text-[0.75rem] text-faint">USD / EUR</dd>
        </div>
        <div>
          <dt className="eyebrow">{anchor && !anchor.enforced ? "SON CHAINLINK TURU" : "REFERANS"}</dt>
          <dd className="num mt-2 text-[1.625rem] leading-none font-medium text-paper">
            {anchor ? fmtRate(anchor.usdPerEur) : "—"}
          </dd>
          <dd className="num mt-1.5 text-[0.75rem] text-faint">USD / EUR</dd>
        </div>
      </dl>

      <div className="mt-4">
        <BandGauge
          compact
          bandTicks={fuji.session.bandTicks}
          live={live ? gaugeOf(board, live) : null}
          hookDeployed={Boolean(poolConfig)}
        />
      </div>

      <p className="text-[0.875rem] leading-relaxed text-dim">
        {ticks !== null && anchor ? (
          <>
            Havuz, referanstan <span className="num text-paper">{fmtSigned(ticks, 1)} tick</span> uzakta
            {anchor.enforced ? `; bandın ${inside ? "içinde" : "dışında"}.` : "; seans açık, bant uygulanmıyor."}
          </>
        ) : (
          "Fiyatlar okunuyor…"
        )}
      </p>

      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-rule pt-4">
        <span className="eyebrow">{countdown.label}</span>
        <span className="num text-[0.9375rem] text-paper">
          {parts ? `${parts.days} gün ${parts.hours} sa ${parts.minutes} dk` : "—"}
        </span>
      </div>
    </div>
  );
}
