// Run with `pnpm test` (Node 22 strips the TypeScript types on import).
import assert from "node:assert/strict";
import { test } from "node:test";

import { fmtAgo, fmtFee, fmtNumber, fmtRate, fmtSigned, shortHex, splitDuration } from "./format.ts";
import {
  EXPECTED_MASK,
  HOOK_FLAGS,
  REMOVE_LIQUIDITY_BITS,
  isBitSet,
  maskToBinary,
  permissionMask,
} from "./permissions.ts";
import {
  aggregatorRound,
  poolPriceFromSqrtX96,
  ratioAtTicks,
  roundPhase,
  ticksBetween,
  usdPerEurFromAnswer,
  usdPerEurFromSqrtX96,
} from "./price.ts";
import { calendarAt, isProtectedPhase, phaseAt, publishedBeforeClose } from "./session.ts";

const CLOSE_OFFSET = 165_600;
const CLOSURE_LENGTH = 172_800;
const WEEK = 604_800;

// Friday 2026-12-04 22:00:00 UTC and the Sunday 22:00:00 UTC that follows.
const FRIDAY_CLOSE = Date.UTC(2026, 11, 4, 22, 0, 0) / 1000;
const SUNDAY_OPEN = Date.UTC(2026, 11, 6, 22, 0, 0) / 1000;

const cal = (ts) => calendarAt(ts, CLOSE_OFFSET, CLOSURE_LENGTH);
const round = (answer, updatedAt) => ({ answer: BigInt(answer), updatedAt: BigInt(updatedAt) });

test("calendar: the close itself starts a new closure", () => {
  assert.deepEqual(cal(FRIDAY_CLOSE), {
    closeTs: FRIDAY_CLOSE,
    openTs: SUNDAY_OPEN,
    nextCloseTs: FRIDAY_CLOSE + WEEK,
  });
  assert.equal(new Date(cal(FRIDAY_CLOSE).closeTs * 1000).getUTCDay(), 5);
  assert.equal(new Date(cal(FRIDAY_CLOSE).openTs * 1000).getUTCDay(), 0);
});

test("calendar: one second before the close still belongs to last week's closure", () => {
  const c = cal(FRIDAY_CLOSE - 1);
  assert.equal(c.closeTs, FRIDAY_CLOSE - WEEK);
  assert.equal(c.openTs, SUNDAY_OPEN - WEEK);
  assert.equal(c.nextCloseTs, FRIDAY_CLOSE);
});

test("calendar: every moment of the week maps to the same Friday", () => {
  for (const ts of [FRIDAY_CLOSE + 1, SUNDAY_OPEN - 1, SUNDAY_OPEN, SUNDAY_OPEN + 3 * 86_400, FRIDAY_CLOSE + WEEK - 1]) {
    assert.equal(cal(ts).closeTs, FRIDAY_CLOSE);
  }
});

test("phase: closed from the close up to, but not including, the scheduled open", () => {
  const fresh = round(108362000, SUNDAY_OPEN + 60);
  assert.equal(phaseAt(FRIDAY_CLOSE, cal(FRIDAY_CLOSE), fresh), "closed");
  assert.equal(phaseAt(SUNDAY_OPEN - 1, cal(SUNDAY_OPEN - 1), fresh), "closed");
  // Closed does not depend on the feed being readable.
  assert.equal(phaseAt(SUNDAY_OPEN - 1, cal(SUNDAY_OPEN - 1), null), "closed");
});

test("phase: at the scheduled open a stale feed keeps protection on", () => {
  const c = cal(SUNDAY_OPEN);
  assert.equal(phaseAt(SUNDAY_OPEN, c, round(108362000, SUNDAY_OPEN - 1)), "awaiting-oracle");
  assert.equal(phaseAt(SUNDAY_OPEN + 3_600, c, round(108362000, FRIDAY_CLOSE - 100)), "awaiting-oracle");
  assert.equal(isProtectedPhase("awaiting-oracle"), true);
});

test("phase: a round published at or after the open reopens the session", () => {
  const c = cal(SUNDAY_OPEN);
  assert.equal(phaseAt(SUNDAY_OPEN, c, round(108362000, SUNDAY_OPEN)), "open");
  assert.equal(phaseAt(SUNDAY_OPEN + 60, c, round(108362000, SUNDAY_OPEN + 30)), "open");
  assert.equal(isProtectedPhase("open"), false);
});

