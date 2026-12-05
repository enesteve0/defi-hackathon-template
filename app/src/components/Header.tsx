import {
  ArrowRight,
  CalendarClock,
  Check,
  CircleDollarSign,
  Layers,
  Link2,
  MountainSnow,
  ShieldCheck,
  Sunrise,
} from "lucide-react";
import { addressUrl, fuji } from "@/config/contracts";
import { fmtFee, fmtPercent } from "@/lib/format";
import { ratioAtTicks } from "@/lib/price";
import { HeroLive } from "./HeroLive";
import { Badge, ButtonLink, Card, ExternalLink } from "./ui";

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
const BAND_PERCENT = fmtPercent(ratioAtTicks(fuji.session.bandTicks) - 1, 2);

/** The weekend's real example on Avalanche mainnet, from README section 5. */
const MAINNET_EXAMPLE_TX =
  "https://snowtrace.io/tx/0xce7b064b3f1178c3dd420ade3489bc271693c4a2babe81ee26a090dfb0e0fd4f";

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

const STACK = [
  { icon: Layers, name: "Uniswap v4", role: "kanca (hook)" },
  { icon: Link2, name: "Chainlink", role: "EUR/USD fiyat akışı" },
  { icon: MountainSnow, name: "Avalanche", role: "Fuji C-Chain" },
  { icon: CircleDollarSign, name: "Circle", role: "USDC ve EURC" },
] as const;

