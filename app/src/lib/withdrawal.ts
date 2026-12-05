import { encodeAbiParameters, parseAbiParameters, type Address } from "viem";

/** DECREASE_LIQUIDITY followed by TAKE_PAIR, as used in the recorded Fuji withdrawal. */
export function demoWithdrawalPlan(
  tokenId: bigint,
  liquidity: bigint,
  owner: Address,
  currency0: Address,
  currency1: Address,
) {
  const amount = liquidity / 10n;
  if (amount === 0n) return null;

  // Zero token minimums test whether the exit can execute at this block.
  const decrease = encodeAbiParameters(
    parseAbiParameters("uint256, uint256, uint128, uint128, bytes"),
    [tokenId, amount, 0n, 0n, "0x"],
  );
  const take = encodeAbiParameters(
    parseAbiParameters("address, address, address"),
    [currency0, currency1, owner],
  );
  return {
    amount,
    unlockData: encodeAbiParameters(parseAbiParameters("bytes, bytes[]"), ["0x0111", [decrease, take]]),
  };
}
