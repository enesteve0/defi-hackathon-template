import { fuji, pool } from "@/config/contracts";
import { AddressLink, HookPending } from "./ui";

/**
 * Real swap and liquidity removal. Both need a wallet and the hook; slice 1
 * ships the panels and their honest "not yet" state.
 */
export function WalletActions() {
  const waiting = pool ? (
    <p className="text-[0.875rem] leading-relaxed text-dim">
      Kanca deploy edildi; cüzdan akışı bu panele henüz bağlanmadı.
    </p>
  ) : (
    <HookPending>Kanca adresi yayımlandığında bu panel etkinleşir.</HookPending>
  );

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <article className="panel flex flex-col p-5 sm:p-6">
        <h3 className="text-[1.25rem] leading-tight font-semibold">Gerçek takas</h3>
        <p className="prose-tr mt-3 text-[0.9375rem]">
          Cüzdanınızla, organizatörün takas yönlendiricisi üzerinden zincirde gerçek bir takas
          gönderirsiniz. Ödeme için yönlendiriciye düz bir ERC-20 onayı (approve) verilir; Permit2
          kullanılmaz.
        </p>
        <dl className="mt-5 space-y-1.5">
          <dt className="eyebrow">TAKAS YÖNLENDİRİCİSİ</dt>
          <dd>
            <AddressLink address={fuji.organizer.swapRouter} />
          </dd>
        </dl>
        <div className="mt-6 flex-1 content-end">{waiting}</div>
      </article>

      <article className="panel flex flex-col p-5 sm:p-6">
        <h3 className="text-[1.25rem] leading-tight font-semibold">Likidite çekme</h3>
        <p className="prose-tr mt-3 text-[0.9375rem]">
          Koruma devredeyken bile likidite çekilebilir: kancanın likidite çekme izinleri kapalıdır,
          bu yüzden bir LP&apos;nin çıkışını engelleyemez.
        </p>
        <dl className="mt-5 space-y-1.5">
          <dt className="eyebrow">POZİSYON YÖNETİCİSİ</dt>
          <dd>
            <AddressLink address={fuji.organizer.positionManager} />
          </dd>
        </dl>
        <div className="mt-6 flex-1 content-end">{waiting}</div>
      </article>

      <p className="text-[0.8125rem] leading-relaxed text-dim md:col-span-2">
        Desteklenen cüzdanlar: tarayıcı eklentisi olarak Core ve MetaMask. Ağ: Avalanche Fuji
        (zincir kimliği {fuji.chainId}).
      </p>
    </div>
  );
}
