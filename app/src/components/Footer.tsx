/** Closing strip: where this runs and that nothing here is worth money. */
export function Footer() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-3 px-5 py-9 sm:flex-row sm:items-baseline sm:justify-between sm:px-8">
        <p className="wordmark !text-[0.8125rem]" aria-hidden="true">
          SEANS
        </p>
        <p className="max-w-[40rem] text-[0.8125rem] leading-relaxed text-dim sm:text-right">
          Avalanche Fuji test ağında çalışır; buradaki token&apos;ların gerçek değeri yoktur. Bu
          sayfa bir sunucuya veri göndermez: yalnızca Fuji&apos;nin açık JSON-RPC ucundan okur.
        </p>
      </div>
    </footer>
  );
}
