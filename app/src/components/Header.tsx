import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  Check,
  CircleDollarSign,
  Coins,
  KeyRound,
  Layers,
  Link2,
  LockOpen,
  MountainSnow,
  ShieldCheck,
  Sunrise,
} from "lucide-react";
import { addressUrl, fuji } from "@/config/contracts";
import { fmtFee, fmtPercent } from "@/lib/format";
import { ratioAtTicks } from "@/lib/price";
import { FlowDiagram } from "./FlowDiagram";
import { HeroLive } from "./HeroLive";
import { HeroShader } from "./HeroShader";
import { BlurFade } from "./magicui/blur-fade";
import SpotlightCard from "./reactbits/SpotlightCard";
import { Marquee } from "./magicui/marquee";
import { NumberTicker } from "./magicui/number-ticker";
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
/** The demo transactions: every receipt except the deploy (README counts them the same way). */
const DEMO_TX = fuji.receipts.filter((receipt) => receipt.kind !== "deploy").length;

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
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5">
      <div className="mx-auto flex h-14 max-w-[1180px] items-center gap-4 rounded-full border border-rule bg-board/90 px-4 shadow-lg shadow-paper/5 backdrop-blur sm:gap-6 sm:px-5">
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

/** Facts for the moving strip; each is shown, with its evidence, in a section below. */
const TICKER = [
  `±${fuji.session.bandTicks} tick bant`,
  `Korumada LP ücreti ${FEE_PROTECTED}`,
  `Açıkken LP ücreti ${FEE_OPEN}`,
  "Likidite çekme her zaman açık",
  `${DEMO_TX} demo işlemi zincirde`,
  "Mock yok",
];

/** The front door: what Seans is in one line, the live state beside it, and where to try it. */
export function Hero() {
  const verified = fuji.hook?.verified ? fuji.hook : null;
  const facts = [
    verified ? "Kaynak kodu Snowtrace'te doğrulandı" : null,
    `${DEMO_TX} demo işlemi zincirde, explorer bağlantısıyla`,
    "Mock yok: token'lar, fiyat akışı ve DEX gerçek",
    "Cüzdan gerekmez",
  ].filter((fact): fact is string => fact !== null);

  return (
    <section aria-labelledby="hero-title" className="hero-wash relative">
      <HeroShader />
      <div aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0" />
      <div className="relative mx-auto grid max-w-[1180px] items-center gap-x-12 gap-y-12 px-5 pt-14 pb-14 sm:px-8 sm:pt-20 sm:pb-20 lg:grid-cols-12">
        <BlurFade className="lg:col-span-7" duration={0.5}>
          <Badge tone="protected">
            <span lang="en">Uniswap v4 hook</span> · Avalanche Fuji&apos;de canlı
          </Badge>
          <h1
            id="hero-title"
            className="mt-6 max-w-[13ch] text-[clamp(2.75rem,6.2vw,4.75rem)] leading-[0.98] font-bold tracking-[-0.035em] [font-stretch:92%] text-balance"
          >
            Piyasa kapalıyken de <span className="mark">kuralı olan</span> havuz.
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
        </BlurFade>
        <BlurFade className="lg:col-span-5" delay={0.15} duration={0.6}>
          <HeroLive />
        </BlurFade>
      </div>

      {/* The same facts as the list above and the sections below, moving: decoration, so hidden from a screen reader. */}
      <div className="surface-dark relative bg-ink">
        <p className="sr-only">
          Üzerinde çalıştığı altyapı: {STACK.map(({ name, role }) => `${name} (${role})`).join(", ")}.
        </p>
        <Marquee aria-hidden="true" pauseOnHover className="py-4 [--duration:45s] [--gap:3rem]">
          {STACK.map(({ icon: Icon, name, role }) => (
            <span key={name} className="inline-flex items-center gap-2.5 text-[0.9375rem] whitespace-nowrap">
              <Icon aria-hidden="true" className="size-4 text-lamp" />
              <span className="font-medium text-paper">{name}</span>
              <span className="text-dim">{role}</span>
            </span>
          ))}
          {TICKER.map((fact) => (
            <span key={fact} className="inline-flex items-center gap-2.5 text-[0.9375rem] whitespace-nowrap text-dim">
              <span className="size-1.5 rounded-full bg-lamp" />
              {fact}
            </span>
          ))}
        </Marquee>
      </div>
    </section>
  );
}

/**
 * A small drawing of the band around the reference. One band half-height is
 * 75 ticks, so the left spike (24 to 302 ticks) is drawn at the real scale;
 * the right one shows what the rule does and is a sketch.
 */
