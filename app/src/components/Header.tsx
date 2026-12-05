import type { CSSProperties } from "react";
import { addressUrl, fuji } from "@/config/contracts";
import { fmtFee } from "@/lib/format";
import { Check } from "./icons";
import { ExternalLink } from "./ui";

const NAV_ITEMS = [
  { href: "#durum", index: "01", label: "Durum" },
  { href: "#kirmayi-dene", index: "02", label: "Kırmayı dene" },
  { href: "#cuzdan", index: "03", label: "Takas" },
  { href: "#makbuzlar", index: "04", label: "Makbuzlar" },
  { href: "#izinler", index: "05", label: "İzinler" },
  { href: "#prova", index: "06", label: "Prova" },
  { href: "#sinirlar", index: "07", label: "Sınırlar" },
] as const;

/** Wordmark, network, quick section index, and the one paragraph that says what Seans is. */
export function Header() {
  return (
    <header className="mx-auto max-w-[1180px] px-5 pt-6 pb-9 sm:px-8 sm:pt-8 sm:pb-12">
      <div className="rise flex flex-wrap items-center justify-between gap-4" style={{ "--i": 0 } as CSSProperties}>
        <p className="wordmark" aria-hidden="true">
          SEANS
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {fuji.hook?.verified ? (
            <ExternalLink
              href={`${addressUrl(fuji.hook.address)}#code`}
              className="inline-flex items-center gap-1.5 text-[0.8125rem] text-paper hover:underline"
            >
              <Check className="size-3.5" />
              Doğrulanmış kanca
            </ExternalLink>
          ) : null}
          <p className="flex items-center gap-2 text-[0.8125rem] whitespace-nowrap text-dim">
            <span className="size-1.5 rounded-full bg-lamp" aria-hidden="true" />
            <span>
              <span className="max-[359px]:hidden">Avalanche </span>Fuji · <span className="num">{fuji.chainId}</span>
            </span>
          </p>
        </div>
      </div>

      <nav aria-label="Sayfa bölümleri" className="rise mt-4 border-t border-rule pt-3" style={{ "--i": 0 } as CSSProperties}>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {NAV_ITEMS.map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                className="inline-flex items-baseline gap-1.5 text-[0.875rem] text-dim transition-colors hover:text-paper"
              >
                <span className="num text-[0.75rem] text-faint">{item.index}</span>
                <span>{item.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="rise mt-10 grid gap-x-10 gap-y-5 sm:mt-14 lg:grid-cols-12" style={{ "--i": 1 } as CSSProperties}>
        <h1 className="text-[clamp(1.75rem,4.2vw,2.75rem)] leading-[1.08] font-semibold tracking-[-0.01em] [font-stretch:88%] lg:col-span-7">
          FX piyasası kapalıyken <span lang="en">EURC/USDC</span> havuzunu son{" "}
          <span lang="en">Chainlink</span> fiyatının çevresinde tutan bir{" "}
          <span lang="en">Uniswap v4</span> kancası.
        </h1>
        <p className="prose-tr text-[0.9375rem] lg:col-span-5 lg:pt-2">
          Cuma 22:00 UTC ile Pazar 22:00 UTC arasında her takas, kapanıştan önce yayımlanan son
          EUR/USD turunun {fuji.session.bandTicks} tick altı ve üstüyle sınırlı bandın içinde bitmek
          zorundadır; bandın dışında başlayan takas ise aynı tarafta kalıp referansa kesinlikle
          yaklaşmalıdır. LP ücreti korumadayken {fmtFee(fuji.session.feeProtected)}, piyasa açıkken{" "}
          {fmtFee(fuji.session.feeOpen)}. Likidite çekme hiçbir zaman kancaya takılmaz.
        </p>
      </div>
    </header>
  );
}
