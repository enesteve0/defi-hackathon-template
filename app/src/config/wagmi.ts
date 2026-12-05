import { createConfig, fallback, http, injected } from "wagmi";
import { chain, fuji } from "./contracts";

/**
 * Public Fuji endpoints, tried in this order only when the one before fails
 * (rate limit, timeout, network). Each answers CORS from any origin and, on
 * 5 Dec 2026, returned the same quote, OutsideBand refusal and pinned-block
 * withdrawal simulation as `fuji.rpcUrl`.
 */
const FALLBACK_RPC_URLS = [
  "https://avalanche-fuji-c-chain-rpc.publicnode.com",
  "https://avalanche-fuji.drpc.org",
] as const;

/**
 * No retries on one endpoint and a short timeout, so a refused or slow one
 * hands over at once. A revert is an answer, not a failure: viem returns it
 * from the endpoint that gave it and does not ask the next one.
 */
const endpoint = (url: string) => http(url, { retryCount: 0, timeout: 4_000 });

/**
 * One chain (Avalanche Fuji), one transport (the public RPC with two public
 * fallbacks, in a fixed order), one connector type: `injected()`. Core and
 * MetaMask are both picked up through EIP-6963 discovery. There is no
 * WalletConnect.
 */
export const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: {
    [chain.id]: fallback([endpoint(fuji.rpcUrl), ...FALLBACK_RPC_URLS.map(endpoint)], { rank: false }),
  },
  batch: { multicall: true },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