function BandSketch({ variant }: { variant: "free" | "banded" }) {
  return (
    <svg viewBox="0 0 320 112" aria-hidden="true" className="mt-5 block w-full">
      <rect x="0" y="64" width="320" height="28" className={variant === "banded" ? "fill-lamp/15" : "fill-raise"} />
      <line x1="0" y1="64" x2="320" y2="64" strokeDasharray="4 4" className={variant === "banded" ? "stroke-lamp" : "stroke-edge"} />
      <line x1="0" y1="92" x2="320" y2="92" strokeDasharray="4 4" className={variant === "banded" ? "stroke-lamp" : "stroke-edge"} />
      <line x1="0" y1="78" x2="320" y2="78" className="stroke-edge" />
      {variant === "free" ? (
        <>
          <polyline
            fill="none"
            strokeWidth="2"
            strokeLinejoin="round"
            className="stroke-paper"
            points="0,76 30,74 60,75 90,73 118,74 122,22 150,26 175,40 195,60 215,70 250,74 290,72 320,74"
          />
          <circle cx="122" cy="22" r="3.5" className="fill-paper" />
          <text x="132" y="20" fontSize="10" className="num fill-paper">
            302 tick
          </text>
        </>
      ) : (
        <>
          <polyline
            fill="none"
            strokeWidth="2"
            strokeLinejoin="round"
            className="stroke-paper"
            points="0,76 30,74 60,75 90,70 118,67 150,68 175,71 195,74 215,77 250,81 290,78 320,79"
          />
          <line x1="118" y1="67" x2="122" y2="30" strokeWidth="2" strokeDasharray="3 3" className="stroke-lamp" />
          <path d="M117 25 l10 10 M127 25 l-10 10" strokeWidth="2" strokeLinecap="round" className="stroke-lamp" />
          <text x="134" y="33" fontSize="10" className="fill-lamp">
            reddedildi
          </text>
        </>
      )}
      <text x="316" y="60" fontSize="9" textAnchor="end" className="num fill-faint">
        +75
      </text>
      <text x="316" y="104" fontSize="9" textAnchor="end" className="num fill-faint">
        −75
      </text>
      <text x="4" y="104" fontSize="9" className="fill-faint">
        Cuma 22:00 UTC
      </text>
    </svg>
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
      <BlurFade inView duration={0.5} className="mt-8 grid gap-4 md:grid-cols-2">
        <Card className="p-6 sm:p-7">
          <p className="eyebrow">KURALSIZ HAVUZ · BU HAFTA SONU, ANA AĞ</p>
          <BandSketch variant="free" />
          <p className="num mt-5 text-[2.5rem] leading-none font-medium text-paper">≈ %3</p>
          <p className="mt-4 text-[0.9375rem] leading-relaxed text-dim">
            4 Aralık Cuma 22:46 UTC&apos;de, FX kapanışından 46 dakika sonra, 639 USDC&apos;lik tek bir alım
            Avalanche ana ağındaki kancasız bir <span lang="en">EURC/USDC</span> havuzunu son{" "}
            <span lang="en">Chainlink</span> fiyatından 24 tick&apos;ten 302 tick&apos;e, yaklaşık %3 uzağa taşıdı.
            Çizim bu sıçramayı gerçek ölçüsünde gösterir.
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
          <BandSketch variant="banded" />
          <p className="num mt-5 text-[2.5rem] leading-none font-medium text-paper">±{BAND_PERCENT}</p>
          <p className="mt-4 text-[0.9375rem] leading-relaxed text-dim">
            Takas, referansın ±{fuji.session.bandTicks} tick çevresindeki bantta bitmek zorundadır; bandın
            dışında başlayan takas yalnızca referansa yaklaşabilir. Bandı zorlayan takas geri alınır, havuz
            fiyatı değişmez. Çizim temsilidir.
          </p>
          <p className="mt-4 text-[0.875rem]">
            <a href="#kirmayi-dene" className="link inline-flex items-center gap-1.5">
              Aşağıda kendiniz deneyin <ArrowRight aria-hidden="true" className="size-3.5" />
            </a>
          </p>
        </Card>
      </BlurFade>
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
            <BlurFade inView delay={index * 0.1} duration={0.5} className="h-full">
              <SpotlightCard
                theme="light"
                spotlightColor="var(--color-lamp)"
                className="h-full border border-rule"
              >
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex size-10 items-center justify-center rounded-lg bg-raise">
                  <Icon aria-hidden="true" className={`size-5 ${step.protected ? "text-lamp" : "text-paper"}`} />
                </span>
                <span className="num text-[0.75rem] text-faint">{String(index + 1).padStart(2, "0")}</span>
              </div>
              <p className="mt-5 text-[0.8125rem] font-medium text-dim">{step.when}</p>
              <h3 className="mt-1 text-[1.125rem] font-semibold tracking-[-0.01em]">{step.title}</h3>
              <p className="mt-2 text-[0.9375rem] leading-relaxed text-dim">{step.text}</p>
              </SpotlightCard>
            </BlurFade>
          </li>
        ))}
      </ol>
      <BlurFade inView duration={0.5} className="mt-4">
        <FlowDiagram />
      </BlurFade>
      <p className="mt-3 text-[0.875rem] leading-relaxed text-dim">
        Her takasta PoolManager kancayı çağırır; kanca, kapanıştan önce dondurulan Chainlink turuna bakar ve
        takası geçirir ya da geri alır.
      </p>
    </section>
  );
}

