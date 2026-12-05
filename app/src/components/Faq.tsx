"use client";

import * as Accordion from "@radix-ui/react-accordion";
import { ChevronDown } from "lucide-react";
import { BlurFade } from "./magicui/blur-fade";

/** Each answer restates something the page shows elsewhere; nothing new is claimed here. */
const QUESTIONS = [
  {
    q: "Likiditemi her zaman çekebilir miyim?",
    a: "Evet. Kancanın iki likidite çekme izni de kapalıdır; PoolManager likidite çekilirken kancayı hiç çağırmaz. Koruma devredeyken %10'luk bir çekimi yukarıda cüzdansız deneyebilirsiniz.",
  },
  {
    q: "Kanca fonları tutuyor mu, bir sahibi var mı?",
    a: "Hayır. Kanca token tutmaz; sahibi, durdurma düğmesi ve yükseltme yolu yoktur. Kaynak kodu Snowtrace'te doğrulanmıştır.",
  },
  {
    q: "Referans fiyat nereden geliyor?",
    a: "Kapanıştan önce yayımlanan son Chainlink EUR/USD turundan. Kanca bu turu zincirde dondurur; kapalı pencere boyunca bant onun çevresinde kalır.",
  },
  {
    q: "Bant neden ±75 tick?",
    a: "75 tick bir demo ayarıdır; kalibre edilmiş bir öneri değildir. Operatör provası bölümü, farklı genişliklerin gerçek hafta sonu takaslarında ne yapacağını gösterir.",
  },
  {
    q: "Bu demoda mock var mı?",
    a: "Yok. Token'lar Circle'ın Fuji dağıtımları, fiyat akışı Chainlink'in, DEX sözleşmeleri organizatörlerin.",
  },
  {
    q: "Cüzdan gerekiyor mu?",
    a: "Takas önizlemesi ve çekim simülasyonu için hayır. Zincire gerçek bir takas göndermek için tarayıcıda Core ya da MetaMask gerekir.",
  },
] as const;

export function Faq() {
  return (
    <section aria-labelledby="sss-title" className="border-t border-rule">
      <div className="mx-auto grid max-w-[1180px] gap-x-10 gap-y-8 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:py-20">
        <header className="lg:col-span-4">
          <p className="eyebrow">SIK SORULANLAR</p>
          <h2 id="sss-title" className="section-title mt-3">
            Kısa cevaplar
          </h2>
        </header>
        <BlurFade inView duration={0.5} className="lg:col-span-8">
        <Accordion.Root type="single" collapsible className="panel divide-y divide-rule">
          {QUESTIONS.map(({ q, a }) => (
            <Accordion.Item key={q} value={q}>
              <Accordion.Header>
                <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[1rem] font-medium text-paper sm:px-6">
                  {q}
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 shrink-0 text-faint transition-transform group-data-[state=open]:rotate-180"
                  />
                </Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Content className="accordion-content overflow-hidden">
                <p className="px-5 pb-5 text-[0.9375rem] leading-relaxed text-dim sm:px-6">{a}</p>
              </Accordion.Content>
            </Accordion.Item>
          ))}
        </Accordion.Root>
        </BlurFade>
      </div>
    </section>
  );
}
