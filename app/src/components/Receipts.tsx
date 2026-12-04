import { fuji, type Receipt } from "@/config/contracts";
import { TxLink } from "./ui";

const KIND_LABEL: Record<Receipt["kind"], string> = {
  deploy: "DEPLOY",
  init: "HAVUZ KURULUMU",
  liquidity: "LİKİDİTE",
  freeze: "DONDURMA",
  swap: "TAKAS",
  withdraw: "ÇEKİM",
  other: "İŞLEM",
};

/** The on-chain receipts listed in `fuji.json`, each linked to the explorer. */
export function Receipts() {
  if (fuji.receipts.length === 0) {
    return (
      <div className="hatch px-4 py-4">
        <p className="num text-[0.75rem] text-paper">Henüz makbuz yok</p>
        <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-dim">
          Kanca deploy edilip demo işlemleri zincire yazıldıkça her biri, explorer bağlantısıyla
          burada listelenir.
        </p>
      </div>
    );
  }

  return (
    <ol className="panel divide-y divide-rule">
      {fuji.receipts.map((receipt, index) => (
        <li
          key={`${receipt.txHash}-${index}`}
          className="grid grid-cols-[minmax(0,1fr)] gap-x-5 gap-y-1.5 px-4 py-4 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] sm:items-baseline sm:px-5"
        >
          <span className="eyebrow !text-lamp">{KIND_LABEL[receipt.kind]}</span>
          {/* The description is recorded with the transaction, as written (English). */}
          <span lang="en" className="text-[0.9375rem] leading-snug [overflow-wrap:anywhere] text-paper">
            {receipt.what}
          </span>
          <TxLink hash={receipt.txHash} />
        </li>
      ))}
    </ol>
  );
}