/** The hook's fixed numbers, from the deployment config; nothing here is measured or typed by hand. */
export function Stats() {
  const items = [
    { value: fuji.session.closureLength / 3600, prefix: "", unit: "saat", label: "Hafta sonu kapalı pencere" },
    { value: fuji.session.bandTicks, prefix: "±", unit: "tick", label: "Referansın iki yanındaki bant" },
    { value: DEMO_TX, prefix: "", unit: "işlem", label: "Zincirdeki demo işlemi, explorer bağlantısıyla" },
    { value: 0, prefix: "", unit: "mock", label: "Token, fiyat akışı ve DEX gerçek" },
  ];

  return (
    <section aria-label="Sayılarla Seans" className="mx-auto max-w-[1180px] px-5 pb-16 sm:px-8 sm:pb-20">
      <BlurFade inView duration={0.5}>
        <dl className="panel cells grid-cols-2 overflow-hidden lg:grid-cols-4">
          {items.map((item) => (
            <div key={item.unit} className="flex flex-col-reverse gap-2 px-6 py-6">
              <dt className="text-[0.875rem] leading-snug text-dim">{item.label}</dt>
              <dd className="num text-[2.25rem] leading-none font-medium text-paper">
                {item.prefix}
                {item.value > 0 ? (
                  <NumberTicker value={item.value} className="tracking-normal text-paper" />
                ) : (
                  item.value
                )}
                <span className="ml-2 text-[0.875rem] font-normal text-faint">{item.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      </BlurFade>
    </section>
  );
}

/** What the hook cannot do. Each line restates a fact shown, with its evidence, in a section above. */
export function Trust() {
  const items = [
    {
      icon: LockOpen,
      title: "LP çıkışını engelleyemez",
      text: "İki likidite çekme izni de kapalıdır; PoolManager çekimde kancayı hiç çağırmaz.",
    },
    {
      icon: Coins,
      title: "Token tutmaz",
      text: "Kancada bakiye durmaz; takas ve likidite organizatörün Uniswap v4 sözleşmelerinden geçer.",
    },
    {
      icon: KeyRound,
      title: "Sahibi yoktur",
      text: "Sahip, durdurma düğmesi ve yükseltme yolu yoktur.",
    },
    ...(fuji.hook?.verified
      ? [
          {
            icon: BadgeCheck,
            title: "Kodu açıktır",
            text: "Kaynak kodu Snowtrace'te doğrulanmıştır; izinleri adresinden okunur.",
          },
        ]
      : []),
  ];

  return (
    <section aria-labelledby="guven-title" className="border-t border-rule">
      <div className="mx-auto grid max-w-[1180px] gap-x-10 gap-y-8 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:py-20">
        <header className="lg:col-span-4">
          <p className="eyebrow">GÜVEN</p>
          <h2 id="guven-title" className="section-title mt-3">
            Kancanın yapamadıkları
          </h2>
          <p className="prose-tr mt-5 text-[0.9375rem]">
            Bir kancaya güvenmek, neyi yapamayacağını bilmekle başlar. Hepsi yukarıdaki bölümlerde kanıtıyla
            duruyor.
          </p>
        </header>
        <ul className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
          {items.map(({ icon: Icon, title, text }, index) => (
            <li key={title}>
              <BlurFade inView delay={index * 0.08} duration={0.5} className="h-full">
                <SpotlightCard theme="light" spotlightColor="var(--color-lamp)" className="h-full border border-rule">
                  <span className="inline-flex size-10 items-center justify-center rounded-lg bg-raise">
                    <Icon aria-hidden="true" className="size-5 text-paper" />
                  </span>
                  <h3 className="mt-5 text-[1.125rem] font-semibold tracking-[-0.01em]">{title}</h3>
                  <p className="mt-2 text-[0.9375rem] leading-relaxed text-dim">{text}</p>
                </SpotlightCard>
              </BlurFade>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
