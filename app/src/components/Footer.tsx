import { ArrowRight } from "lucide-react";
import { addressUrl, fuji } from "@/config/contracts";
import { CtaShader } from "./CtaShader";
import { BlurFade } from "./magicui/blur-fade";
import { ButtonLink, ExternalLink } from "./ui";

/** One last way in, for a reader who scrolled past everything. */
export function ClosingCta() {
  return (
    <section aria-labelledby="kapanis-title" className="surface-dark hero-wash relative overflow-hidden bg-ink">
      <CtaShader />
      <BlurFade inView duration={0.5} className="relative mx-auto flex max-w-[1180px] flex-col items-center px-5 py-16 text-center sm:px-8 sm:py-24">
        <h2 id="kapanis-title" className="section-title max-w-[18ch] text-balance">
          Bandı kendiniz zorlayın.
        </h2>
        <p className="prose-tr mt-4 max-w-[34rem]">
          Cüzdan gerekmez: bir tutar girin, kancanın cevabını zincirden okuyun.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <ButtonLink href="#kirmayi-dene">
            Takası önizle <ArrowRight aria-hidden="true" className="size-4" />
          </ButtonLink>
          <ButtonLink href="#makbuzlar" variant="secondary">
            Zincirdeki makbuzlar
          </ButtonLink>
        </div>
      </BlurFade>
    </section>
  );
}

/** Closing strip: where this runs and that nothing here is worth money. */
export function Footer() {
  return (
    <footer className="surface-dark border-t border-rule bg-ink">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-6 px-5 py-10 sm:px-8 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-[1.0625rem] font-semibold tracking-[-0.01em]">Seans</p>
          <p className="mt-2 text-[0.8125rem] text-dim">
            4Vision × Team1 Türkiye DeFi Hackathon · Avalanche Fuji · <span className="num">{fuji.chainId}</span>
          </p>
          {fuji.hook ? (
            <p className="mt-2 text-[0.8125rem]">
              <ExternalLink href={`${addressUrl(fuji.hook.address)}#code`}>Kanca sözleşmesi Snowtrace&apos;te</ExternalLink>
            </p>
          ) : null}
        </div>
        <p className="max-w-[40rem] text-[0.8125rem] leading-relaxed text-dim md:text-right">
          Avalanche Fuji test ağında çalışır; buradaki token&apos;ların gerçek değeri yoktur. Bu
          sayfanın bir sunucusu yoktur: zinciri yalnızca herkese açık Fuji JSON-RPC uçlarından okur
          (önce Avalanche&apos;ın kendi ucu; yanıt vermezse publicnode, sonra dRPC).
        </p>
      </div>
    </footer>
  );
}
