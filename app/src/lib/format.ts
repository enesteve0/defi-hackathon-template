/**
 * Turkish formatting. Numbers are formatted by hand (comma decimals, dot
 * grouping, percent sign in front) so server and browser output can never
 * differ; dates use Intl and are only rendered after mount.
 */

const TR = "tr-TR";
const MINUS = "−";

/** `1234.5 -> "1.234,50"` for `digits = 2`. */
export function fmtNumber(value: number, digits = 0): string {
  const [int, frac] = Math.abs(value).toFixed(digits).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const body = frac ? `${grouped},${frac}` : grouped;
  const isZero = Number(Math.abs(value).toFixed(digits)) === 0;
  return value < 0 && !isZero ? `${MINUS}${body}` : body;
}

/** Like `fmtNumber` but always signed: `+12,4`, `−3,0`, `0,0`. */
export function fmtSigned(value: number, digits = 1): string {
  const text = fmtNumber(value, digits);
  return value > 0 && Number(value.toFixed(digits)) !== 0 ? `+${text}` : text;
}

/** `0.003 -> "%0,30"`. Turkish puts the percent sign first. */
export function fmtPercent(fraction: number, digits = 2): string {
  return `%${fmtNumber(fraction * 100, digits)}`;
}

/** A Uniswap LP fee in hundredths of a bip: `3000 -> "%0,30"`. */
export function fmtFee(pips: number): string {
  return fmtPercent(pips / 1_000_000, 2);
}

/** An exchange rate with five decimals: `1.08362 -> "1,08362"`. */
export function fmtRate(value: number): string {
  return fmtNumber(value, 5);
}

export function shortHex(value: string, head = 6, tail = 4): string {
  return value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export function splitDuration(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return {
    days: Math.floor(s / 86_400),
    hours: pad2(Math.floor((s % 86_400) / 3_600)),
    minutes: pad2(Math.floor((s % 3_600) / 60)),
    seconds: pad2(s % 60),
  };
}

/** `"az önce"`, `"12 dk önce"`, `"7 sa 3 dk önce"`, `"2 gün 4 sa önce"`. */
export function fmtAgo(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return "az önce";
  const minutes = Math.floor(s / 60);
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest ? `${hours} sa ${rest} dk önce` : `${hours} sa önce`;
  }
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return rest ? `${days} gün ${rest} sa önce` : `${days} gün önce`;
}

const utcShort = new Intl.DateTimeFormat(TR, {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const utcFull = new Intl.DateTimeFormat(TR, {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** `"4 Ara Cum 22:00"` (UTC; the caller appends the "UTC" label). */
export function fmtUtcShort(ts: number): string {
  return utcShort.format(new Date(ts * 1000));
}

/** `"4 Ara 2026 13:13:33"` (UTC; the caller appends the "UTC" label). */
export function fmtUtcFull(ts: number | bigint): string {
  return utcFull.format(new Date(Number(ts) * 1000));
}

let localShort: Intl.DateTimeFormat | undefined;

/** `"5 Ara Cmt 01:00 GMT+3"` in the browser's own time zone. Client only. */
export function fmtLocalShort(ts: number): string {
  localShort ??= new Intl.DateTimeFormat(TR, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  });
  return localShort.format(new Date(ts * 1000));
}

/** A 6-decimal token amount: two decimals, or six when it is below one unit. */
export function fmtToken(amount: bigint, decimals = 6): string {
  const value = Number(amount) / 10 ** decimals;
  return fmtNumber(value, value !== 0 && Math.abs(value) < 1 ? 6 : 2);
}