/** The front door: what Seans is in one line, the live state beside it, and where to try it. */
export function Hero() {
  const verified = fuji.hook?.verified ? fuji.hook : null;
  const facts = [
    verified ? "Kaynak kodu Snowtrace'te doğrulandı" : null,
    `${fuji.receipts.length} işlem zincirde, explorer bağlantısıyla`,
    "Mock yok: token'lar, fiyat akışı ve DEX gerçek",
    "Cüzdan gerekmez",
  ].filter((fact): fact is string => fact !== null);

  return (
    <section aria-labelledby="hero-title" className="hero-wash border-b border-rule">
      <div className="mx-auto grid max-w-[1180px] items-center gap-x-12 gap-y-12 px-5 pt-14 pb-12 sm:px-8 sm:pt-20 sm:pb-14 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Badge tone="protected">
            <span lang="en">Uniswap v4 hook</span> · Avalanche Fuji&apos;de canlı
          </Badge>
          <h1
            id="hero-title"
            className="mt-6 max-w-[14ch] text-[clamp(2.375rem,5.4vw,4rem)] leading-[1.03] font-semibold tracking-[-0.03em] text-balance"
          >
            Piyasa kapalıyken de kuralı olan havuz.
          </h1>
          <p className="prose-tr mt-6 max-w-[36rem] text-[1.125rem] text-pretty">
            FX piyasası kapalıyken <span lang="en">EURC/USDC</span> havuzunu son{" "}
            <span lang="en">Chainlink</span> fiyatının çevresinde tutan bir <span lang="en">Uniswap v4</span>{" "}
            kancası. Canlı kart ve aşağıdaki her sayı zincirden okunuyor.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <ButtonLink href="#kirmayi-dene">
              Takası önizle <ArrowRight aria-hidden="true" className="size-4" />
            </ButtonLink>
            {verified ? (
              <ButtonLink href={`${addressUrl(verified.address)}#code`} variant="secondary" external>
                Doğrulanmış kod
              </ButtonLink>
            ) : null}
          </div>
          <ul className="mt-8 grid gap-x-6 gap-y-2.5 text-[0.875rem] text-dim sm:grid-cols-2">
            {facts.map((fact) => (
              <li key={fact} className="flex items-start gap-2">
                <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-paper" />
                {fact}
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:col-span-5">
          <HeroLive />
        </div>
      </div>

      <div className="mx-auto max-w-[1180px] px-5 pb-10 sm:px-8">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-rule pt-6 text-[0.875rem]">
          <p className="text-faint">Üzerinde çalıştığı altyapı</p>
          <ul className="flex flex-wrap items-center gap-x-8 gap-y-3">
            {STACK.map(({ icon: Icon, name, role }) => (
              <li key={name} className="inline-flex items-center gap-2">
                <Icon aria-hidden="true" className="size-4 text-dim" />
                <span lang="en" className="font-medium text-paper">
                  {name}
                </span>
                <span className="text-dim">{role}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** Why it is needed: one real weekend swap on a pool with no rule, beside the same hours with the rule. */
export function Problem() {
  return (
    <section aria-labelledby="sorun-title" className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8 sm:py-20">
      <p className="eyebrow">NEDEN GEREKLİ</p>
      <h2 id="sorun-title" className="section-title mt-3 max-w-[24ch] text-balance">
        FX piyasası hafta sonu yaklaşık 48 saat kapanır. Havuz kapanmaz.
      </h2>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <Card className="p-6 sm:p-7">
          <p className="eyebrow">KURALSIZ HAVUZ · BU HAFTA SONU, ANA AĞ</p>
          <p className="num mt-5 text-[2.5rem] leading-none font-medium text-paper">≈ %3</p>
          <p className="mt-4 text-[0.9375rem] leading-relaxed text-dim">
            4 Aralık Cuma 22:46 UTC&apos;de, FX kapanışından 46 dakika sonra, 639 USDC&apos;lik tek bir alım
            Avalanche ana ağındaki kancasız bir <span lang="en">EURC/USDC</span> havuzunu son{" "}
            <span lang="en">Chainlink</span> fiyatından 24 tick&apos;ten 302 tick&apos;e, yaklaşık %3 uzağa taşıdı.
          </p>
          <p className="mt-4 text-[0.875rem]">
            <ExternalLink href={MAINNET_EXAMPLE_TX}>İşlemi Snowtrace&apos;te gör</ExternalLink>
          </p>
        </Card>
        <Card className="border-lamp/40 p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="eyebrow">SEANS&apos;LI HAVUZ · AYNI PENCERE</p>
            <Badge tone="protected">Koruma</Badge>
          </div>
          <p className="num mt-5 text-[2.5rem] leading-none font-medium text-paper">±{BAND_PERCENT}</p>
          <p className="mt-4 text-[0.9375rem] leading-relaxed text-dim">
            Takas, referansın ±{fuji.session.bandTicks} tick çevresindeki bantta bitmek zorundadır; bandın
            dışında başlayan takas yalnızca referansa yaklaşabilir. Bandı zorlayan takas geri alınır, havuz
            fiyatı değişmez.
          </p>
          <p className="mt-4 text-[0.875rem]">
            <a href="#kirmayi-dene" className="link inline-flex items-center gap-1.5">
              Aşağıda kendiniz deneyin <ArrowRight aria-hidden="true" className="size-3.5" />
            </a>
          </p>
        </Card>
      </div>
    </section>
  );
}

/** How it works in three steps, from the hook's own calendar and fees. */
export function HowItWorks() {
  const steps = [
    {
      icon: CalendarClock,
      when: "Cuma 22:00 UTC",
      title: "Piyasa kapanır",
      text: "Kapanıştan önce yayımlanan son Chainlink EUR/USD turu, bu kapanışın referansı olarak zincirde dondurulur.",
      protected: false,
    },
    {
      icon: ShieldCheck,
      when: "Kapalı pencere",
      title: "Bant uygulanır",
      text: `Takas, referansın ±${fuji.session.bandTicks} tick bandında bitmeli; dışarıda başlayan takas aynı tarafta kalıp referansa yaklaşmalı. LP ücreti ${FEE_PROTECTED}.`,
      protected: true,
    },
    {
      icon: Sunrise,
      when: "Pazar 22:00 UTC sonrası",
      title: "Piyasa açılır",
      text: `Açılıştan sonra yeni bir Chainlink turu gelince bant kalkar, LP ücreti ${FEE_OPEN} olur. Likidite çekme hiçbir zaman engellenmez.`,
      protected: false,
    },
  ];

  return (
    <section aria-labelledby="nasil-title" className="mx-auto max-w-[1180px] px-5 pb-16 sm:px-8 sm:pb-20">
      <p className="eyebrow">NASIL ÇALIŞIR</p>
      <h2 id="nasil-title" className="section-title mt-3">
        Bir kapanış, üç adım.
      </h2>
      <ol className="mt-8 grid gap-4 md:grid-cols-3">
        {steps.map(({ icon: Icon, ...step }, index) => (
          <li key={step.title}>
            <Card className="h-full p-6 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex size-10 items-center justify-center rounded-lg bg-raise">
                  <Icon aria-hidden="true" className={`size-5 ${step.protected ? "text-lamp" : "text-paper"}`} />
                </span>
                <span className="num text-[0.75rem] text-faint">{String(index + 1).padStart(2, "0")}</span>
              </div>
              <p className="mt-5 text-[0.8125rem] font-medium text-dim">{step.when}</p>
              <h3 className="mt-1 text-[1.125rem] font-semibold tracking-[-0.01em]">{step.title}</h3>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-dim">{step.text}</p>
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}
