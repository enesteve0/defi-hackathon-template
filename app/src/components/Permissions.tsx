import { addressUrl, fuji } from "@/config/contracts";
import {
  EXPECTED_BITS,
  EXPECTED_MASK,
  HOOK_FLAGS,
  REMOVE_LIQUIDITY_BITS,
  isBitSet,
  maskToBinary,
  permissionMask,
  type HookFlagName,
} from "@/lib/permissions";
import { Check } from "./icons";
import { ExternalArrow, HookPending, StatusNote } from "./ui";

/** What each callback would let a hook do. For the three Seans uses, what it does with it. */
const MEANING: Record<HookFlagName, string> = {
  beforeInitialize: "Havuz kurulmadan önce çağrılır. Seans: yalnızca kendi havuzunun kurulmasına izin verir.",
  afterInitialize: "Havuz kurulduktan sonra çağrılır.",
  beforeAddLiquidity: "Likidite eklenmeden önce çağrılır.",
  afterAddLiquidity: "Likidite eklendikten sonra çağrılır.",
  beforeRemoveLiquidity: "Likidite çekilmeden önce çağrılır; çekimi durdurabilirdi.",
  afterRemoveLiquidity: "Likidite çekildikten sonra çağrılır; çekimi geri çevirebilirdi.",
  beforeSwap: "Takastan önce çağrılır. Seans: LP ücretini seçer, korumadayken başlangıç fiyatını not eder.",
  afterSwap: "Takastan sonra çağrılır. Seans: korumadayken bandın dışında biten takası geri çevirir.",
  beforeDonate: "Bağıştan önce çağrılır.",
  afterDonate: "Bağıştan sonra çağrılır.",
  beforeSwapReturnsDelta: "Takas öncesinde tutarları değiştirebilir.",
  afterSwapReturnsDelta: "Takas sonrasında tutarları değiştirebilir.",
  afterAddLiquidityReturnsDelta: "Likidite eklenirken tutarları değiştirebilir.",
  afterRemoveLiquidityReturnsDelta: "Likidite çekilirken tutarları değiştirebilir.",
};

/**
 * Decodes the low 14 bits of the hook address. With no hook yet, it shows the
 * expected design, visibly marked as expected (dashed lamps) rather than decoded.
 */
