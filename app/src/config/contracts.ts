/**
 * Single source of truth for chain config, addresses and ABIs.
 *
 * `fuji.json` is overwritten after each deploy, so nothing here may rely on the
 * literal types TypeScript infers from today's file (`hook: null`,
 * `receipts: never[]`). The JSON is cast once to an explicit shape and then
 * validated; a malformed value fails the build with the JSON path in the
 * message instead of shipping a broken link.
 */
import {
  encodeAbiParameters,
  getAddress,
  isHash,
  keccak256,
  parseAbi,
  type Address,
  type Hex,
} from "viem";
import { avalancheFuji } from "viem/chains";
import fujiJson from "./fuji.json";

/* -------------------------------------------------------------------------- */
/* Config shape                                                               */
/* -------------------------------------------------------------------------- */

export const RECEIPT_KINDS = [
  "deploy",
  "init",
  "liquidity",
  "freeze",
  "swap",
  "withdraw",
] as const;

export type ReceiptKind = (typeof RECEIPT_KINDS)[number];

/** `other` is any kind this build does not know yet; it still gets its explorer link. */
export type Receipt = { what: string; txHash: Hex; kind: ReceiptKind | "other" };

export type HookDeployment = {
  address: Address;
  deployTx: Hex;
  verified: boolean;
};

export type Token = { address: Address; symbol: string; decimals: number };

export type PoolKey = {
  currency0: Address;
  currency1: Address;
  fee: number;
  tickSpacing: number;
  hooks: Address;
};

type RawToken = { address: string; symbol: string; decimals: number };

type RawConfig = {
  chainId: number;
  rpcUrl: string;
  explorer: string;
  organizer: {
    poolManager: string;
    swapRouter: string;
    positionManager: string;
    quoter: string;
    stateView: string;
    permit2: string;
  };
  tokens: { usdc: RawToken; eurc: RawToken };
  feed: { address: string; description: string; decimals: number };
  hook: { address: string; deployTx: string; verified: boolean } | null;
  pool: {
    fee: number;
    tickSpacing: number;
    poolId: string | null;
    positionTokenId: string | number | null;
  };
  session: {
    closeOffset: number;
    closureLength: number;
    bandTicks: number;
    feeOpen: number;
    feeProtected: number;
  };
  receipts: { what: string; txHash: string; kind: string }[];
};

const raw = fujiJson as unknown as RawConfig;

/* -------------------------------------------------------------------------- */
/* Validation                                                                 */
/* -------------------------------------------------------------------------- */

function fail(path: string, problem: string): never {
  throw new Error(`src/config/fuji.json -> ${path}: ${problem}`);
}

function address(value: unknown, path: string): Address {
  if (typeof value !== "string") fail(path, "expected an address string");
  try {
    return getAddress(value);
  } catch {
    fail(path, `"${value}" is not a 20-byte hex address`);
  }
}

function hash(value: unknown, path: string): Hex {
  if (typeof value !== "string" || !isHash(value)) {
    fail(path, `"${String(value)}" is not a 32-byte hex hash`);
  }
  return value;
}

function token(value: RawToken, path: string): Token {
  return {
    address: address(value.address, `${path}.address`),
    symbol: value.symbol,
    decimals: value.decimals,
  };
}

function tokenId(value: string | number | null, path: string): bigint | null {
  if (value === null || value === undefined) return null;
  try {
    return BigInt(value);
  } catch {
    fail(path, `"${String(value)}" is not an integer token id`);
  }
}

function receipt(value: RawConfig["receipts"][number], index: number): Receipt {
  const known = RECEIPT_KINDS.find((kind) => kind === value.kind);
  return {
    what: String(value.what),
    // A wrong hash would publish a dead link, so it fails the build; an
    // unknown kind only loses its label.
    txHash: hash(value.txHash, `receipts[${index}].txHash`),
    kind: known ?? "other",
  };
}

if (raw.chainId !== avalancheFuji.id) {
  fail("chainId", `expected ${avalancheFuji.id} (Avalanche Fuji), got ${raw.chainId}`);
}

/* -------------------------------------------------------------------------- */
/* Typed config                                                               */
/* -------------------------------------------------------------------------- */

