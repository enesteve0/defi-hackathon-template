/**
 * Pure, dependency-free search for the largest passing swap size below a
 * refused input. Separate from `quote.ts` so `node --test` can exercise it
 * directly without viem or RPC calls.
 */

export type ProbeOutcome = { ok: true; amountOut: bigint } | { ok: false };

export type LargestPassingResult =
  | {
      status: "found";
      amountIn: bigint;
      amountOut: bigint;
      /** Smallest probed amount known to fail (above `amountIn`). */
      upperBound: bigint;
      calls: number;
    }
  | {
      /** Proved by probing 1 base unit (or `refused <= 1n`): no positive size passes. */
      status: "none-in-direction";
      calls: number;
    }
  | {
      /** Call budget ran out before any passing size was found, without proving 1 base unit fails. */
      status: "not-found-in-budget";
      smallestTried: bigint;
      calls: number;
    };

/** Floor integer square root for non-negative bigints (Newton's method). */
function bigintSqrt(value: bigint): bigint {
  if (value < 2n) return value;
  let x = 1n << BigInt((value.toString(2).length + 1) >> 1);
  while (true) {
    const next = (x + value / x) >> 1n;
    if (next >= x) return x;
    x = next;
  }
}

/**
 * Finds the largest passing `amountIn` in `[1, refused - 1]` within `maxCalls`
 * probes. Uses an optional analytical `hint` to bracket immediately, then
 * falls back to proving `1n` and running geometric-to-arithmetic bisection so
 * even a huge refused input (e.g. 10,000 USDC on a 1.15 USDC cap) converges
 * accurately instead of falsely reporting that nothing passes.
 */
export async function searchLargestPassing(
  probe: (amountIn: bigint) => Promise<ProbeOutcome>,
  refused: bigint,
  options?: { maxCalls?: number; hint?: bigint | null },
): Promise<LargestPassingResult> {
  const maxCalls = options?.maxCalls ?? 12;
  const hint = options?.hint ?? null;

  if (refused <= 1n) {
    return { status: "none-in-direction", calls: 0 };
  }

  const state: {
    low: bigint;
    high: bigint;
    best: { amountIn: bigint; amountOut: bigint } | null;
    calls: number;
    smallestTried: bigint;
  } = {
    low: 0n,
    high: refused,
    best: null,
    calls: 0,
    smallestTried: refused,
  };

  async function testAmount(amount: bigint): Promise<boolean | null> {
    if (state.calls >= maxCalls || amount <= state.low || amount >= state.high) return null;
    state.calls += 1;
    if (amount < state.smallestTried) state.smallestTried = amount;
    const outcome = await probe(amount);
    if (outcome.ok) {
      state.low = amount;
      state.best = { amountIn: amount, amountOut: outcome.amountOut };
      return true;
    }
    state.high = amount;
    return false;
  }

  // Phase 1: if an analytical hint is available, bracket around it first.
  if (hint !== null) {
    if (hint === 0n) {
      const okOne = await testAmount(1n);
      if (okOne === false) return { status: "none-in-direction", calls: state.calls };
    } else if (hint > 0n) {
      const candidateLow = (hint * 95n) / 100n;
      const safeLow = candidateLow < 1n ? 1n : candidateLow >= refused ? refused - 1n : candidateLow;
      const lowPassed = await testAmount(safeLow);
      if (lowPassed === true) {
        let probeUp = (hint * 105n) / 100n;
        if (probeUp <= state.low) probeUp = state.low + 1n;
        while (state.calls < maxCalls && probeUp < state.high) {
          const upPassed = await testAmount(probeUp);
          if (upPassed !== true) break;
          probeUp = state.low * 2n;
        }
      }
    }
  }

  // Phase 2: if still no passing amount, probe 1 base unit directly so we never
  // falsely claim "nothing passes in this direction" when the cap is simply small.
  if (state.best === null && state.calls < maxCalls && state.high > 1n) {
    const okOne = await testAmount(1n);
    if (okOne === false) return { status: "none-in-direction", calls: state.calls };
  }

  // Phase 3: shrink [low, high]. Use geometric mean when the bracket spans >16x
  // so 10,000 -> 1.15 converges in a handful of calls, then arithmetic bisection.
  while (state.calls < maxCalls && state.high - state.low > 1n) {
    let mid: bigint;
    if (state.low > 0n && state.high / state.low > 16n) {
      mid = bigintSqrt(state.low * state.high);
      if (mid <= state.low) mid = state.low + 1n;
      if (mid >= state.high) mid = state.high - 1n;
    } else {
      mid = (state.low + state.high) / 2n;
    }
    const res = await testAmount(mid);
    if (res === null) break;
  }

  if (state.best !== null) {
    return {
      status: "found",
      amountIn: state.best.amountIn,
      amountOut: state.best.amountOut,
      upperBound: state.high,
      calls: state.calls,
    };
  }
  return { status: "not-found-in-budget", smallestTried: state.smallestTried, calls: state.calls };
}
