import { BaseError, ContractFunctionRevertedError, type Address, type PublicClient } from "viem";
import { fuji, pool, quoterAbi, revertAbi } from "@/config/contracts";
import { unwrapRevert, type Refusal } from "./revert";

export type { Refusal } from "./revert";

export type Quote =
  | { ok: true; amountIn: bigint; amountOut: bigint }
  | { ok: false; amountIn: bigint; refusal: Refusal };

/** The refusal behind any viem error thrown by a simulated or estimated call. */
export function refusalOf(error: unknown): Refusal {
  if (error instanceof BaseError) {
    const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError && reverted.raw) {
      return unwrapRevert(revertAbi, reverted.raw);
    }
  }
  return { kind: "other", name: null };
}

/** Network trouble is not a refusal; it is rethrown so the UI can say so. */
function isRevert(error: unknown): boolean {
  return (
    error instanceof BaseError &&
    error.walk((e) => e instanceof ContractFunctionRevertedError) instanceof ContractFunctionRevertedError
  );
}

/** Ask the organizers' V4Quoter by eth_call. Needs no wallet, balance or allowance. */
export async function quoteExactIn(
  client: PublicClient,
  zeroForOne: boolean,
  amountIn: bigint,
  account?: Address,
): Promise<Quote> {
  if (!pool) throw new Error("hook not deployed");
  try {
    const { result } = await client.simulateContract({
      address: fuji.organizer.quoter,
      abi: quoterAbi,
      functionName: "quoteExactInputSingle",
      args: [{ poolKey: pool.key, zeroForOne, exactAmount: amountIn, hookData: "0x" }],
      account,
    });
    return { ok: true, amountIn, amountOut: result[0] };
  } catch (error) {
    if (!isRevert(error)) throw error;
    return { ok: false, amountIn, refusal: refusalOf(error) };
  }
}

/**
 * The largest amount in [0, refused] that the quoter accepts, by bisection.
 * `maxCalls` bounds the RPC cost; the answer is exact to about refused / 2^maxCalls.
 */
export async function largestPassing(
  client: PublicClient,
  zeroForOne: boolean,
  refused: bigint,
  maxCalls = 12,
): Promise<{ amountIn: bigint; amountOut: bigint } | null> {
  let low = 0n;
  let high = refused;
  let best: { amountIn: bigint; amountOut: bigint } | null = null;
  for (let i = 0; i < maxCalls && high - low > 1n; i++) {
    const mid = (low + high) / 2n;
    const quote = await quoteExactIn(client, zeroForOne, mid);
    if (quote.ok) {
      best = { amountIn: mid, amountOut: quote.amountOut };
      low = mid;
    } else {
      high = mid;
    }
  }
  return best;
}
