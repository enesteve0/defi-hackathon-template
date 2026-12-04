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
