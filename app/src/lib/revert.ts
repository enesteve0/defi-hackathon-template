/**
 * Layered revert decoding. Free of project imports so `node --test` can load it;
 * the caller passes the ABI of every error it wants recognised.
 */
import { decodeErrorResult, type Abi, type Hex } from "viem";

/** Why a quote or swap did not go through, after peeling every wrapper. */
export type Refusal =
  | { kind: "outside-band"; startPrice: bigint; endPrice: bigint; lo: bigint; hi: bigint }
  | { kind: "reference-unavailable" }
  | { kind: "not-enough-liquidity" }
  | { kind: "other"; name: string | null };

/**
 * Peels `UnexpectedRevertBytes(inner)` (V4Quoter) and
 * `WrappedError(target, selector, reason, details)` (PoolManager) until the
 * hook's own error is reached.
 */
export function unwrapRevert(abi: Abi, data: Hex, depth = 0): Refusal {
  if (depth > 4) return { kind: "other", name: null };
  try {
    const decoded = decodeErrorResult({ abi, data });
    const args = (decoded.args ?? []) as readonly unknown[];
    switch (decoded.errorName) {
      case "UnexpectedRevertBytes":
        return unwrapRevert(abi, args[0] as Hex, depth + 1);
      case "WrappedError":
        return unwrapRevert(abi, args[2] as Hex, depth + 1);
      case "OutsideBand":
        return {
          kind: "outside-band",
          startPrice: args[0] as bigint,
          endPrice: args[1] as bigint,
          lo: args[2] as bigint,
          hi: args[3] as bigint,
        };
      case "ReferenceUnavailable":
        return { kind: "reference-unavailable" };
      case "NotEnoughLiquidity":
        return { kind: "not-enough-liquidity" };
      default:
        return { kind: "other", name: decoded.errorName };
    }
  } catch {
    return { kind: "other", name: null };
  }
}
