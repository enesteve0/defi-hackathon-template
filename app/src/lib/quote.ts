import { BaseError, ContractFunctionRevertedError, type Address, type PublicClient } from "viem";
import { fuji, pool, quoterAbi, revertAbi } from "@/config/contracts";
import { unwrapRevert, type Refusal } from "./revert";
import { searchLargestPassing, type LargestPassingResult } from "./search";

export type { Refusal } from "./revert";
export type { LargestPassingResult } from "./search";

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
  blockNumber?: bigint,
): Promise<Quote> {
  if (!pool) throw new Error("hook not deployed");
  try {
    const { result } = await client.simulateContract({
      address: fuji.organizer.quoter,
      abi: quoterAbi,
      functionName: "quoteExactInputSingle",
      args: [{ poolKey: pool.key, zeroForOne, exactAmount: amountIn, hookData: "0x" }],
      account,
      blockNumber,
    });
    return { ok: true, amountIn, amountOut: result[0] };
  } catch (error) {
    if (!isRevert(error)) throw error;
    return { ok: false, amountIn, refusal: refusalOf(error) };
  }
}

/**
 * Finds the largest passing amount in [1, refused - 1] with non-zero output.
 * Pins all quoter probes to one block when available so the bracket stays
 * consistent across RPC calls.
 */
export async function largestPassing(
  client: PublicClient,
  zeroForOne: boolean,
  refused: bigint,
  options?: { maxCalls?: number; hint?: bigint | null; directionImpossible?: boolean },
): Promise<LargestPassingResult> {
  if (options?.directionImpossible) {
    return { status: "none-in-direction", calls: 0 };
  }
  let pinnedBlock: bigint | undefined;
  try {
    pinnedBlock = await client.getBlockNumber();
  } catch {
    pinnedBlock = undefined;
  }
  return searchLargestPassing(
    async (amountIn) => {
      const quote = await quoteExactIn(client, zeroForOne, amountIn, undefined, pinnedBlock);
      return quote.ok ? { ok: true, amountOut: quote.amountOut } : { ok: false };
    },
    refused,
    options,
  );
}
