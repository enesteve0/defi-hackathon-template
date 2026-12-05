import test from "node:test";
import assert from "node:assert/strict";
import { keccak256 } from "viem";
import { demoWithdrawalPlan } from "./withdrawal.ts";

const tokenId = 12n;
const owner = "0x316A9e747687de0f3b50CE7f7eaEAcA941916114";
const usdc = "0x5425890298aed601595a70AB815c96711a31Bc65";
const eurc = "0x5E44db7996c682E92a960b65AC713a54AD815c6B";

test("withdrawal: the action bundle matches the recorded position 12 Fuji withdrawal", () => {
  // Hash of the actual unlockData argument in 0x05c9423cf33b21c865bc006bd6f240cb46a15b7744f36baf2b55721b5540f9df.
  const plan = demoWithdrawalPlan(tokenId, 200_793_010n, owner, usdc, eurc);
  assert.equal(plan.amount, 20_079_301n);
  assert.equal(keccak256(plan.unlockData), "0xc5a3afbad89a3df1b22e3510c4714f5592a2288484d5ac34839d893f32f79037");
});

test("withdrawal: one tenth rounds down, and insufficient liquidity produces no action", () => {
  assert.equal(demoWithdrawalPlan(tokenId, 180_713_709n, owner, usdc, eurc).amount, 18_071_370n);
  assert.equal(demoWithdrawalPlan(tokenId, 10n, owner, usdc, eurc).amount, 1n);
  for (const liquidity of [0n, 1n, 9n]) {
    assert.equal(demoWithdrawalPlan(tokenId, liquidity, owner, usdc, eurc), null);
  }
});