test("phase: a non-positive answer never reopens the session", () => {
  const c = cal(SUNDAY_OPEN + 60);
  assert.equal(phaseAt(SUNDAY_OPEN + 60, c, round(0, SUNDAY_OPEN + 30)), "awaiting-oracle");
  assert.equal(phaseAt(SUNDAY_OPEN + 60, c, round(-1, SUNDAY_OPEN + 30)), "awaiting-oracle");
});

test("phase: past the open with an unreadable feed is unknown, not open", () => {
  assert.equal(phaseAt(SUNDAY_OPEN + 60, cal(SUNDAY_OPEN + 60), undefined), "unknown");
  assert.equal(isProtectedPhase("unknown"), false);
});

test("reference candidate: only rounds published strictly before the close qualify", () => {
  assert.equal(publishedBeforeClose(round(108362000, FRIDAY_CLOSE - 1), FRIDAY_CLOSE), true);
  assert.equal(publishedBeforeClose(round(108362000, FRIDAY_CLOSE), FRIDAY_CLOSE), false);
  assert.equal(publishedBeforeClose(round(0, FRIDAY_CLOSE - 1), FRIDAY_CLOSE), false);
  assert.equal(publishedBeforeClose(round(108362000, 0), FRIDAY_CLOSE), false);
});

test("price: sqrtPriceX96 -> pool price -> USD per EUR", () => {
  assert.equal(poolPriceFromSqrtX96(2n ** 96n), 1);
  assert.equal(usdPerEurFromSqrtX96(2n ** 96n), 1);
  // sqrt(1 / 1.08362) * 2^96: a pool trading at the oracle price.
  const sqrt = BigInt(Math.round(Math.sqrt(1 / 1.08362) * 2 ** 48)) * 2n ** 48n;
  assert.ok(Math.abs(usdPerEurFromSqrtX96(sqrt) - 1.08362) < 1e-9);
});

test("price: Chainlink answer and round id decoding", () => {
  assert.equal(usdPerEurFromAnswer(108362000n, 8), 1.08362);
  assert.equal(aggregatorRound(0x100000000000003c5n), 965n);
  assert.equal(roundPhase(0x100000000000003c5n), 1n);
});

test("price: tick distance is antisymmetric under inversion", () => {
  const ref = 1 / 1.08362;
  const up = ref * ratioAtTicks(75);
  assert.ok(Math.abs(ticksBetween(up, ref) - 75) < 1e-9);
  // The same deviation seen in USD per EUR has the opposite sign.
  assert.ok(Math.abs(ticksBetween(1 / up, 1 / ref) + 75) < 1e-9);
  assert.ok(Math.abs(ratioAtTicks(75) - 1.0001 ** 75) < 1e-12);
});

test("permissions: the expected Seans mask is bits 13, 7 and 6", () => {
  assert.equal(EXPECTED_MASK, 0x20c0);
  assert.equal(maskToBinary(EXPECTED_MASK), "10 0000 1100 0000");
  const mask = permissionMask("0x1234567890abcdef1234567890abcdef123460C0");
  assert.equal(mask, 0x20c0);
  assert.deepEqual(
    HOOK_FLAGS.filter((flag) => isBitSet(mask, flag.bit)).map((flag) => flag.name),
    ["beforeInitialize", "beforeSwap", "afterSwap"],
  );
  assert.ok(REMOVE_LIQUIDITY_BITS.every((bit) => !isBitSet(mask, bit)));
});

