import type { ReactNode } from "react";
import type { Address, Hex } from "viem";
import { addressUrl, txUrl } from "@/config/contracts";
import { shortHex } from "@/lib/format";

/** A numbered page section: index and title in a left rail, content on the right. */
export function Section({
  id,
  index,
  title,
  lead,
  children,
}: {
  id: string;
  index: string;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="border-t border-rule">
      <div className="mx-auto grid max-w-[1180px] gap-x-10 gap-y-8 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:py-20">
        <header className="lg:col-span-4">
          <p className="eyebrow !text-lamp">{index}</p>
          <h2 id={`${id}-title`} className="section-title mt-3">
            {title}
          </h2>
          {lead ? <div className="prose-tr mt-5 max-w-[34rem] text-[0.9375rem]">{lead}</div> : null}
        </header>
        <div className="min-w-0 lg:col-span-8">{children}</div>
      </div>
    </section>
  );
}

/**
 * The one state shown wherever a value needs the hook and `fuji.json` has
 * `"hook": null`. It never renders a number.
 */
export function HookPending({ children }: { children?: ReactNode }) {
  return (
    <div className="hatch px-3.5 py-3">
      <p className="num text-[0.75rem] leading-snug text-paper">Kanca henüz deploy edilmedi</p>
      {children ? <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-dim">{children}</p> : null}
    </div>
  );
}

const ARROW = (
  <span aria-hidden="true" className="ml-1 text-faint">
    ↗
  </span>
);

/**
 * An address linked to the explorer. `roomy` shows all 42 characters from the
 * `md` breakpoint up; use it only where the column is wide enough for them.
 */
export function AddressLink({ address, roomy = false }: { address: Address; roomy?: boolean }) {
  return (
    <a
      href={addressUrl(address)}
      target="_blank"
      rel="noreferrer"
      className="link num text-[0.75rem] whitespace-nowrap"
      title={address}
      aria-label={`${address} adresini explorer'da aç`}
    >
      {roomy ? (
        <>
          <span className="hidden md:inline">{address}</span>
          <span className="md:hidden">{shortHex(address, 8, 6)}</span>
        </>
      ) : (
        shortHex(address, 8, 6)
      )}
      {ARROW}
    </a>
  );
}

/** A transaction hash linked to the explorer, always shortened (66 characters do not fit a phone). */
export function TxLink({ hash }: { hash: Hex }) {
  return (
    <a
      href={txUrl(hash)}
      target="_blank"
      rel="noreferrer"
      className="link num text-[0.75rem] whitespace-nowrap"
      title={hash}
      aria-label={`${hash} işlemini explorer'da aç`}
    >
      {shortHex(hash, 10, 8)}
      {ARROW}
    </a>
  );
}