export const chain = avalancheFuji;

export const fuji = {
  chainId: avalancheFuji.id,
  rpcUrl: raw.rpcUrl,
  explorer: raw.explorer.replace(/\/+$/, ""),
  organizer: {
    poolManager: address(raw.organizer.poolManager, "organizer.poolManager"),
    swapRouter: address(raw.organizer.swapRouter, "organizer.swapRouter"),
    positionManager: address(raw.organizer.positionManager, "organizer.positionManager"),
    quoter: address(raw.organizer.quoter, "organizer.quoter"),
    stateView: address(raw.organizer.stateView, "organizer.stateView"),
    permit2: address(raw.organizer.permit2, "organizer.permit2"),
  },
  tokens: {
    usdc: token(raw.tokens.usdc, "tokens.usdc"),
    eurc: token(raw.tokens.eurc, "tokens.eurc"),
  },
  feed: {
    address: address(raw.feed.address, "feed.address"),
    description: raw.feed.description,
    decimals: raw.feed.decimals,
  },
  /** `null` until the hook is deployed. */
  hook: (raw.hook
    ? {
        address: address(raw.hook.address, "hook.address"),
        deployTx: hash(raw.hook.deployTx, "hook.deployTx"),
        verified: raw.hook.verified === true,
      }
    : null) as HookDeployment | null,
  pool: {
    fee: raw.pool.fee,
    tickSpacing: raw.pool.tickSpacing,
    positionTokenId: tokenId(raw.pool.positionTokenId, "pool.positionTokenId"),
  },
  session: {
    /** Seconds from the Unix epoch (a Thursday) to the first Friday 22:00 UTC. */
    closeOffset: raw.session.closeOffset,
    /** Friday 22:00 UTC -> Sunday 22:00 UTC. */
    closureLength: raw.session.closureLength,
    bandTicks: raw.session.bandTicks,
    /** LP fee in hundredths of a bip while the market is open (500 = 0.05%). */
    feeOpen: raw.session.feeOpen,
    /** LP fee in hundredths of a bip while protected (3000 = 0.30%). */
    feeProtected: raw.session.feeProtected,
  },
  receipts: raw.receipts.map(receipt),
};

/* -------------------------------------------------------------------------- */
/* Pool key and id                                                            */
/* -------------------------------------------------------------------------- */

// Uniswap v4 orders a pool's currencies by address. USDC must sort first for
// "currency0 = USDC, currency1 = EURC" (and every price formula built on it).
if (BigInt(fuji.tokens.usdc.address) >= BigInt(fuji.tokens.eurc.address)) {
  fail("tokens", "USDC must sort below EURC to be currency0 of the pool");
}

export function poolKeyFor(hooks: Address): PoolKey {
  return {
    currency0: fuji.tokens.usdc.address,
    currency1: fuji.tokens.eurc.address,
    fee: fuji.pool.fee,
    tickSpacing: fuji.pool.tickSpacing,
    hooks,
  };
}

/** `PoolId = keccak256(abi.encode(PoolKey))`. */
export function poolIdOf(key: PoolKey): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "address" },
        { type: "address" },
        { type: "uint24" },
        { type: "int24" },
        { type: "address" },
      ],
      [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks],
    ),
  );
}

export type Pool = { key: PoolKey; id: Hex };

function resolvePool(): Pool | null {
  if (!fuji.hook) return null;
  const key = poolKeyFor(fuji.hook.address);
  const id = poolIdOf(key);
  const declared = raw.pool.poolId;
  if (declared !== null && declared !== undefined) {
    // The quoter and router derive the id from the key, so a declared id that
    // disagrees means the page would read one pool and trade another.
    if (hash(declared, "pool.poolId").toLowerCase() !== id.toLowerCase()) {
      fail("pool.poolId", `declared ${declared} but the pool key hashes to ${id}`);
    }
  }
  return { key, id };
}

/** The Seans pool, or `null` while `hook` is `null`. */
export const pool: Pool | null = resolvePool();

/* -------------------------------------------------------------------------- */
/* Explorer links                                                             */
/* -------------------------------------------------------------------------- */

export function txUrl(txHash: Hex): string {
  return `${fuji.explorer}/tx/${txHash}`;
}

