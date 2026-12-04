import type { CSSProperties } from "react";
import { fuji } from "@/config/contracts";
import { fmtFee } from "@/lib/format";

/** Wordmark, network, and the one paragraph that says what Seans is. */
export function Header() {
  return (
    <header className="mx-auto max-w-[1180px] px-5 pt-6 pb-9 sm:px-8 sm:pt-8 sm:pb-12">
      <div className="rise flex items-center justify-between gap-4" style={{ "--i": 0 } as CSSProperties}>
        <p className="wordmark" aria-hidden="true">
          SEANS
        </p>
        <p className="eyebrow flex items-center gap-2 whitespace-nowrap">
          <span className="size-1.5 rounded-full bg-lamp" aria-hidden="true" />
          <span>
            <span className="max-[359px]:hidden">AVALANCHE </span>FUJI · {fuji.chainId}
          </span>
        </p>
      </div>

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
