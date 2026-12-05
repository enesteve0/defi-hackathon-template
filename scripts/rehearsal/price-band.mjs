// The replay uses the same Q64.96 price representation and inward rounding as SeansHook.
// All four historical widths are small positive tick distances.
const Q96 = 1n << 96n;
const Q192 = Q96 * Q96;
const ANSWER_UNIT_X192 = 100_000_000n * Q192;

function floorSqrt(value) {
  if (value < 2n) return value;
  let root = 1n << BigInt(Math.ceil(value.toString(2).length / 2));
  for (;;) {
    const next = (root + value / root) / 2n;
    if (next >= root) return root;
    root = next;
  }
}

function ceilSqrtRatio(numerator, denominator) {
  const floor = floorSqrt(numerator / denominator);
  return floor * floor * denominator === numerator ? floor : floor + 1n;
}

export function priceBand(answer, ticks) {
  if (answer <= 0n || !Number.isInteger(ticks) || ticks <= 0 || ticks > 300) {
    throw new RangeError('Expected a positive eight-decimal feed answer and 1–300 ticks');
  }
  const exp = BigInt(ticks);
  const numerator = 10_001n ** exp;
  const denominator = 10_000n ** exp;
  // TickMath rounds sqrt(1.0001^tick) * 2^96 up. The hook subtracts one for its upper multiplier.
  const lowerMultiplier = ceilSqrtRatio(Q192 * denominator, numerator);
  const upperMultiplier = ceilSqrtRatio(Q192 * numerator, denominator) - 1n;
  const floorReference = floorSqrt(ANSWER_UNIT_X192 / answer);
  const ceilReference = ceilSqrtRatio(ANSWER_UNIT_X192, answer);
  return {
    lo: (ceilReference * lowerMultiplier + Q96 - 1n) / Q96,
    hi: floorReference * upperMultiplier / Q96,
  };
}

export function classifySwap(start, end, band) {
  if (end >= band.lo && end <= band.hi) return 'inBand';
  if ((end < band.lo && end > start) || (end > band.hi && end < start)) return 'correctiveOutside';
  return 'refused';
}