export function addressUrl(addr: Address): string {
  return `${fuji.explorer}/address/${addr}`;
}

/* -------------------------------------------------------------------------- */
/* ABIs (all of them live here)                                               */
/* -------------------------------------------------------------------------- */

const POOL_KEY_STRUCT =
  "struct PoolKey { address currency0; address currency1; uint24 fee; int24 tickSpacing; address hooks; }";

/** Seans hook. */
export const hookAbi = parseAbi([
  "function status() view returns (bool isProtected, uint48 closeTs, uint48 openTs)",
  "function frozen() view returns (uint48 closeTs, uint80 roundId, uint160 lo, uint160 hi)",
  "function findRound() view returns (uint80)",
  "function freeze(uint80 roundId)",
  "function POOL_ID() view returns (bytes32)",
  "event ReferenceFrozen(uint48 indexed closeTs, uint80 indexed roundId, int256 answer, uint256 updatedAt, uint160 lo, uint160 hi)",
  "error OutsideBand(uint160 startPrice, uint160 endPrice, uint160 lo, uint160 hi)",
  "error ReferenceUnavailable()",
  "error SessionOpen()",
  "error RoundNotEligible(uint80 roundId)",
  "error PoolNotAllowed()",
  "error InitializerOnly()",
  "error NotPoolManager()",
  "error HookNotImplemented()",
  "error UnexpectedDecimals()",
]);

/** Chainlink AggregatorV3Interface (EUR / USD, 8 decimals, USD per EUR). */
export const feedAbi = parseAbi([
  "function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
  "function getRoundData(uint80 _roundId) view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
  "function decimals() view returns (uint8)",
]);

/** Uniswap v4 StateView. */
export const stateViewAbi = parseAbi([
  "function getSlot0(bytes32 poolId) view returns (uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)",
  "function getLiquidity(bytes32 poolId) view returns (uint128 liquidity)",
]);

export const positionManagerAbi = parseAbi([
  POOL_KEY_STRUCT,
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function getPositionLiquidity(uint256 tokenId) view returns (uint128)",
  "function getPoolAndPositionInfo(uint256 tokenId) view returns (PoolKey poolKey, uint256 info)",
  "function modifyLiquidities(bytes unlockData, uint256 deadline) payable",
]);

/**
 * Uniswap v4 V4Quoter. Call with eth_call / simulateContract: it needs no
 * wallet, balance or allowance. When the hook refuses, it reverts with
 * `UnexpectedRevertBytes(inner)` where `inner` is the PoolManager's
 * `WrappedError` whose `reason` is the hook's own error.
 */
export const quoterAbi = parseAbi([
  POOL_KEY_STRUCT,
  "struct QuoteExactSingleParams { PoolKey poolKey; bool zeroForOne; uint128 exactAmount; bytes hookData; }",
  "function quoteExactInputSingle(QuoteExactSingleParams params) returns (uint256 amountOut, uint256 gasEstimate)",
  "error UnexpectedRevertBytes(bytes revertData)",
  "error QuoteSwap(uint256 amount)",
  "error NotEnoughLiquidity(bytes32 poolId)",
]);

/** The only PoolManager item the page needs: the wrapper around hook reverts. */
export const poolManagerAbi = parseAbi([
  "error WrappedError(address target, bytes4 selector, bytes reason, bytes details)",
  "event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)",
]);

/** Organizer swap router. The caller pays through a plain ERC-20 approve (no Permit2). */
export const swapRouterAbi = parseAbi([
  POOL_KEY_STRUCT,
  "struct ExactInputSingleParams { PoolKey key; bool zeroForOne; uint128 amountIn; uint128 amountOutMinimum; address recipient; uint256 deadline; bytes hookData; }",
  "function exactInputSingle(ExactInputSingleParams params) payable returns (uint256 amountOut)",
]);

export const erc20Abi = parseAbi([
  "function balanceOf(address owner) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
]);

/** Every custom error a quote or swap can surface, for layered decoding. */
export const revertAbi = [
  ...quoterAbi.filter((item) => item.type === "error"),
  ...poolManagerAbi.filter((item) => item.type === "error"),
  ...hookAbi.filter((item) => item.type === "error"),
] as const;
