import { addressUrl, fuji } from "@/config/contracts";
import { fmtFee } from "@/lib/format";
import { ArrowRight, Check } from "./icons";
import { Badge, ButtonLink, Card } from "./ui";

const NAV_ITEMS = [
  { href: "#durum", index: "01", label: "Durum" },
  { href: "#kirmayi-dene", index: "02", label: "Kırmayı dene" },
  { href: "#cuzdan", index: "03", label: "Takas" },
  { href: "#makbuzlar", index: "04", label: "Makbuzlar" },
  { href: "#izinler", index: "05", label: "İzinler" },
  { href: "#prova", index: "06", label: "Prova" },
  { href: "#sinirlar", index: "07", label: "Sınırlar" },
] as const;

const FEE_PROTECTED = fmtFee(fuji.session.feeProtected);
const FEE_OPEN = fmtFee(fuji.session.feeOpen);

/** The mark: the band gauge in miniature (two band edges, the pool price between them). */
function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="size-8 shrink-0">
      <rect width="32" height="32" rx="8" className="fill-paper" />
      <rect x="5" y="15.5" width="22" height="1" className="fill-faint" />
      <rect x="8" y="10" width="1.5" height="12" rx="0.75" className="fill-ink" />
      <rect x="22.5" y="10" width="1.5" height="12" rx="0.75" className="fill-ink" />
      <circle cx="18.5" cy="16" r="3.5" className="fill-lamp" />
    </svg>
  );
}

/** Sticky top bar: the brand, the seven section links and the network. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-ink/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center gap-4 px-5 sm:gap-6 sm:px-8">
        <p className="flex shrink-0 items-center gap-2.5">
          <LogoMark />
          <span className="text-[1.0625rem] font-semibold tracking-[-0.01em]">Seans</span>
        </p>
        <nav aria-label="Sayfa bölümleri" className="min-w-0 flex-1 overflow-x-auto">
          <ul className="flex items-center gap-0.5 whitespace-nowrap">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className="inline-flex items-baseline gap-1.5 rounded-md px-2.5 py-1.5 text-[0.875rem] text-dim transition-colors hover:bg-raise hover:text-paper"
                >
                  <span className="num text-[0.75rem] text-faint">{item.index}</span>
                  <span>{item.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="hidden shrink-0 lg:block">
          <Badge tone="live">
            Avalanche Fuji · <span className="num">{fuji.chainId}</span>
          </Badge>
        </div>
      </div>
    </header>
  );
}

/** The front door: what Seans is, in one line, and where to try it. */
export function Hero() {
  const verified = fuji.hook?.verified ? fuji.hook : null;
  const facts = [
    verified ? "Kaynak kodu Snowtrace'te doğrulandı" : null,
    `${fuji.receipts.length} işlem zincirde, explorer bağlantısıyla`,
    "Mock yok: token'lar, fiyat akışı ve DEX gerçek",
    "Cüzdan gerekmez",
  ].filter((fact): fact is string => fact !== null);

  return (
    <section
      aria-labelledby="hero-title"
      className="mx-auto flex max-w-[1180px] flex-col items-center px-5 pt-14 pb-12 text-center sm:px-8 sm:pt-20 sm:pb-16"
    >
      <Badge tone="protected">
        <span lang="en">Uniswap v4 hook</span> · Avalanche Fuji&apos;de canlı
      </Badge>
      <h1
        id="hero-title"
        className="mt-6 max-w-[18ch] text-[clamp(2.375rem,6vw,4.5rem)] leading-[1.02] font-semibold tracking-[-0.03em] text-balance"
      >
        Piyasa kapalıyken de kuralı olan havuz.
      </h1>
      <p className="prose-tr mt-6 max-w-[40rem] text-[1.125rem] text-pretty">
        FX piyasası kapalıyken <span lang="en">EURC/USDC</span> havuzunu son <span lang="en">Chainlink</span>{" "}
        fiyatının çevresinde tutan bir <span lang="en">Uniswap v4</span> kancası. Aşağıdaki her sayı zincirden
        canlı okunuyor.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <ButtonLink href="#kirmayi-dene">
          Takası önizle <ArrowRight className="size-4" />
        </ButtonLink>
        {verified ? (
          <ButtonLink href={`${addressUrl(verified.address)}#code`} variant="secondary" external>
            Doğrulanmış kod
          </ButtonLink>
        ) : null}
      </div>
      <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2.5 text-[0.875rem] text-dim">
        {facts.map((fact) => (
          <li key={fact} className="inline-flex items-center gap-2">
            <Check className="size-4 text-paper" />
            {fact}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** How it works in three steps, from the hook's own calendar and fees. */
export function HowItWorks() {
  const steps = [
    {
      when: "Cuma 22:00 UTC",
      title: "Piyasa kapanır",
      text: "Kapanıştan önce yayımlanan son Chainlink EUR/USD turu, bu kapanışın referansı olarak zincirde dondurulur.",
      protected: false,
    },
    {
      when: "Kapalı pencere",
      title: "Bant uygulanır",
      text: `Takas, referansın ±${fuji.session.bandTicks} tick bandında bitmeli; dışarıda başlayan takas aynı tarafta kalıp referansa yaklaşmalı. LP ücreti ${FEE_PROTECTED}.`,
      protected: true,
    },
    {
      when: "Pazar 22:00 UTC sonrası",
      title: "Piyasa açılır",
      text: `Açılıştan sonra yeni bir Chainlink turu gelince bant kalkar, LP ücreti ${FEE_OPEN} olur. Likidite çekme hiçbir zaman engellenmez.`,
      protected: false,
    },
  ];

  return (
    <section aria-labelledby="nasil-title" className="mx-auto max-w-[1180px] px-5 pb-16 sm:px-8 sm:pb-20">
      <h2 id="nasil-title" className="text-[1.25rem] font-semibold tracking-[-0.01em]">
        Nasıl çalışır
      </h2>
      <ol className="mt-5 grid gap-4 md:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title}>
            <Card className="h-full p-6">
              <div className="flex items-center justify-between gap-3">
                <span className="num text-[0.75rem] text-faint">{String(index + 1).padStart(2, "0")}</span>
                {step.protected ? <Badge tone="protected">Koruma</Badge> : null}
              </div>
              <p className="mt-4 text-[0.8125rem] font-medium text-dim">{step.when}</p>
              <h3 className="mt-1 text-[1.125rem] font-semibold tracking-[-0.01em]">{step.title}</h3>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-dim">{step.text}</p>
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}
