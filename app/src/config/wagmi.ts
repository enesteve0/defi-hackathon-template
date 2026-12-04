import { createConfig, http, injected } from "wagmi";
import { chain, fuji } from "./contracts";

/**
 * One chain (Avalanche Fuji), one transport (the public RPC), one connector
 * type: `injected()`. Core and MetaMask are both picked up through EIP-6963
 * discovery. There is no WalletConnect.
 */
export const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: { [chain.id]: http(fuji.rpcUrl) },
  batch: { multicall: true },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
