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
      /** Smallest probed amount known to fail above `amountIn`. */
      upperBound: bigint;
      calls: number;
    }
  | {
      /** Proved from pinned startPrice, exact band edges and direction (never from a single dust probe). */
      status: "none-in-direction";
      calls: number;
    }
  | {
      /** No passing non-zero-output quote was found within the probe budget. */
      status: "not-found-in-budget";
      smallestTried: bigint;
      calls: number;
    };

/**
 * Finds a passing `amountIn` with `amountOut > 0n` in `[1, refused - 1]` within
 * `maxCalls` probes, narrowing toward the upper passing edge.
 *
 * - Only returns `none-in-direction` when `directionImpossible` is already
 *   mathematically proved from `(startPrice, lo, hi, zeroForOne)`. A failed
 *   1-unit dust probe NEVER triggers `none-in-direction`, because outside the
 *   band a tiny corrective swap can quantize to `endPrice == startPrice` and
 *   revert even when larger corrective swaps pass.
 * - Rejects quotes with `amountOut === 0n` as unusable proposed alternatives.
 */
export async function searchLargestPassing(
  probe: (amountIn: bigint) => Promise<ProbeOutcome>,
  refused: bigint,
  options?: { maxCalls?: number; hint?: bigint | null; directionImpossible?: boolean },
): Promise<LargestPassingResult> {
  const maxCalls = options?.maxCalls ?? 12;
  const hint = options?.hint ?? null;

  if (options?.directionImpossible) {
    return { status: "none-in-direction", calls: 0 };
  }
  if (refused <= 1n) {
    return { status: "not-found-in-budget", smallestTried: refused, calls: 0 };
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

  async function tryProbe(amount: bigint): Promise<boolean | null> {
    if (state.calls >= maxCalls || amount < 1n || amount >= refused) return null;
    state.calls += 1;
    if (amount < state.smallestTried) state.smallestTried = amount;
    const outcome = await probe(amount);
    if (outcome.ok && outcome.amountOut > 0n) {
      if (amount > state.low) {
        state.low = amount;
        state.best = { amountIn: amount, amountOut: outcome.amountOut };
      }
      return true;
    }
    return false;
  }

  // Phase 1: if an analytical hint is available, bracket right around it.
  if (hint !== null && hint > 0n) {
    const candidateLow = (hint * 95n) / 100n;
    const safeLow = candidateLow < 1n ? 1n : candidateLow >= refused ? refused - 1n : candidateLow;
    const lowPassed = await tryProbe(safeLow);
    if (lowPassed === true) {
      let probeUp = (hint * 105n) / 100n;
      if (probeUp <= state.low) probeUp = state.low + 1n;
      while (state.calls < maxCalls && probeUp < state.high) {
        const upPassed = await tryProbe(probeUp);
        if (upPassed === false) {
          state.high = probeUp;
          break;
        }
        if (upPassed === null) break;
        probeUp = state.low * 2n;
      }
    } else if (lowPassed === false) {
      state.high = safeLow;
    }
  }

  // Phase 2: if no passing quote found yet, descend geometrically from `high`
  // (shrinking by ~8x per step) rather than probing 1n first. This crosses 10
  // orders of magnitude in ~5 calls while naturally landing inside a valid
  // corrective window above any stationary-dust floor.
  let cursor = state.high;
  let upperBeforeHit = state.high;
  while (state.best === null && state.calls < maxCalls && cursor > 1n) {
    const next = cursor >= 8n ? cursor / 8n : cursor / 2n;
    if (next < 1n || next >= cursor) break;
    const ok = await tryProbe(next);
    if (ok === true) {
      state.high = upperBeforeHit;
      break;
    }
    if (ok === false) {
      upperBeforeHit = next;
      cursor = next;
    } else {
      break;
    }
  }

  // Phase 3: narrow [low, high] once a valid passing size has been found.
  while (state.best !== null && state.calls < maxCalls && state.high - state.low > 1n) {
    const mid = (state.low + state.high) / 2n;
    if (mid <= state.low || mid >= state.high) break;
    const ok = await tryProbe(mid);
    if (ok === false) state.high = mid;
    else if (ok === null) break;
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