test("permissions: only the low 14 bits count", () => {
  assert.equal(permissionMask("0xffffffffffffffffffffffffffffffffffffffff"), 0x3fff);
  assert.equal(permissionMask("0xffffffffffffffffffffffffffffffffffffc000"), 0);
  assert.equal(HOOK_FLAGS.length, 14);
  assert.deepEqual(HOOK_FLAGS.map((flag) => flag.bit), [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
});

test("format: Turkish numbers", () => {
  assert.equal(fmtNumber(1234.5, 2), "1.234,50");
  assert.equal(fmtNumber(1000000), "1.000.000");
  assert.equal(fmtNumber(-0.0001, 2), "0,00");
  assert.equal(fmtRate(1.08362), "1,08362");
  assert.equal(fmtFee(3000), "%0,30");
  assert.equal(fmtFee(500), "%0,05");
  assert.equal(fmtSigned(12.44, 1), "+12,4");
  assert.equal(fmtSigned(-12.44, 1), "−12,4");
  assert.equal(fmtSigned(0, 1), "0,0");
});

test("format: durations and hashes", () => {
  assert.deepEqual(splitDuration(86_400 + 7 * 3_600 + 42 * 60 + 13), { days: 1, hours: "07", minutes: "42", seconds: "13" });
  assert.deepEqual(splitDuration(-5), { days: 0, hours: "00", minutes: "00", seconds: "00" });
  assert.equal(fmtAgo(30), "az önce");
  assert.equal(fmtAgo(25_377), "7 sa 2 dk önce");
  assert.equal(fmtAgo(2 * 86_400 + 4 * 3_600), "2 gün 4 sa önce");
  assert.equal(shortHex("0x9F5c46674d14ec1ba3877f3eE3e7D93D138221f0"), "0x9F5c…21f0");
});

import { encodeErrorResult, parseAbi } from "viem";
import { estimateAmountToBandEdge, estimateEndSqrtX96, isDirectionBlockedByBand } from "./price.ts";
import { unwrapRevert } from "./revert.ts";
import { searchLargestPassing } from "./search.ts";

const errors = parseAbi([
  "error UnexpectedRevertBytes(bytes revertData)",
  "error NotEnoughLiquidity(bytes32 poolId)",
  "error WrappedError(address target, bytes4 selector, bytes reason, bytes details)",
  "error OutsideBand(uint160 startPrice, uint160 endPrice, uint160 lo, uint160 hi)",
  "error ReferenceUnavailable()",
  "error SessionOpen()",
]);
const enc = (errorName, args) => encodeErrorResult({ abi: errors, errorName, args });
const wrap = (reason) =>
  enc("WrappedError", ["0x45c0c096526f048271Ff571623e98f1188cf60C0", "0xb47b2fb1", reason, "0x"]);

test("revert: quoter -> PoolManager -> hook OutsideBand is peeled to its four prices", () => {
  const hook = enc("OutsideBand", [100n, 90n, 95n, 110n]);
  const expected = { kind: "outside-band", startPrice: 100n, endPrice: 90n, lo: 95n, hi: 110n };
  assert.deepEqual(unwrapRevert(errors, enc("UnexpectedRevertBytes", [wrap(hook)])), expected);
  // A router swap has no quoter layer.
  assert.deepEqual(unwrapRevert(errors, wrap(hook)), expected);
});

test("revert: the other outcomes", () => {
  assert.deepEqual(unwrapRevert(errors, enc("UnexpectedRevertBytes", [wrap(enc("ReferenceUnavailable"))])), {
    kind: "reference-unavailable",
  });
  // What the live quoter returned for an oversized trade.
  assert.deepEqual(
    unwrapRevert(
      errors,
      "0x6190b2b0000000000000000000000000000000000000000000000000000000000000002000000000000000000000000000000000000000000000000000000000000000247a5ed73486a7547f891b00e52d9845591b36e5165254c6f1ec2b9b59fb4fc662c529eb7d00000000000000000000000000000000000000000000000000000000",
    ),
    { kind: "not-enough-liquidity" },
  );
  assert.deepEqual(unwrapRevert(errors, wrap(enc("SessionOpen"))), { kind: "other", name: "SessionOpen" });
  assert.deepEqual(unwrapRevert(errors, "0xdeadbeef"), { kind: "other", name: null });
});

test("price: the end-price estimate matches a live quote within a tick", () => {
  // Live pool on 2026-12-04: 2 USDC in returned 1.846862 EURC at fee 500.
  const start = 76518871930860118212281149605n;
  const end = estimateEndSqrtX96(start, 200793010n, true, 2_000_000n, 500);
  // amount1 out = L * (sqrtStart - sqrtEnd) / 2^96
  const out = (200793010n * (start - end)) / 2n ** 96n;
  assert.ok(out >= 1_846_860n && out <= 1_846_864n, String(out));
});

test("price: analytical band-edge input estimate matches live Fuji bounds", () => {
  // Live Fuji state during Dec 5 closure (round 965 frozen, pool at tick -757).
  const start = 76288795452523401000202949208n;
  const liquidity = 180713709n;
  const lo = 75825023718180055490445217667n;
  const hi = 76395820669788566700814405372n;
  const usdcHint = estimateAmountToBandEdge(start, liquidity, true, lo, hi, 3000);
  const eurcHint = estimateAmountToBandEdge(start, liquidity, false, lo, hi, 3000);
  assert.ok(usdcHint !== null && usdcHint > 1_140_000n && usdcHint < 1_165_000n, String(usdcHint));
  assert.ok(eurcHint !== null && eurcHint > 240_000n && eurcHint < 250_000n, String(eurcHint));
  // Already outside and moving away -> 0n.
  assert.equal(estimateAmountToBandEdge(lo - 1n, liquidity, true, lo, hi, 3000), 0n);
  assert.equal(estimateAmountToBandEdge(hi + 1n, liquidity, false, lo, hi, 3000), 0n);
  assert.equal(estimateAmountToBandEdge(start, 0n, true, lo, hi, 3000), null);
});

test("search: huge refused input (10,000 USDC) still finds the ~1.15 USDC cap", async () => {
  const cap = 1_151_620n;
  const probe = async (amt) => (amt <= cap ? { ok: true, amountOut: (amt * 918n) / 1000n } : { ok: false });

  // With analytical hint
  const withHint = await searchLargestPassing(probe, 10_000_000_000n, { maxCalls: 12, hint: 1_151_599n });
  assert.equal(withHint.status, "found");
  assert.ok(withHint.amountIn <= cap && cap - withHint.amountIn <= 500n, String(withHint.amountIn));
  assert.ok(withHint.calls <= 12);

  // Without hint (pure geometric -> arithmetic fallback)
  const noHint = await searchLargestPassing(probe, 10_000_000_000n, { maxCalls: 12, hint: null });
  assert.equal(noHint.status, "found");
  assert.ok(noHint.amountIn <= cap && cap - noHint.amountIn <= 20_000n, String(noHint.amountIn));
  assert.ok(noHint.calls <= 12);
});

test("search: refused stationary dust minimum does not mask a larger valid corrective swap", async () => {
  // Outside the band in the corrective direction: 1..99 quantize to endPrice == startPrice (reverted),
  // 100..500_000 pass as valid corrective swaps, >500_000 overshoot past the opposite edge (reverted).
  const dustFloor = 100n;
  const maxValid = 500_000n;
  const correctiveProbe = async (amt) =>
    amt >= dustFloor && amt <= maxValid ? { ok: true, amountOut: amt } : { ok: false };

  const res = await searchLargestPassing(correctiveProbe, 10_000_000_000n, { maxCalls: 12, hint: null });
  assert.equal(res.status, "found");
  assert.ok(res.amountIn >= dustFloor && res.amountIn <= maxValid, String(res.amountIn));
  assert.ok(maxValid - res.amountIn <= 30_000n, String(res.amountIn));
  assert.ok(res.upperBound > maxValid);
});

test("search: zero-output quotes are ignored and directionImpossible is proved from exact bounds", async () => {
  const zeroOutProbe = async () => ({ ok: true, amountOut: 0n });
  const zeroOut = await searchLargestPassing(zeroOutProbe, 10_000n, { maxCalls: 12 });
  assert.equal(zeroOut.status, "not-found-in-budget");

  const noneProbe = async () => ({ ok: false });
  // Without mathematical proof from (startPrice, lo, hi, direction), failed probes stay honest: not-found-in-budget.
  const unknown = await searchLargestPassing(noneProbe, 2_000_000n, { maxCalls: 12 });
  assert.equal(unknown.status, "not-found-in-budget");

  // With exact band proof, returns none-in-direction in 0 RPC calls.
  const lo = 75825023718180055490445217667n;
  const hi = 76395820669788566700814405372n;
  assert.equal(isDirectionBlockedByBand(lo, lo, hi, true), true);
  assert.equal(isDirectionBlockedByBand(lo + 1n, lo, hi, true), false);
  assert.equal(isDirectionBlockedByBand(hi, lo, hi, false), true);
  assert.equal(isDirectionBlockedByBand(hi - 1n, lo, hi, false), false);

  const proved = await searchLargestPassing(noneProbe, 2_000_000n, { maxCalls: 12, directionImpossible: true });
  assert.deepEqual(proved, { status: "none-in-direction", calls: 0 });
});

test("search: tiny refused input (0.01) still converges accurately", async () => {
  const tinyCap = 3_456n;
  const tinyProbe = async (amt) => (amt <= tinyCap ? { ok: true, amountOut: amt } : { ok: false });
  const tiny = await searchLargestPassing(tinyProbe, 10_000n, { maxCalls: 12 });
  assert.equal(tiny.status, "found");
  assert.ok(tiny.amountIn <= tinyCap && tinyCap - tiny.amountIn <= 25n, String(tiny.amountIn));
  assert.ok(tiny.upperBound > tinyCap);
});
