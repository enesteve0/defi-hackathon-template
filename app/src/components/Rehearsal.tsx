"use client";

import { useQuery } from "@tanstack/react-query";
import { fuji } from "@/config/contracts";
import { fmtNumber, fmtUtcFull } from "@/lib/format";

const SOURCE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/rehearsal.json`;

type WidthRow = { ticks: number; inBand: number; correctiveOutside: number; refused: number };

type RehearsalView = {
  generatedAt: number | null;
  chainId: number | null;
  widths: WidthRow[];
  weekends: number | null;
  swaps: number | null;
  method: string | null;
  caveats: string[];
};

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/**
 * The file is written by another script and its shape may still move, so only
 * the fields used here are checked. Anything unexpected reads as "not ready".
 */
function parse(json: unknown): RehearsalView | null {
  if (typeof json !== "object" || json === null) return null;
  const data = json as Record<string, unknown>;

  if (!Array.isArray(data.widths) || data.widths.length === 0) return null;
  const widths: WidthRow[] = [];
  for (const row of data.widths as Record<string, unknown>[]) {
    if (
      typeof row !== "object" ||
      row === null ||
      !isCount(row.ticks) ||
      !isCount(row.inBand) ||
      !isCount(row.correctiveOutside) ||
      !isCount(row.refused)
    ) {
      return null;
    }
    widths.push({
      ticks: row.ticks,
      inBand: row.inBand,
      correctiveOutside: row.correctiveOutside,
      refused: row.refused,
    });
  }

  const weekends = Array.isArray(data.weekends) ? (data.weekends as Record<string, unknown>[]) : null;
  const swaps = weekends?.every((w) => typeof w === "object" && w !== null && isCount(w.swaps))
    ? weekends.reduce((sum, w) => sum + (w.swaps as number), 0)
    : null;

  const generated = typeof data.generatedAt === "string" ? Date.parse(data.generatedAt) : NaN;

  return {
    generatedAt: Number.isFinite(generated) ? Math.floor(generated / 1000) : null,
    chainId: typeof data.chainId === "number" ? data.chainId : null,
    widths,
    weekends: weekends ? weekends.length : null,
    swaps,
    method: typeof data.method === "string" ? data.method : null,
    caveats: Array.isArray(data.caveats)
      ? data.caveats.filter((c): c is string => typeof c === "string")
      : [],
  };
}

async function load(): Promise<RehearsalView> {
  const response = await fetch(SOURCE, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const view = parse(await response.json());
  if (!view) throw new Error("unexpected shape");
  return view;
}

/** Turkish for the sentences the data file carries. Unknown sentences are shown as written. */
const TR: Record<string, string> = {
  "Each weekend uses the last pre-close Chainlink EUR/USD round, inverted into pool ticks. The pool tick at Friday close and the ordered Swap events determine the observed pre- and post-swap ticks classified at each width.":
    "Her hafta sonu için kapanıştan önceki son Chainlink EUR/USD turu havuz tick'ine çevrilerek referans alındı. Cuma kapanışındaki havuz tick'i ve sıralı Swap olayları her takasın öncesindeki ve sonrasındaki tick'i verir; takaslar her bant genişliğinde bunlara göre sınıflandırıldı.",
  "These are labels on observed pre- and post-swap states of swaps that settled on a pool without the hook.":
    "Bunlar, kancasız bir havuzda gerçekleşmiş takasların gözlenen takas öncesi ve sonrası durumlarına konmuş etiketlerdir.",
  "With a live hook, prices, fees and trader behaviour would differ.":
    "Kanca canlı olsaydı fiyatlar, ücretler ve işlemci davranışı farklı olurdu.",
  "The counts say nothing about LP profit or loss or about money saved.":
    "Sayılar, LP kârı ya da zararı veya kurtarılan para hakkında hiçbir şey söylemez.",
  "The sample covers one thin pool.": "Örneklem tek bir sığ havuzu kapsar.",
  "The tested widths describe this sample and give no recommendation.":
    "Denenen genişlikler bu örneklemi betimler; bir öneri değildir.",
  "These data do not show that weekends are worse than weekdays.":
    "Bu veri, hafta sonlarının hafta içinden daha kötü olduğunu göstermez.",
};

function Sentence({ text }: { text: string }) {
  const tr = TR[text];
  return tr ? <>{tr}</> : <span lang="en">{text}</span>;
}

function chainName(chainId: number | null): string {
  if (chainId === 43114) return "Avalanche C-Chain ana ağı (zincir 43114)";
  if (chainId === 43113) return "Avalanche Fuji test ağı (zincir 43113)";
  return chainId === null ? "belirtilmemiş" : `zincir ${chainId}`;
}

/**
 * The operator rehearsal: the weekend rule replayed over swaps that really
 * settled elsewhere. Reads a static file; shows "veri hazırlanıyor" when the
 * file is missing or does not look as expected.
 */
export function Rehearsal() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["rehearsal"],
    queryFn: load,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  if (isPending) {
    return (
      <div className="hatch px-4 py-4">
        <p className="num text-[0.75rem] text-paper">Okunuyor…</p>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="hatch px-4 py-4">
        <p className="num text-[0.75rem] text-paper">Veri hazırlanıyor</p>
        <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-dim">
          Prova dosyası henüz yayımlanmadı ya da beklenen biçimde değil. Hazır olduğunda bu panel
          onu <span className="num text-[0.75rem]">{SOURCE}</span> adresinden okur.
        </p>
      </div>
    );
  }

  const demoWidth = fuji.session.bandTicks;

  return (
    <div>
      <dl className="cells overflow-hidden rounded-[6px] border border-rule sm:grid-cols-3">
        <div className="px-4 py-4">
          <dt className="eyebrow">HAFTA SONU</dt>
          <dd className="num mt-1.5 text-[1.375rem] leading-none text-paper">
            {data.weekends === null ? "—" : fmtNumber(data.weekends)}
          </dd>
        </div>
        <div className="px-4 py-4">
          <dt className="eyebrow">İNCELENEN TAKAS</dt>
          <dd className="num mt-1.5 text-[1.375rem] leading-none text-paper">
            {data.swaps === null ? "—" : fmtNumber(data.swaps)}
          </dd>
        </div>
        <div className="px-4 py-4">
          <dt className="eyebrow">VERİNİN KAYNAĞI</dt>
          <dd className="mt-1.5 text-[0.875rem] leading-snug text-paper">{chainName(data.chainId)}</dd>
        </div>
      </dl>

      {/* Phones: one block per band width, so no column hides off-screen. */}
      <ul className="panel mt-5 divide-y divide-rule sm:hidden">
        {data.widths.map((row) => {
          const isDemo = row.ticks === demoWidth;
          return (
            <li key={row.ticks} className="px-4 py-3.5">
              <p className={`num text-[0.9375rem] font-medium ${isDemo ? "text-lamp" : "text-paper"}`}>
                ±{fmtNumber(row.ticks)} tick
                {isDemo ? <span className="ml-2 text-[0.6875rem] font-normal">demo ayarı</span> : null}
              </p>
              <dl className="mt-2 space-y-1 text-[0.8125rem]">
                {[
                  { label: "Bant içinde bitti", value: row.inBand },
                  { label: "Dışarıda, referansa yaklaştı", value: row.correctiveOutside },
                  { label: "Reddedilirdi", value: row.refused },
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-baseline justify-between gap-4">
                    <dt className="text-dim">{label}</dt>
                    <dd className="num text-paper">{fmtNumber(value)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ul>

      {/* Wider screens: the same rows as a table. */}
      <div className="panel mt-5 hidden sm:block">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Bant genişliğine göre takasların sınıflandırılması</caption>
          <thead>
            <tr className="border-b border-rule">
              <th scope="col" className="eyebrow px-4 py-3 font-medium">BANT (TICK)</th>
              <th scope="col" className="eyebrow px-4 py-3 text-right font-medium">BANT İÇİNDE BİTTİ</th>
              <th scope="col" className="eyebrow px-4 py-3 text-right font-medium">DIŞARIDA, REFERANSA YAKLAŞTI</th>
              <th scope="col" className="eyebrow px-4 py-3 text-right font-medium">REDDEDİLİRDİ</th>
            </tr>
          </thead>
          <tbody className="num text-[0.875rem]">
            {data.widths.map((row) => {
              const isDemo = row.ticks === demoWidth;
              return (
                <tr key={row.ticks} className="border-b border-rule last:border-b-0">
                  <th scope="row" className={`px-4 py-3 font-medium ${isDemo ? "text-lamp" : "text-paper"}`}>
                    ±{fmtNumber(row.ticks)}
                    {isDemo ? <span className="ml-2 text-[0.6875rem] font-normal">demo ayarı</span> : null}
                  </th>
                  <td className="px-4 py-3 text-right text-paper">{fmtNumber(row.inBand)}</td>
                  <td className="px-4 py-3 text-right text-paper">{fmtNumber(row.correctiveOutside)}</td>
                  <td className="px-4 py-3 text-right text-paper">{fmtNumber(row.refused)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {data.method ? (
        <p className="mt-5 text-[0.875rem] leading-relaxed text-dim">
          <span className="text-paper">Yöntem. </span>
          <Sentence text={data.method} />
        </p>
      ) : null}

      {data.caveats.length > 0 ? (
        <div className="mt-5">
          <h3 className="eyebrow">BU SAYILAR NE SÖYLEMEZ</h3>
          <ul className="mt-2.5 space-y-1.5 text-[0.875rem] leading-relaxed text-dim">
            {data.caveats.map((caveat) => (
              <li key={caveat} className="flex gap-3">
                <span aria-hidden="true" className="text-faint">
                  —
                </span>
                <span>
                  <Sentence text={caveat} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.generatedAt !== null ? (
        <p className="num mt-5 text-[0.6875rem] text-faint">
          dosya üretildi: {fmtUtcFull(data.generatedAt)} UTC
        </p>
      ) : null}
    </div>
  );
}
