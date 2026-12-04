/**
 * Uniswap v4 hook permissions live in the low 14 bits of the hook's address.
 * The PoolManager reads them from the address itself, so they cannot change
 * after deployment. Pure and dependency-free so `node --test` can import it.
 */

export const HOOK_FLAGS = [
  { bit: 13, name: "beforeInitialize" },
  { bit: 12, name: "afterInitialize" },
  { bit: 11, name: "beforeAddLiquidity" },
  { bit: 10, name: "afterAddLiquidity" },
  { bit: 9, name: "beforeRemoveLiquidity" },
  { bit: 8, name: "afterRemoveLiquidity" },
  { bit: 7, name: "beforeSwap" },
  { bit: 6, name: "afterSwap" },
  { bit: 5, name: "beforeDonate" },
  { bit: 4, name: "afterDonate" },
  { bit: 3, name: "beforeSwapReturnsDelta" },
  { bit: 2, name: "afterSwapReturnsDelta" },
  { bit: 1, name: "afterAddLiquidityReturnsDelta" },
  { bit: 0, name: "afterRemoveLiquidityReturnsDelta" },
] as const;

export type HookFlagName = (typeof HOOK_FLAGS)[number]["name"];

/** Seans is expected to carry exactly beforeInitialize, beforeSwap and afterSwap. */
export const EXPECTED_BITS: readonly number[] = [13, 7, 6];

export const EXPECTED_MASK = EXPECTED_BITS.reduce((mask, bit) => mask | (1 << bit), 0);

/** The two callbacks that could stand between an LP and their liquidity. */
export const REMOVE_LIQUIDITY_BITS: readonly number[] = [9, 8];

const LOW_14_BITS = 0x3fffn;

/** The low 14 bits of a hook address as a number in [0, 16383]. */
export function permissionMask(hookAddress: string): number {
  return Number(BigInt(hookAddress) & LOW_14_BITS);
}

export function isBitSet(mask: number, bit: number): boolean {
  return ((mask >> bit) & 1) === 1;
}

/** `10 0000 1100 0000`-style rendering of a 14-bit mask, bit 13 first. */
export function maskToBinary(mask: number): string {
  const bits = mask.toString(2).padStart(14, "0");
  return `${bits.slice(0, 2)} ${bits.slice(2, 6)} ${bits.slice(6, 10)} ${bits.slice(10, 14)}`;
}