export function Permissions() {
  const hook = fuji.hook;
  const mask = hook ? permissionMask(hook.address) : null;
  const decoded = mask !== null;
  const matches = mask === EXPECTED_MASK;
  const exitFree = mask !== null && REMOVE_LIQUIDITY_BITS.every((bit) => !isBitSet(mask, bit));

  return (
    <div>
      {hook && mask !== null ? (
        <div className="panel p-5 sm:p-6">
          <dl className="grid gap-y-4">
            <div className="min-w-0">
              <dt className="eyebrow">KANCA ADRESİ</dt>
              <dd className="mt-1.5">
                {/* The last four hex digits hold the 14 permission bits. */}
                <a
                  href={addressUrl(hook.address)}
                  target="_blank"
                  rel="noreferrer"
                  className="link num text-[0.8125rem] break-all"
                  aria-label={`${hook.address} adresini explorer'da aç`}
                >
                  {hook.address.slice(0, -4)}
                  <span className="text-lamp">{hook.address.slice(-4)}</span>
                  <ExternalArrow />
                </a>
              </dd>
            </div>
            <div>
              <dt className="eyebrow">KAYNAK KODU</dt>
              <dd className="mt-1.5 text-[0.8125rem] leading-snug">
                {hook.verified ? (
                  <a
                    href={`${addressUrl(hook.address)}#code`}
                    target="_blank"
                    rel="noreferrer"
                    className="num inline-flex items-center gap-2 rounded-full border border-lamp px-2.5 py-1 text-[0.75rem] text-lamp hover:bg-lamp hover:text-ink"
                  >
                    <Check className="size-3.5" /> Explorer&apos;da doğrulandı
                  </a>
                ) : (
                  <span className="text-dim">Explorer&apos;da henüz doğrulanmadı.</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="eyebrow">ADRESİN SON 14 BİTİ</dt>
              <dd className="num mt-1.5 text-[0.9375rem] text-paper">
                {maskToBinary(mask)}
                <span className="ml-2 text-[0.75rem] text-dim">0x{mask.toString(16).padStart(4, "0")}</span>
              </dd>
            </div>
          </dl>
          {exitFree ? (
            <p className="mt-5 border-t border-rule pt-4 text-[0.9375rem] leading-relaxed">
              <span className="text-lamp">İki likidite çekme biti de kapalı.</span> PoolManager,
              likidite çekilirken bu kancayı hiç çağırmaz; kanca bir LP&apos;nin çıkışını
              engelleyemez.{" "}
              <span className="text-dim">
                {matches
                  ? "Açık bitler beklenen üçlüyle birebir aynı: 13, 7 ve 6."
                  : `Açık bitler beklenenden farklı; beklenen ${maskToBinary(EXPECTED_MASK)}.`}
              </span>
            </p>
          ) : (
            <div className="mt-5 border-t border-rule pt-4">
              <StatusNote tone="error" title="Uyarı: bu adreste bir likidite çekme biti açık.">
                <p className="text-[0.875rem] leading-relaxed text-dim">
                  Kanca likidite çekilirken çağrılır.{" "}
                  {matches
                    ? "Açık bitler beklenen üçlüyle birebir aynı: 13, 7 ve 6."
                    : `Açık bitler beklenenden farklı; beklenen ${maskToBinary(EXPECTED_MASK)}.`}
                </p>
              </StatusNote>
            </div>
          )}
        </div>
      ) : (
        <HookPending>
          Adres yayımlanınca bitler doğrudan adresten çözülür. Aşağıdaki tablo şimdilik yalnızca
          beklenen tasarımı gösterir: 13, 7 ve 6 açık, iki likidite çekme biti (9 ve 8) kapalı.
        </HookPending>
      )}

      <ul className="panel mt-5 divide-y divide-rule overflow-hidden">
        {HOOK_FLAGS.map((flag) => {
          const on = mask !== null ? isBitSet(mask, flag.bit) : EXPECTED_BITS.includes(flag.bit);
          const isExit = REMOVE_LIQUIDITY_BITS.includes(flag.bit);
          const state = decoded ? (on ? "AÇIK" : "KAPALI") : on ? "BEKLENEN: AÇIK" : "BEKLENEN: KAPALI";
          const lamp = `${decoded ? "" : "border-dashed"} ${on ? "border-lamp" : "border-edge"} ${
            decoded && on ? "bg-lamp" : ""
          }`;

          return (
            <li
              key={flag.bit}
              className="grid grid-cols-[1.25rem_0.625rem_minmax(0,1fr)] items-start gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[1.25rem_0.625rem_16.25rem_minmax(0,1fr)_auto]"
            >
              <span className="num pt-px text-right text-[0.75rem] text-faint">{flag.bit}</span>
              <span aria-hidden="true" className={`mt-[0.3rem] size-2.5 rounded-full border ${lamp}`} />
              <span lang="en" className={`num text-[0.75rem] break-all [font-stretch:75%] sm:text-[0.8125rem] ${on ? "text-paper" : "text-dim"}`}>
                {flag.name}
              </span>
              <span
                className={`eyebrow col-start-3 pt-0.5 sm:col-start-5 sm:row-start-1 sm:text-right ${
                  on ? "text-lamp" : "text-faint"
                }`}
              >
                {state}
              </span>
              <span className="col-start-3 text-[0.8125rem] leading-snug text-dim sm:col-start-4 sm:row-start-1">
                {MEANING[flag.name]}
                {isExit && !on ? " Kapalı olduğu için kanca bu anda çağrılmaz." : ""}
              </span>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-[0.8125rem] leading-relaxed text-dim">
        Uniswap v4&apos;te bir kancanın hangi anlarda çağrılacağı, adresinin son 14 bitinde yazılıdır.
        PoolManager bu bitlere bakar; kanca kodu onları sonradan değiştiremez.
      </p>
    </div>
  );
}
