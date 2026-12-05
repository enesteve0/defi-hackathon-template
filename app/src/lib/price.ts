/**
 * Price conversions. Pure and dependency-free so `node --test` can import it.
 *
 * Two price spaces are in play:
 * - POOL space: EURC per USDC (currency1 per currency0), what `sqrtPriceX96`
 *   and ticks describe. Both tokens have 6 decimals, so no decimal shift.
 * - DISPLAY space: USD per EUR, what the Chainlink feed reports and what users
 *   read. `display = 1 / pool`.
 *
 * The inversion flips order: the hook's `lo` sqrt price is the UPPER EUR/USD
 * edge of the band and `hi` is the LOWER one. A deviation of +t ticks in pool
 * space is exactly -t ticks in display space.
 */

const TWO_POW_96 = 2 ** 96;
const LN_TICK = Math.log(1.0001);

/** Pool price (EURC per USDC) from a Q64.96 sqrt price. */
export function poolPriceFromSqrtX96(sqrtPriceX96: bigint): number {
  const sqrt = Number(sqrtPriceX96) / TWO_POW_96;
  return sqrt * sqrt;
}

/** USD per EUR from a Q64.96 sqrt price of the USDC/EURC pool. */
export function usdPerEurFromSqrtX96(sqrtPriceX96: bigint): number {
  return 1 / poolPriceFromSqrtX96(sqrtPriceX96);
}

/** A Chainlink answer (USD per EUR, `decimals` decimals) as a number. */
export function usdPerEurFromAnswer(answer: bigint, decimals: number): number {
  return Number(answer) / 10 ** decimals;
}

/** `ln(price / reference) / ln(1.0001)`: how many ticks `price` sits from `reference`. */
export function ticksBetween(price: number, reference: number): number {
  return Math.log(price / reference) / LN_TICK;
}

/** `1.0001 ** ticks`: the price ratio that `ticks` ticks correspond to. */
export function ratioAtTicks(ticks: number): number {
  return Math.exp(ticks * LN_TICK);
}

/** The aggregator's own round number: the low 64 bits of a proxy round id. */
export function aggregatorRound(roundId: bigint): bigint {
  return roundId & ((1n << 64n) - 1n);
}

/** The proxy phase: the bits above the low 64 of a proxy round id. */
export function roundPhase(roundId: bigint): bigint {
  return roundId >> 64n;
}

/**
 * Where a swap would leave the pool price, assuming the whole trade stays in
 * one liquidity range (no tick crossing). An estimate, never a quote.
 * `zeroForOne` sells USDC (token0): 1/sqrtP grows by dx/L. Otherwise sqrtP grows by dy/L.
 */
export function estimateEndSqrtX96(
  sqrtPriceX96: bigint,
  liquidity: bigint,
  zeroForOne: boolean,
  amountIn: bigint,
  feePips: number,
): bigint | null {
  if (liquidity <= 0n || sqrtPriceX96 <= 0n) return null;
  const Q96 = 1n << 96n;
  const net = (amountIn * BigInt(1_000_000 - feePips)) / 1_000_000n;
  if (zeroForOne) {
    // sqrtP' = L * sqrtP / (L + dx * sqrtP)
    const denominator = liquidity * Q96 + net * sqrtPriceX96;
    return denominator === 0n ? null : (liquidity * sqrtPriceX96 * Q96) / denominator;
  }
  return sqrtPriceX96 + (net * Q96) / liquidity;
}

/**
 * Single-range gross input estimate that brings the pool from `sqrtPriceX96`
 * to the binding band edge (`lo` when selling currency0, `hi` when selling
 * currency1). Returns `0n` when the pool is already at or beyond that edge
 * (so no positive swap in this direction can end inside or closer), and `null`
 * when inputs are degenerate. Used only as a search hint; V4Quoter stays authoritative.
 */
export function estimateAmountToBandEdge(
  sqrtPriceX96: bigint,
  liquidity: bigint,
  zeroForOne: boolean,
  lo: bigint,
  hi: bigint,
  feePips: number,
): bigint | null {
  if (liquidity <= 0n || sqrtPriceX96 <= 0n || lo <= 0n || hi <= lo || feePips < 0 || feePips >= 1_000_000) {
    return null;
  }
  const Q96 = 1n << 96n;
  const FEE_DENOM = 1_000_000n;
  const netFactor = FEE_DENOM - BigInt(feePips);

  if (zeroForOne) {
    if (sqrtPriceX96 <= lo) return 0n;
    const net = (liquidity * (sqrtPriceX96 - lo) * Q96) / (sqrtPriceX96 * lo);
    return (net * FEE_DENOM) / netFactor;
  }
  if (sqrtPriceX96 >= hi) return 0n;
  const net = (liquidity * (hi - sqrtPriceX96)) / Q96;
  return (net * FEE_DENOM) / netFactor;
}

/**
 * Exact mathematical check from the hook's own `OutsideBand` values:
 * selling currency0 (`zeroForOne`) can only lower `sqrtPriceX96`, so starting
 * at or below `lo` means no swap in this direction can end inside `[lo, hi]`
 * or strictly closer. Symmetric for selling currency1 at or above `hi`.
 */
export function isDirectionBlockedByBand(
  startPrice: bigint,
  lo: bigint,
  hi: bigint,
  zeroForOne: boolean,
): boolean {
  return zeroForOne ? startPrice <= lo : startPrice >= hi;
}
