import type { Address } from "viem";
import { fuji } from "@/config/contracts";
import { fmtPercent } from "@/lib/format";
import { AddressLink } from "./ui";

/** Plain statements of what Seans does not do. No softening, no fine print. */
export function Limits() {
  const limits = [
    `${fuji.session.bandTicks} tick'lik bant bir demo ayarıdır; kalibre edilmiş bir öneri değildir.`,
    "Takvim sabit bir haftalık programdır; yaz saati kaymaları ve resmî tatiller hesaba katılmaz.",
    `Referans, gerçek kapanış fiyatından yaklaşık ${fmtPercent(0.0025, 2)} uzakta olabilir; çünkü veri akışı yalnızca fiyat sapma eşiğini aştığında ya da 24 saatlik kalp atışında yeni tur yayımlar.`,
    "Bant, havuzun takas sonundaki fiyatını sınırlar; bir işlemcinin gerçekleşme fiyatını garanti etmez ve piyasa yeniden açıldığında LP'lerin karşılaştığı fiyat boşluğunu ortadan kaldırmaz.",
    "Uygun bir referans yoksa takaslar durur; likidite çekme açık kalır.",
    "Hiçbir şey taklit değil: token'lar Circle'ın Fuji dağıtımları, fiyat akışı Chainlink'in, DEX sözleşmeleri organizatörlerin.",
  ];

  const addresses: { label: string; owner: string; address: Address }[] = [
    { label: fuji.tokens.usdc.symbol, owner: "Circle", address: fuji.tokens.usdc.address },
    { label: fuji.tokens.eurc.symbol, owner: "Circle", address: fuji.tokens.eurc.address },
    { label: `${fuji.feed.description} fiyat akışı`, owner: "Chainlink", address: fuji.feed.address },
    { label: "PoolManager", owner: "Organizatör", address: fuji.organizer.poolManager },
    { label: "Takas yönlendiricisi", owner: "Organizatör", address: fuji.organizer.swapRouter },
    { label: "PositionManager", owner: "Organizatör", address: fuji.organizer.positionManager },
    { label: "V4Quoter", owner: "Organizatör", address: fuji.organizer.quoter },
    { label: "StateView", owner: "Organizatör", address: fuji.organizer.stateView },
    ...(fuji.hook ? [{ label: "Seans kancası", owner: "Seans", address: fuji.hook.address }] : []),
  ];

  return (
    <div>
      <ol className="border-t border-rule">
        {limits.map((limit, index) => (
          <li key={limit} className="flex gap-4 border-b border-rule py-4 sm:gap-6 sm:py-5">
            <span className="num w-6 flex-none pt-1 text-[0.75rem] text-faint">{String(index + 1).padStart(2, "0")}</span>
            <p className="text-[1.0625rem] leading-relaxed text-paper sm:text-[1.125rem]">{limit}</p>
          </li>
        ))}
      </ol>

      <h3 className="eyebrow mt-10">ZİNCİRDEKİ ADRESLER · AVALANCHE FUJI</h3>
      <ul className="panel mt-3 divide-y divide-rule">
        {addresses.map((entry) => (
          <li
            key={entry.address}
            className="grid gap-x-5 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:items-baseline sm:px-5"
          >
            <span className="text-[0.875rem] leading-snug text-paper">
              {entry.label}
              <span className="ml-2 text-[0.75rem] text-faint">{entry.owner}</span>
            </span>
            <span className="min-w-0 sm:text-right">
              <AddressLink address={entry.address} roomy />
            </span>
          </li>
        ))}
        {!fuji.hook ? (
          <li className="grid gap-x-5 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:items-baseline sm:px-5">
            <span className="text-[0.875rem] leading-snug text-paper">Seans kancası</span>
            <span className="num text-[0.75rem] text-dim sm:text-right">Kanca henüz deploy edilmedi</span>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
