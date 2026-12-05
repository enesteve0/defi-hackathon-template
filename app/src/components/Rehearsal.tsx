"use client";

import { useQuery } from "@tanstack/react-query";
import { fuji } from "@/config/contracts";
import { fmtNumber, fmtSigned, fmtUtcFull, shortHex } from "@/lib/format";
import { ArrowRight } from "./icons";
import { ExternalArrow } from "./ui";

const SOURCE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/rehearsal.json`;

type WidthRow = { ticks: number; inBand: number; correctiveOutside: number; refused: number };

type RefusedAt75 = {
  count: number;
  medianUsdc: number | null;
  under100Usdc: number;
  followedByCorrectingSwapWithin60s: number;
};

type ExampleSwap = {
  tx: string;
  time: number | null;
  block: number | null;
  logIndex: number | null;
  usdc: number;
  fromTicks: number;
  toTicks: number;
  fromPrice: number | null;
  toPrice: number | null;
  referencePrice: number | null;
  label: string;
};

type RehearsalView = {
  generatedAt: number | null;
  chainId: number | null;
  pool: { id: string; manager: string } | null;
  feed: string | null;
  widths: WidthRow[];
  weekends: number | null;
  swaps: number | null;
  refusedAt75: RefusedAt75 | null;
  examplePair: { first: ExampleSwap; second: ExampleSwap } | null;
  method: string | null;
  caveats: string[];
};

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const isFiniteNum = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isTxHash = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-f]{64}$/i.test(value);

const isHexAddress = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-f]{40}$/i.test(value);

function parseExampleSwap(raw: unknown): ExampleSwap | null {
  if (typeof raw !== "object" || raw === null) return null;
  const s = raw as Record<string, unknown>;
  if (
    !isTxHash(s.tx) ||
    !isFiniteNum(s.usdc) ||
    !isFiniteNum(s.fromTicks) ||
    !isFiniteNum(s.toTicks) ||
    typeof s.label !== "string"
  ) {
    return null;
  }
  const parsedTime = typeof s.time === "string" ? Date.parse(s.time) : NaN;
  return {
    tx: s.tx,
    time: Number.isFinite(parsedTime) ? Math.floor(parsedTime / 1000) : null,
    block: isCount(s.block) ? s.block : null,
    logIndex: isCount(s.logIndex) ? s.logIndex : null,
    usdc: s.usdc,
    fromTicks: s.fromTicks,
    toTicks: s.toTicks,
    fromPrice: isFiniteNum(s.fromPrice) ? s.fromPrice : null,
    toPrice: isFiniteNum(s.toPrice) ? s.toPrice : null,
    referencePrice: isFiniteNum(s.referencePrice) ? s.referencePrice : null,
    label: s.label,
  };
}

/**
 * The file is written by `scripts/rehearsal/build.mjs` and parsed defensively so
 * older or newer optional fields render cleanly without breaking the panel.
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

  let poolMeta: RehearsalView["pool"] = null;
  if (typeof data.pool === "object" && data.pool !== null) {
    const p = data.pool as Record<string, unknown>;
    if (typeof p.id === "string" && isHexAddress(p.manager)) {
      poolMeta = { id: p.id, manager: p.manager };
    }
  }

  let refusedAt75: RefusedAt75 | null = null;
  if (typeof data.refusedAt75 === "object" && data.refusedAt75 !== null) {
    const r = data.refusedAt75 as Record<string, unknown>;
    if (
      isCount(r.count) &&
      isCount(r.under100Usdc) &&
      isCount(r.followedByCorrectingSwapWithin60s)
    ) {
      refusedAt75 = {
        count: r.count,
        medianUsdc: isFiniteNum(r.medianUsdc) ? r.medianUsdc : null,
        under100Usdc: r.under100Usdc,
        followedByCorrectingSwapWithin60s: r.followedByCorrectingSwapWithin60s,
      };
    }
  }

  let examplePair: RehearsalView["examplePair"] = null;
  if (typeof data.examplePair === "object" && data.examplePair !== null) {
    const pair = data.examplePair as Record<string, unknown>;
    const first = parseExampleSwap(pair.first);
    const second = parseExampleSwap(pair.second);
    if (first && second) examplePair = { first, second };
  }

  return {
    generatedAt: Number.isFinite(generated) ? Math.floor(generated / 1000) : null,
    chainId: typeof data.chainId === "number" ? data.chainId : null,
    pool: poolMeta,
    feed: isHexAddress(data.feed) ? data.feed : null,
    widths,
    weekends: weekends ? weekends.length : null,
    swaps,
    refusedAt75,
    examplePair,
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
  "Each weekend uses the last Chainlink EUR/USD round before the close. The rehearsal applies the inward-rounded price bounds to the exact pre-swap and post-swap sqrtPriceX96 from StateView and ordered Swap events. Whole ticks are displayed for context.":
    "Her hafta sonu için kapanıştan önceki son Chainlink EUR/USD turu referans alındı. Prova, kancanın içe yuvarlanan fiyat sınırlarını StateView'dan ve sıralı Swap olaylarından okunan kesin takas öncesi ve sonrası sqrtPriceX96 değerlerine uygular. Tam sayı tick değerleri bağlam için gösterilir.",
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

function explorerOrigin(chainId: number | null): string {
  return chainId === 43113 ? "https://testnet.snowtrace.io" : "https://snowtrace.io";
}

function swapLabel(label: string): { text: string; lit: boolean } {
  if (label === "refused") return { text: "REDDEDİLİRDİ", lit: true };
  if (label === "corrective-outside") return { text: "DIŞARIDA · DÜZELTİCİ", lit: false };
  if (label === "in-band") return { text: "BANT İÇİNDE", lit: false };
  return { text: label.toUpperCase(), lit: false };
}

/**
 * The operator rehearsal: the weekend rule replayed over swaps that really
 * settled on an unhooked mainnet pool. Reads a static file built by
 * `scripts/rehearsal/build.mjs`.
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
  const explorer = explorerOrigin(data.chainId);

  return (
    <div>
      <dl className="panel cells overflow-hidden sm:grid-cols-3">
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
                {isDemo ? <span className="ml-2 text-[0.75rem] font-normal">demo ayarı</span> : null}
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
                    {isDemo ? <span className="ml-2 text-[0.75rem] font-normal">demo ayarı</span> : null}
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

      {data.refusedAt75 ? (
        <div className="mt-5">
          <h3 className="eyebrow">±{fmtNumber(demoWidth)} TICK&apos;TE REDDEDİLENLERİN PROFİLİ</h3>
          <dl className="panel cells mt-2.5 grid-cols-2 overflow-hidden sm:grid-cols-4">
            <div className="px-4 py-3.5">
              <dt className="eyebrow">REDDEDİLİRDİ</dt>
              <dd className="num mt-1 text-[1.0625rem] text-paper">{fmtNumber(data.refusedAt75.count)}</dd>
            </div>
            <div className="px-4 py-3.5">
              <dt className="eyebrow">MEDYAN TUTAR</dt>
              <dd className="num mt-1 text-[1.0625rem] text-paper">
                {data.refusedAt75.medianUsdc === null ? "—" : `${fmtNumber(data.refusedAt75.medianUsdc, 2)} USDC`}
              </dd>
            </div>
            <div className="px-4 py-3.5">
              <dt className="eyebrow">100 USDC ALTI</dt>
              <dd className="num mt-1 text-[1.0625rem] text-paper">{fmtNumber(data.refusedAt75.under100Usdc)}</dd>
            </div>
            <div className="px-4 py-3.5">
              <dt className="eyebrow">60 SN İÇİNDE DÜZELTİCİ</dt>
              <dd className="num mt-1 text-[1.0625rem] text-paper">
                {fmtNumber(data.refusedAt75.followedByCorrectingSwapWithin60s)} / {fmtNumber(data.refusedAt75.count)}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}

      {data.examplePair ? (
        <div className="panel mt-5 p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="eyebrow">ANA AĞDAN GERÇEK TAKAS ÇİFTİ · ±{fmtNumber(demoWidth)} TICK</h3>
            {data.examplePair.first.time !== null ? (
              <p className="num text-[0.75rem] text-dim">
                {fmtUtcFull(data.examplePair.first.time)} UTC
                {data.examplePair.first.block !== null ? ` · blok ${fmtNumber(data.examplePair.first.block)}` : ""}
              </p>
            ) : null}
          </div>
          <p className="mt-2 text-[0.8125rem] leading-relaxed text-dim">
            Aynı saniyede kancasız ana ağ havuzunda gerçekleşmiş iki gerçek işlem. Her işlem kendi
            gözlenen başlangıç ve bitiş fiyatıyla bağımsız olarak sınıflandırıldı
            {data.examplePair.first.referencePrice !== null ? (
              <>
                {" "}
                (referans{" "}
                <span className="num text-paper">{fmtNumber(data.examplePair.first.referencePrice, 5)}</span>{" "}
                USD/EUR, 1 USDC = 1 USD varsayımıyla)
              </>
            ) : null}
            .
          </p>
          <ol className="mt-4 divide-y divide-rule border-t border-rule">
            {[
              { step: "1. işlem", swap: data.examplePair.first },
              { step: "2. işlem", swap: data.examplePair.second },
            ].map(({ step, swap }) => {
              const badge = swapLabel(swap.label);
              return (
                <li key={swap.tx} className="py-3.5 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="eyebrow">{step.toLocaleUpperCase("tr-TR")}</span>
                      <span className={`eyebrow ${badge.lit ? "text-lamp" : "text-paper"}`}>{badge.text}</span>
                      {swap.logIndex !== null ? (
                        <span className="num text-[0.75rem] text-faint">log #{swap.logIndex}</span>
                      ) : null}
                    </div>
                    <a
                      href={`${explorer}/tx/${swap.tx}`}
                      target="_blank"
                      rel="noreferrer"
                      className="link num text-[0.75rem] whitespace-nowrap"
                      title={swap.tx}
                      aria-label={`${swap.tx} ana ağ işlemini Snowtrace'te aç`}
                    >
                      {shortHex(swap.tx, 10, 8)}
                      <ExternalArrow />
                    </a>
                  </div>
                  <p className="mt-1.5 text-[0.875rem] leading-relaxed text-paper">
                    <span className="num">{fmtNumber(swap.usdc, 2)} USDC</span>
                    {swap.fromPrice !== null && swap.toPrice !== null ? (
                      <>
                        {" · "}
                        <span className="num">
                          {fmtNumber(swap.fromPrice, 6)} <ArrowRight className="icon-inline size-3.5" />
                          <span className="sr-only">sonra</span> {fmtNumber(swap.toPrice, 6)}
                        </span>{" "}
                        <span className="text-dim">USDC/EURC</span>
                      </>
                    ) : null}
                    <span className="text-dim">
                      {" "}
                      (yaklaşık{" "}
                      <span className="num">
                        {fmtSigned(swap.fromTicks, 0)} <ArrowRight className="icon-inline size-3.5" />
                        <span className="sr-only">sonra</span> {fmtSigned(swap.toTicks, 0)} tick
                      </span>
                      )
                    </span>
                  </p>
                </li>
              );
            })}
          </ol>
          {data.examplePair.second.toTicks === demoWidth && data.examplePair.second.label === "corrective-outside" ? (
            <p className="mt-3 border-t border-rule pt-3 text-[0.75rem] leading-relaxed text-dim">
              Not: İkinci işlemin yuvarlanmış tam tick değeri yaklaşık +{demoWidth} görünse de, kesin{" "}
              <span className="num text-paper">sqrtPriceX96</span> bitiş fiyatı (
              <span className="num text-paper">
                {data.examplePair.second.toPrice !== null ? fmtNumber(data.examplePair.second.toPrice, 6) : "—"}
              </span>
              ) içe yuvarlanan bant kenarının hemen dışında kalır; bu yüzden bant içi değil, dışarıda
              düzeltici olarak sınıflanır.
            </p>
          ) : null}
        </div>
      ) : null}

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

      <div className="num mt-5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[0.75rem] text-faint">
        {data.generatedAt !== null ? <span>dosya üretildi: {fmtUtcFull(data.generatedAt)} UTC</span> : null}
        {data.pool ? (
          <a
            href={`${explorer}/address/${data.pool.manager}`}
            target="_blank"
            rel="noreferrer"
            className="link"
          >
            Ana ağ PoolManager {shortHex(data.pool.manager, 6, 4)}
            <ExternalArrow />
          </a>
        ) : null}
        {data.feed ? (
          <a
            href={`${explorer}/address/${data.feed}`}
            target="_blank"
            rel="noreferrer"
            className="link"
          >
            Ana ağ Chainlink EUR/USD {shortHex(data.feed, 6, 4)}
            <ExternalArrow />
          </a>
        ) : null}
      </div>
    </div>
  );
}
