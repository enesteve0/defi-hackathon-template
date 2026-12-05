import { BreakIt } from "@/components/BreakIt";
import { Faq } from "@/components/Faq";
import { ClosingCta, Footer } from "@/components/Footer";
import { Hero, HowItWorks, Problem, SiteHeader, Stats, Trust } from "@/components/Header";
import { ScrollProgress } from "@/components/magicui/scroll-progress";
import { Limits } from "@/components/Limits";
import { Permissions } from "@/components/Permissions";
import { Receipts } from "@/components/Receipts";
import { Rehearsal } from "@/components/Rehearsal";
import { StatusCard } from "@/components/StatusCard";
import { WalletActions } from "@/components/WalletActions";
import { Section } from "@/components/ui";

export default function Home() {
  return (
    <>
      <ScrollProgress className="bg-lamp bg-none" />
      <SiteHeader />
      <main id="icerik" tabIndex={-1} className="flex-1 outline-none">
        <Hero />
        <Problem />
        <Stats />
        <HowItWorks />
        <StatusCard />

        <div className="mt-16 sm:mt-24">
          <Section
            id="kirmayi-dene"
            index="02"
            title="Kırmayı dene"
            lead="Bandı zorlayın: bir yön seçin, büyük bir tutar girin ve takasın geçip geçmediğine bakın. Kanca reddederse nedeni, başlangıç ve bitiş fiyatlarıyla birlikte gösterilir."
          >
            <BreakIt />
          </Section>

          <Section
            id="cuzdan"
            index="03"
            title="Gerçek takas ve likidite çekme"
            lead="Cüzdanınızla takas yapabilir veya demo pozisyonundan likidite çekimini cüzdansız deneyebilirsiniz."
          >
            <WalletActions />
          </Section>

          <Section
            id="makbuzlar"
            index="04"
            title="Makbuzlar"
            lead="Bu sayfada anlatılan her adımın zincirdeki işlemi. Hiçbiri elle yazılmış bir sonuç değildir; bağlantılar explorer'a gider."
          >
            <Receipts />
          </Section>

          <Section
            id="izinler"
            index="05"
            title="Kanca izinleri"
            lead="Kancanın neye karışabildiği bir söz değil, adresine yazılı bir gerçektir. Likidite çekme izinleri kapalıysa kanca, LP'nin çıkışında hiç çağrılmaz."
          >
            <Permissions />
          </Section>

          <Section
            id="prova"
            index="06"
            title="Operatör provası"
            lead="Kural canlıya çıkmadan önce, başka bir havuzda gerçekleşmiş hafta sonu takaslarının üzerinde denendi."
          >
            <Rehearsal />
          </Section>

          <Section
            id="sinirlar"
            index="07"
            title="Dürüst sınırlar"
            lead="Seans'ın yapmadığı, garanti etmediği ve bilerek basit bıraktığı şeyler."
          >
            <Limits />
          </Section>
        </div>
        <Trust />
        <Faq />
        <ClosingCta />
      </main>
      <Footer />
    </>
  );
}
