import type { ReactNode } from "react";
import type { Address, Hex } from "viem";
import { addressUrl, txUrl } from "@/config/contracts";
import { shortHex } from "@/lib/format";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "./cn";
import { ArrowUpRight, CircleAlert, CircleCheck, Info, Shield, type IconProps } from "./icons";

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
          <p className="num text-[0.75rem] text-faint">{index}</p>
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

const NEW_TAB = "yeni sekmede açılır";

/**
 * A link that opens in a new tab: the arrow shows it and a screen reader hears
 * it. With `label`, that sentence names the link; otherwise its text does.
 */
export function ExternalLink({
  href,
  label,
  title,
  className = "link",
  children,
}: {
  href: string;
  label?: string;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={className}
      title={title}
      aria-label={label ? `${label} (${NEW_TAB})` : undefined}
    >
      {children}
      <ArrowUpRight className="icon-inline ml-0.5 -mr-0.5 size-3.5 text-faint" />
      {label ? null : <span className="sr-only"> ({NEW_TAB})</span>}
    </a>
  );
}

/** Variants of the one button style; its CSS lives in globals.css (.btn). */
export const buttonVariants = cva("btn", {
  variants: {
    variant: { primary: "", secondary: "btn-quiet" },
    size: { md: "", sm: "btn-sm" },
  },
  defaultVariants: { variant: "primary", size: "md" },
});

/**
 * A link styled as a button. Primary is the section's one main action; the
 * rest are secondary. External links open a new tab and say so.
 */
export function ButtonLink({
  href,
  variant,
  size,
  external = false,
  className,
  children,
}: VariantProps<typeof buttonVariants> & {
  href: string;
  external?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const classes = cn(buttonVariants({ variant, size }), className);
  return external ? (
    <ExternalLink href={href} className={classes}>
      {children}
    </ExternalLink>
  ) : (
    <a href={href} className={classes}>
      {children}
    </a>
  );
}

const badgeVariants = cva("inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[0.8125rem] font-medium", {
  variants: {
    tone: {
      neutral: "border-rule bg-board text-dim",
      protected: "border-lamp/30 bg-lamp/5 text-lamp",
      live: "border-rule bg-board text-paper",
    },
  },
  defaultVariants: { tone: "neutral" },
});

const BADGE_DOT = { neutral: "bg-faint", protected: "bg-lamp", live: "bg-paper" } as const;

/** A short status label. The words carry the meaning; the dot only marks it. */
export function Badge({
  tone,
  className,
  children,
}: VariantProps<typeof badgeVariants> & { className?: string; children: ReactNode }) {
  return (
    <span className={cn(badgeVariants({ tone }), className)}>
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", BADGE_DOT[tone ?? "neutral"])} />
      {children}
    </span>
  );
}

/** A plain card: the one level of boxing the page allows. */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("panel", className)}>{children}</div>;
}

/** Technical detail kept on the page but out of the way: closed until asked for. */
export function Disclosure({
  summary = "Teknik ayrıntı",
  className = "",
  children,
}: {
  summary?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={`disclosure ${className}`}>
      <summary>{summary}</summary>
      <div className="mt-1.5 text-[0.75rem] leading-relaxed text-dim">{children}</div>
    </details>
  );
}

type Tone = "refused" | "error" | "ok" | "info";

const TONE: Record<Tone, { word: string; Icon: (props: IconProps) => ReactNode; icon: string }> = {
  // A refusal is the protection doing its job, so it is the one tone that may use amber.
  refused: { word: "Reddedildi", Icon: Shield, icon: "text-lamp" },
  error: { word: "Hata", Icon: CircleAlert, icon: "text-paper" },
  ok: { word: "Tamam", Icon: CircleCheck, icon: "text-paper" },
  info: { word: "Bilgi", Icon: Info, icon: "text-dim" },
};

/**
 * An outcome: an icon and a sentence beside a rule. The tone is carried by the
 * words and the icon as well as the rule, and the hidden word says it to a
 * screen reader. It adds no live region; the caller's region announces it.
 */
export function StatusNote({
  tone,
  title,
  children,
  className = "",
}: {
  tone: Tone;
  title: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const { word, Icon, icon } = TONE[tone];
  return (
    <div className={`note ${className}`} data-tone={tone}>
      <p className="flex items-start gap-2 text-[0.875rem] leading-snug font-medium text-paper">
        <Icon className={`mt-0.5 size-4 ${icon}`} />
        <span>
          <span className="sr-only">{word}: </span>
          {title}
        </span>
      </p>
      {children ? <div className="mt-2">{children}</div> : null}
    </div>
  );
}

/**
 * An address linked to the explorer. `roomy` shows all 42 characters from the
 * `md` breakpoint up; use it only where the column is wide enough for them.
 */
export function AddressLink({ address, roomy = false }: { address: Address; roomy?: boolean }) {
  return (
    <ExternalLink
      href={addressUrl(address)}
      className="link num text-[0.75rem] whitespace-nowrap"
      title={address}
      label={`${address} adresini explorer'da aç`}
    >
      {roomy ? (
        <>
          <span className="hidden md:inline">{address}</span>
          <span className="md:hidden">{shortHex(address, 8, 6)}</span>
        </>
      ) : (
        shortHex(address, 8, 6)
      )}
    </ExternalLink>
  );
}

/** A transaction hash linked to the explorer, always shortened (66 characters do not fit a phone). */
export function TxLink({ hash }: { hash: Hex }) {
  return (
    <ExternalLink
      href={txUrl(hash)}
      className="link num text-[0.75rem] whitespace-nowrap"
      title={hash}
      label={`${hash} işlemini explorer'da aç`}
    >
      {shortHex(hash, 10, 8)}
    </ExternalLink>
  );
}
