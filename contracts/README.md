# contracts/

`SeansHook`, its tests and its deployment script. This is a Foundry project. Its only dependency is Uniswap `v4-periphery`, a git submodule under `lib/`.

| Path | What it is |
|---|---|
| `src/SeansHook.sol` | The hook: weekly calendar, proven reference freeze, price band, fee override |
| `src/interfaces/` | `ISeansHook` and the minimal Chainlink feed interface |
| `test/SeansHook.t.sol` | Unit and fuzz tests, with stand-ins for the feed and the pool price |
| `test/SeansFork.t.sol` | Tests on a fork of Fuji against the organizers' Uniswap v4 contracts |
| `test/SeansFeedReplay.t.sol` | Replay of a real feed weekend |
| `test/SeansScript.t.sol` | Rehearsal of the deployment script's stages |
| `test/SeansLive.t.sol` | Tests on a fork of Fuji against the deployed hook, its pool and its position |
| `test/SeansMainnet.t.sol` | Tests on a fork of Avalanche mainnet against Uniswap's v4 PoolManager, Circle's tokens and the Chainlink feed |
| `script/Seans.s.sol` | Staged deployment: approvals, hook, pool, demo transactions |
| `broadcast/` | Records of the transactions the script sent to Fuji |

Build and test. The fork tests read the public Fuji and C-Chain RPCs; no key is needed.

```sh
git submodule update --init --recursive
forge build
forge test
```

Addresses, the security notes and the deployment commands are in the root README, sections 3, 8 and 11.
