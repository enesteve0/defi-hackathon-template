# Seans

**A Uniswap v4 hook on Avalanche. While the reference market is closed, a swap can end inside a band around the last pre-close Chainlink price. If it ends outside, it must move closer and stay on the same side. The hook cannot block liquidity removal.**

**Try it in two minutes, no wallet:** [live demo](https://enesteve0.github.io/seans-demo/) · [verified hook on Fuji](https://testnet.snowtrace.io/address/0x45c0c096526f048271Ff571623e98f1188cf60C0#code) · [8 demo transactions](#32-transactions-the-demo-shows), 5 of them inside this weekend's closure · [video](https://youtu.be/0XpCQrp5jNw)

**In one minute**

- **Problem.** EURC/USDC trades in AMM pools around the clock. The FX market that prices it is closed for about 48 hours every weekend, and a standard pool has no rule for those hours. This weekend it showed: 46 minutes after Friday's close, one purchase for 639 USDC moved a real EURC/USDC pool on Avalanche mainnet about 3 percent away from the last Chainlink price (section 5).
- **What Seans does.** The band extends 75 ticks (about 0.75 percent) on each side of the last pre-close Chainlink EUR/USD price. A pool already outside can trade back toward the band, including in several steps on the same side. A swap starting inside must finish inside. The LP fee is 0.30% during protection and 0.05% while open.
- **What it cannot do.** It cannot block an LP's exit. It holds no tokens and has no owner, no pause and no upgrade.
- **What is live.** The hook on Avalanche Fuji with verified source, in the organizers' Uniswap v4 DEX. This weekend's reference was frozen on chain at the real FX close. 8 demo transactions. A demo page that needs no wallet. Nothing is mocked.
- **What is checked.** 77 contract tests: 22 on Fuji forks, 4 of them against the deployed hook itself, and 5 on a fork of Avalanche mainnet against Uniswap's own v4 PoolManager. Every function of the hook is called by a test. Also 26 frontend tests, Slither and an independent review (section 8).
- **Why 75 ticks.** It is a demo setting. In 245 completed weekends of the Chainlink EUR/USD feed on Avalanche mainnet, the first price after the reopening was within 75 ticks of the last price before the close in 244 (section 13).
- **Who would pay, and what comes next.** The hook takes no cut of swaps. The plan is a managed service for the issuer or venue that opens the pool. The price hypothesis is 500 USD per pool per month after a free 90-day pilot, below the 750 USD per market per month that a public risk-management proposal implies (section 6). The owner continues after the hackathon at about 10 hours a week (section 14).
- **What we do not claim.** No LP savings, no evidence that weekends are worse than weekdays, and no customer yet.

![The live page during the weekend closure: protected, Chainlink round 965 frozen as the reference, the pool price inside the band](docs/assets/seans-state-card.jpg)

Seans is Turkish for a trading session. Terms used on this page:

| Term | Meaning here |
|---|---|
| Pool | A pair of tokens in Uniswap v4 that anyone can trade against. The pool sets its price by formula from its own state. This kind of market is an automated market maker (AMM). |
| Hook | A contract that a Uniswap v4 pool calls before and after pool actions such as swaps. |
| Reference market | The off-chain market that prices the pool's assets. For this pool it is the foreign-exchange (FX) market for EUR/USD. |
| Oracle | A contract that publishes the reference market's price on chain. Here it is a Chainlink data feed. Each price it publishes is a round, with an id and a time. |
| Tick | A price step of 0.01 percent. A price that is 75 ticks higher is about 0.75 percent higher. |
| Band | The price range from 75 ticks below to 75 ticks above the reference price. |
| Closure | The weekly window in which the reference market is closed. In this contract: Friday 22:00 UTC to Sunday 22:00 UTC. |
| LP | Liquidity provider: a party that deposits tokens into the pool and earns the swap fee. |

---

## 1. At a glance

| | |
|---|---|
| **Event** | DeFi Hackathon · 4Vision × Team1 Türkiye · 2–5 Dec 2026 · Arkhaus İstanbul |
| **Challenge / track** | Trading & Liquidity |
| **Short description** | Tokenized stocks and FX stablecoins trade in AMM pools around the clock while the markets that price them close, and a standard pool has no rule for those hours. Seans is a Uniswap v4 hook for one USDC/EURC pool on Avalanche Fuji: while the FX market is closed, a swap must end inside a band of 75 ticks either side of the last Chainlink EUR/USD price published before the close, or, if the pool is already outside, bring it strictly closer to that band on the same side. The hook holds no tokens, has no owner, and has no callback on adding or removing liquidity, so it cannot stop an LP from leaving. |
| **Repository** | https://github.com/enesteve0/defi-hackathon-template |
| **Live demo** | https://enesteve0.github.io/seans-demo/ (reads the live hook, pool and feed on Fuji) |
| **Demo video** | https://youtu.be/0XpCQrp5jNw (2.5 minutes at most) |
| **Pitch deck** | Not published separately (optional row) |
| **Network** | Avalanche Fuji (43113) |
| **L1 bonus claimed** | No |
| **Tech stack** | Solidity 0.8.26, Foundry, Uniswap v4 (hook), Chainlink data feed, Next.js, wagmi, viem, Tailwind CSS |
| **Team** | Enes Özkan (solo), see [Team](#14-team) |
| **Status** | Working on Fuji. The hook is deployed with verified source, the reference of the current closure is frozen on chain, and five of the eight demo transactions in section 3.2 ran inside the real weekend closure; the other three ran in the 40 minutes before it. The test suite passes, including tests on a fork of Fuji against the organizers' live contracts and the deployed hook itself, and tests on a fork of Avalanche mainnet (section 11). Nothing is mocked. |

## 2. Event partner technologies

**Partner(s) of this event:** Avalanche (main). DT Cloud and Boundless (supporters).

**Did you use the partner's products?** Yes: Avalanche C-Chain, on the Fuji testnet. DT Cloud and Boundless were not used: the product has no backend and no AI component.

**What Avalanche does in this product:** The hook and its pool run on Avalanche Fuji. Every swap goes through the hackathon organizers' own Uniswap v4 deployment on Fuji: their PoolManager (the Uniswap v4 contract that holds all pools) calls the hook before and after each swap. The pool holds Circle's Fuji USDC and EURC. The reference price is the Chainlink EUR/USD data feed on Fuji. The fork tests (tests that run on a local copy of the chain's state at a pinned block) use these live contracts (section 11).

The target market is on Avalanche too. Ava Labs announced on 9 November 2026 that Avalanche will provide the core ledger technology to the clearing firm of an NYSE-affiliated upcoming digital trading platform for tokenized securities, designed for 24/7 trading, clearing and settlement, subject to regulatory approvals ([announcement](https://www.prnewswire.com/news-releases/avalanche-to-serve-as-core-ledger-technology-for-clearing-and-settlement-of-nyse-affiliated-upcoming-tokenized-securities-platform-302932803.html)). That platform is planned, not live, and it is a clearing ledger, not a DEX. Seans has no relation to it. It matters here for one reason: a platform designed for 24/7 trading means trading through the hours when the reference market is closed. Circle's EURC and USDC are deployed natively on Avalanche.

**Ready for C-Chain mainnet, not deployed there.** `contracts/test/SeansMainnet.t.sol` forks Avalanche mainnet at a block inside this weekend's closure and deploys the hook in the fork against [Uniswap's own v4 PoolManager](https://docs.uniswap.org/contracts/v4/deployments) (`0x06380C0e0912312B5150364B9DC4542BA0DbBc85`), Circle's mainnet USDC and EURC, and the Chainlink mainnet EUR/USD feed. There the reference freezes (round 4592, 1.08270 USD per EUR), a swap inside the band passes with the 0.30% fee, a swap that would leave the band reverts, and liquidity can be removed. Nothing of this project is deployed on mainnet.

**What you would lose on another EVM chain:** Everything the product is built on and checked against: the organizers' Uniswap v4 deployment on Fuji (PoolManager, swap router, PositionManager, quoter), Circle's EURC and USDC, the Chainlink EUR/USD feed, and the 27 fork tests (22 on Fuji, 5 on C-Chain mainnet). The evidence is Avalanche data too: 214 real weekend swaps of a Uniswap v4 EURC/USDC pool on C-Chain mainnet, and 245 weekends of the Chainlink EUR/USD feed there (sections 13 and 15). The Solidity itself is portable to any chain with Uniswap v4. The deployment, those tests, the dataset and the market case would have to be redone.

| Partner | Product | What it does in your project | How central is it? |
|---|---|---|---|
| Avalanche | C-Chain, Fuji testnet (chain id 43113) | Hosts `SeansHook` and its USDC/EURC pool. All demo transactions settle here. | Core |
| Avalanche (hackathon organizers) | Uniswap v4 deployment on Fuji: PoolManager, V4SwapRouter, PositionManager, V4Quoter | The pool lives in the PoolManager, which calls the hook. Swaps, liquidity and quotes go through the other three. | Core |
| Avalanche (Chainlink on Fuji) | Chainlink EUR/USD data feed | Source of the reference price, and of the signal that the market has reopened. | Core |
| Avalanche (Circle on Fuji) | USDC and EURC | The pool's two tokens. | Core |
| Avalanche | C-Chain mainnet (chain id 43114) | Target of the mainnet fork tests (Uniswap's v4 PoolManager, Circle's USDC and EURC, the Chainlink EUR/USD feed). Source of the datasets: 214 weekend swaps of a Uniswap v4 EURC/USDC pool with a weekday comparison (section 15), 245 weekends of the feed (section 13) and the weekend in progress (section 5). Nothing of this project is deployed there. | Supporting |
| DT Cloud | None | Not used. | Not used |
| Boundless | None | Not used. | Not used |

**Bonus tasks attempted:** None.

## 3. Onchain deployments

Seans deploys one contract, `SeansHook`. Every other contract it calls already exists on Fuji and is listed in a separate table below. Only `SeansHook` belongs in `hackathon.json` → `deployments`.

### 3.1 Contracts

| Network | Contract / purpose | Address | Explorer link | Verified source |
|---|---|---|---|---|
| Avalanche Fuji (43113) | `SeansHook`: the hook of the one USDC/EURC pool. It holds the calendar, the reference and the band rule. | `0x45c0c096526f048271Ff571623e98f1188cf60C0` | [Snowtrace](https://testnet.snowtrace.io/address/0x45c0c096526f048271Ff571623e98f1188cf60C0) | Yes, through Routescan |

Deploy transaction: [`0x37452038e865d4372455f58d1871db5c8188382e71ad97f055fc7cf814a496f3`](https://testnet.snowtrace.io/tx/0x37452038e865d4372455f58d1871db5c8188382e71ad97f055fc7cf814a496f3) (block 62,108,150, Friday 4 December 2026 at 21:20 UTC, after kickoff). Pool id: `0x86a7547f891b00e52d9845591b36e5165254c6f1ec2b9b59fb4fc662c529eb7d`.

How the hook is deployed:

- Uniswap v4 reads a hook's permissions from the low 14 bits of its address. Seans needs an address whose bits are `0x20C0`. The deployment script searches for a salt (a free number that enters the address calculation) that gives such an address, and deploys through the deterministic CREATE2 deployer, a contract that creates other contracts at an address fixed by the salt and the code.
- The deploy transaction is therefore a call to that deployer, not a direct contract creation. Its receipt has no `contractAddress` field. The hook's address can be recomputed from the deployer, the salt and the code.
- The account that deploys the hook is also the only account that may initialize the pool (`INITIALIZER`). It has no other power.

**External contracts on Fuji that the product calls.** They are not ours, they were not deployed by us, and they are not listed in `hackathon.json`. Explorer: https://testnet.snowtrace.io

| Contract | Whose | Address | What Seans uses it for |
|---|---|---|---|
| Uniswap v4 PoolManager | Hackathon organizers | [`0x908fEB9E2B24b6ef4DE9FA377740214f770B4472`](https://testnet.snowtrace.io/address/0x908fEB9E2B24b6ef4DE9FA377740214f770B4472) | Holds the pool. Calls the hook on initialization and on every swap. |
| V4SwapRouter | Hackathon organizers | [`0x58C4Ac39F853dEC20fCfb95CFb6A837801783D84`](https://testnet.snowtrace.io/address/0x58C4Ac39F853dEC20fCfb95CFb6A837801783D84) | Entry point for swaps (`exactInputSingle`). |
| PositionManager | Hackathon organizers | [`0x08Ee70759839fDCf0eC783768572fcF8728229F3`](https://testnet.snowtrace.io/address/0x08Ee70759839fDCf0eC783768572fcF8728229F3) | Adds and removes liquidity (`modifyLiquidities`). |
| V4Quoter | Hackathon organizers | [`0x2662b148559b8dCb86fC58C4C41583734E227730`](https://testnet.snowtrace.io/address/0x2662b148559b8dCb86fC58C4C41583734E227730) | Previews a swap, including a refusal by the hook, without a wallet. |
| StateView | Hackathon organizers | [`0x66b21fa542CcCB3584B15C4191D21d2DB76E34F1`](https://testnet.snowtrace.io/address/0x66b21fa542CcCB3584B15C4191D21d2DB76E34F1) | Read-only pool state for the demo page. |
| Permit2 | Uniswap, at its standard address | [`0x000000000022D473030F116dDEE9F6B43aC78BA3`](https://testnet.snowtrace.io/address/0x000000000022D473030F116dDEE9F6B43aC78BA3) | Token allowance for the PositionManager. |
| USDC | Circle | [`0x5425890298aed601595a70AB815c96711a31Bc65`](https://testnet.snowtrace.io/address/0x5425890298aed601595a70AB815c96711a31Bc65) | currency0 of the pool. |
| EURC | Circle | [`0x5E44db7996c682E92a960b65AC713a54AD815c6B`](https://testnet.snowtrace.io/address/0x5E44db7996c682E92a960b65AC713a54AD815c6B) | currency1 of the pool. |
| EUR/USD data feed | Chainlink | [`0x9F5c46674d14ec1ba3877f3eE3e7D93D138221f0`](https://testnet.snowtrace.io/address/0x9F5c46674d14ec1ba3877f3eE3e7D93D138221f0) | The reference price. |
| CREATE2 deployer | Public utility contract | [`0x4e59b44847b379578588920cA78FbF26c0B4956C`](https://testnet.snowtrace.io/address/0x4e59b44847b379578588920cA78FbF26c0B4956C) | Deploys the hook at an address that carries the permission bits. |

### 3.2 Transactions the demo shows

| What happens | Network | Explorer link |
|---|---|---|
| The pool is initialized about 110 ticks above the reference, outside the band, on purpose | Avalanche Fuji | [`0x43685472…5fad`](https://testnet.snowtrace.io/tx/0x436854723868e227e3823e0b5d017507ab8d5e809a73463f94e11f90b2555fad) |
| Liquidity is added through the organizers' PositionManager (position 12) | Avalanche Fuji | [`0xc384fdf1…35bb`](https://testnet.snowtrace.io/tx/0xc384fdf1c9231787b653349683aa4060b5563f58d46ce3ac01590013931e35bb) |
| Swap while the session was still open: the `Swap` event records an LP fee of 500 (0.05%) and no band applies | Avalanche Fuji | [`0x1eccf2f3…583f`](https://testnet.snowtrace.io/tx/0x1eccf2f3cb3e20da943ed5139eb8ebc94fe7073a3c3a85b1232add4479a7583f) |
| `freeze` stores the last Chainlink round before the close (round 965, 1.08362 USD per EUR) as the reference of this closure | Avalanche Fuji | [`0xe4f9af1b…d6ed`](https://testnet.snowtrace.io/tx/0xe4f9af1b7decf7a29d15cb7fe8f719e13d4d05729ef81e5e2ef90eb7b166d6ed) |
| Corrective swap (USDC in): the pool moves from tick −696 to −707, closer to the band and still outside it (band edge −729); LP fee 0.30% | Avalanche Fuji | [`0x891b2a63…2670`](https://testnet.snowtrace.io/tx/0x891b2a63d42f41574a9288037df1fdb206c8a6bb93b88af7ddc59909c6532670) |
| Corrective swap (USDC in): the pool ends inside the band, at tick −766; LP fee 0.30% | Avalanche Fuji | [`0xa25e27c0…911f`](https://testnet.snowtrace.io/tx/0xa25e27c0a02b7d1ef88c5aeae2fe46923fd360257dda244f3a72e9460f76911f) |
| In-band swap (EURC in): the pool stays inside the band, at tick −757; LP fee 0.30% | Avalanche Fuji | [`0x63e46b0f…344e`](https://testnet.snowtrace.io/tx/0x63e46b0fbd940c8d7b1a949da329b6ae24bf74bf01338be3e6b9920d7fdd344e) |
| Partial liquidity withdrawal (a tenth of position 12) while the band applies | Avalanche Fuji | [`0x05c9423c…f9df`](https://testnet.snowtrace.io/tx/0x05c9423cf33b21c865bc006bd6f240cb46a15b7744f36baf2b55721b5540f9df) |

Gas used, from the receipts: a closed-session swap through the organizers' router 150,358 to 167,324; `freeze` 119,547; the withdrawal 199,216; the hook's deployment 1,322,452.

If Snowtrace shows a browser check, the same records open on Avalanche's own explorer: the [hook](https://build.avax.network/explorer/fuji/c-chain/address/0x45c0c096526f048271Ff571623e98f1188cf60C0), the [first corrective swap](https://build.avax.network/explorer/fuji/c-chain/tx/0x891b2a63d42f41574a9288037df1fdb206c8a6bb93b88af7ddc59909c6532670) and the [liquidity withdrawal](https://build.avax.network/explorer/fuji/c-chain/tx/0x05c9423cf33b21c865bc006bd6f240cb46a15b7744f36baf2b55721b5540f9df). For any other hash, put it after `https://build.avax.network/explorer/fuji/c-chain/tx/`.

Three things a reader should know about these transactions:

- **The pool is a small demo pool.** It was funded with faucet tokens, about 14 USDC and 15 EURC at the start. Each swap is under 1 USDC, and every transaction is from the deployer's account.
- **The pool starts outside the band on purpose.** It is initialized about 110 ticks above the reference, and the band ends 75 ticks above it. Once the market is closed no swap can push the pool out of the band, so starting outside it is the only way to show the corrective path with real transactions. "Above" is in pool terms, EURC per USDC; in USD per EUR, the way the feed quotes, the same pool is below the band.
- **One open-session swap exists on chain.** The hook was deployed on Friday at 21:20 UTC, 40 minutes before the FX close, and one small swap went through while the session was open (fee 0.05%, no band). Everything after it happens inside the closure. The market reopens on Sunday at 22:00 UTC, after judging, so the reopening is shown by the feed replay tests (section 8.1), not live.

### 3.3 Own Avalanche L1

N/A: we run on C-Chain. The deployment is on Fuji, the C-Chain testnet. No L1 bonus is claimed.

## 4. Built at the event

- **First commit of the project:** 2 Dec 2026, 21:32 TRT (UTC+3), which is 18:32 UTC. Commit `59dcc05`. Kickoff was 2 Dec 2026, 19:00 TRT (16:00 UTC). The history also holds three commits from 30 Nov 2026 by the template's author: they are the organizers' template and contain no project code. Nothing of this project existed before kickoff.
- **Open-source libraries / starter kits:** the table below.
- **How you used AI:** Claude Code planned the work and wrote the contracts, tests, scripts and this README. OpenAI Codex built the rehearsal dataset and the LP withdrawal preview and reviewed the hook. Gemini took part in the design discussion and wrote fixes to the demo page. A second Claude Code session did the polish pass on the demo page (contrast, states, keyboard and screen-reader fixes) and added the RPC fallback. The design rules it followed were written at the event and are in `app/DESIGN.md`; they adapt principles from the owner's earlier, private design notes, and no code, components, styles or assets from before the event were reused. Enes chose the project and approved its scope and stages. No AI runs in the product.

| Library / starter kit | Version | Used for |
|---|---|---|
| DeFi Hackathon template | As forked from the organizers | README structure, `hackathon.json`, the submission check |
| Uniswap [`v4-periphery`](https://github.com/Uniswap/v4-periphery), a git submodule | Commit `c6e4754dab11bd38c6f08ac51c3c868569e93d64` | Hook interfaces and libraries, PositionManager and quoter interfaces, the salt search for the hook address. It brings `v4-core` at `59d3ecf`, forge-std, solmate and permit2. |
| Foundry | 1.10.1 | Build, unit tests, fork tests, deployment script |
| Solidity | 0.8.26, EVM version cancun | Contract language. Cancun provides transient storage (storage that is erased at the end of the transaction). |
| Next.js and React (`create-next-app` scaffold) | 16.5.0 and 19.3.1 | Frontend |
| wagmi and viem | ^2.19.5 and ^2.58.10 | Chain reads and wallet connection |
| TanStack Query | ^5.108.4 | Request caching for wagmi |
| Tailwind CSS | 4.3.3 | Styling |
| Radix UI accordion (`@radix-ui/react-accordion`) | ^1.3.2, MIT | The FAQ on the demo page |
| class-variance-authority, clsx and tailwind-merge | ^0.7.1 (Apache-2.0), ^2.1.1 (MIT) and ^3.7.3 (MIT) | Component variants and class joining in the demo page |
| lucide-react | ^1.88.0, ISC | Icons in the page's introduction and FAQ |
| [Magic UI](https://github.com/magicuidesign/magicui) components BorderBeam, Marquee, BlurFade, AnimatedBeam, NumberTicker and ScrollProgress, copied and adapted in `app/src/components/magicui/`; `motion` | Magic UI: MIT, taken from its public registry on 5 December 2026. `motion`: ^15.0.1, MIT | A moving border on the page's live card, a moving strip under the introduction, fade-ins on the introductory blocks, a three-node diagram, counting numbers and a scroll progress bar |
| Paper Shaders (`@paper-design/shaders-react`) | ^0.0.84, Apache-2.0 | An animated gradient behind the page's introduction and a dithered texture on its closing band |
| [React Bits](https://reactbits.dev) SpotlightCard, copied unchanged into `app/src/components/reactbits/` | MIT with the Commons Clause condition; the licence text is in that folder | A hover highlight on the three "how it works" cards |
| [Lucide](https://lucide.dev) icons: seven icons, their paths copied into `app/src/components/icons.tsx` | 1.24.0, ISC licence; five of the seven derive from Feather (MIT). Both notices are in the file. | Icons in the demo page |
| Slither | 0.11.6 | Static analysis |

Milestone commits, oldest first (a row with several commits is placed by its first one). Dates and the full list are in `git log`.

| Commit | What it added |
|---|---|
| `59dcc05` | Start from the hackathon template |
| `ac2c29d` | Foundry project pinned to Uniswap `v4-periphery` `c6e4754` |
| `2f0ce8a` | The hook: weekly calendar, proven reference freeze, price band |
| `a4a3c2f` | Unit tests for the calendar, the freeze rules and the band rule |
| `3248230` | Fork tests against the organizers' Fuji PoolManager, router, PositionManager and quoter |
| `552bfe2` | Weekend rehearsal dataset, regenerated from public mainnet swaps |
| `9584c9a` | Next.js app scaffold with wagmi, Fuji config and ABIs |
| `15f311d` | Staged Fuji deployment script with a fork rehearsal |
| `d109985` | Replay of a real feed weekend |
| `2ef42ba`, `ea2dd54` | Fixes from the independent review |
| `0890025` | Fork test of a swap filled exactly to the band edge |
| `6eee2c8`, `7a4f274`, `20511db` | Demo page: calendar, price and permission-bit math with tests, config validation, the page with its seven sections |
| `d8ac732`, `00d2fad` | Deployment on Fuji with verified source; the reference frozen at the real FX close; the demo transactions |
| `4b0cb0c`, `9ac957a` | Rehearsal labels computed from exact prices; a reproducible weekday comparison |
| `2344f3b`, `9a41efb` | Demo page: corrected status text and a bounded search for the largest amount that still passes |
| `bd681b3` | Fork tests against the deployed hook: its stored reference, its pool and its position |
| `1598ed2`, `f1e931e` | Demo page: a wallet-free preview of an LP withdrawal |
| `f175627` | Reopening gaps of the Chainlink EUR/USD feed over 245 weekends on Avalanche mainnet |
| `5026e3d` | Fork tests on Avalanche mainnet against Uniswap's v4 PoolManager |
| `0aaf910` | The same rule applied to the weekend in progress on the mainnet pool: `--this-weekend` |
| `062c333`, `de70155` | Demo page: polish pass (contrast, result notes, keyboard and screen-reader fixes) |
| `5337a2e` | Demo page: fallback to two more public Fuji RPC endpoints |
| `1bf989e` | Design rules of the demo page, with a check that enforces them |
| `3b501dc`, `53ca8f1`, `9b8a9a8`, `b79d4ce`, `4c51917` | Demo page: light theme with dark panels, an introduction with a live card and this weekend's mainnet example, a FAQ, motion effects |

---

## 5. Problem

EURC/USDC trades in AMM pools around the clock. The FX market that prices it is closed every weekend from Friday 17:00 to Sunday 17:00 New York time; in winter that is 22:00 UTC, the fixed hours this hook uses (section 13). Tokenized stocks have the same shape (a weekend closure, a daily pause and holidays); they are the next step, not this build (section 13).

**This weekend, on Avalanche mainnet.** The Uniswap v4 EURC/USDC pool that section 15 studies has no hook. On Friday 4 December 2026 at 22:46:42 UTC, 46 minutes after the FX close, one purchase of 578 EURC for 639 USDC moved that pool from 24 ticks to 302 ticks (whole pool ticks) from the last Chainlink EUR/USD price before the close: about 3 percent ([`0xce7b064b…fd4f`](https://snowtrace.io/tx/0xce7b064b3f1178c3dd420ade3489bc271693c4a2babe81ee26a090dfb0e0fd4f)). The buyer paid 1.1054 USD per EUR against a reference of 1.0827. Other traders moved the pool back inside 75 ticks in ten minutes. At 23:11:08 UTC a purchase for 449 USDC moved it to 226 ticks ([`0xe2d2ac19…28fd`](https://snowtrace.io/tx/0xe2d2ac1916ab3ca58bc41af3246ea1115f5b3bed220031739a968af88f8c28fd)). For scale: over 245 weekends the Chainlink price itself moved more than 75 ticks between close and reopening once, and never more than 116 (section 13). `node scripts/rehearsal/build.mjs --this-weekend` lists every swap of that pool since the close with its label; the snapshot in `scripts/rehearsal/this-weekend.json` covers the first nine hours: 19 swaps, of which the rule at 75 ticks would have refused these two. The pool is thin, and the same limits apply as in section 15: with a hook, prices and behaviour would differ.

**Regulators and exchanges treat closed and overnight hours as a price problem.**

- NYSE Arca starts trading 23 hours a day, 5 days a week on Sunday 6 December 2026. It still closes from Friday 20:00 ET to Sunday 21:00 ET (49 hours), pauses for one hour on weekdays and closes on holidays. Source: [NYSE Arca Regulatory Memo RM-26-08, 10 Nov 2026](https://www.nyse.com/publicdocs/nyse/markets/nyse-arca/rule-interpretations/2026/Extended_Hours_Trading_%28Arca_Equities%29_%2811.10.2026%29.pdf).
- For the overnight session, US equity markets are due to get price bands, expected to start on the same date. A trade may not execute more than 20 percent below the lower, or 20 percent above the higher, of two reference prices fixed beforehand: the official closing price and the consolidated last round lot sale as of 7:30 p.m. ET. Trading centers must prevent trades outside the bands, and there is no automatic trading pause. The bands cover the overnight session, not the weekend. Sources: SEC Releases [34-106042](https://www.sec.gov/files/rules/sro/nms/2026/34-106042.pdf) (5 Aug 2026, approval of the plan amendment), [34-106624](https://www.sec.gov/files/rules/sro/nms/2026/34-106624.pdf) (7 Oct 2026, the 7:30 p.m. time) and [34-106989](https://www.sec.gov/files/rules/sro/nysearca/2026/34-106989.pdf) (25 Nov 2026, NYSE Arca's rule filing).
- The SEC order of 17 September 2026 that permits trading tokenized stocks through AMM pools says that pool prices "could dislocate" from the share price. It makes each venue describe "any circuit breakers or reference price bands", and its procedures for trading while the markets for the underlying securities are closed. Source: [SEC Release 34-106402](https://www.sec.gov/files/rules/exorders/2026/34-106402.pdf).
- IOSCO reported on 18 November 2026 that trading tokenized stocks while the underlying market is closed may lead to lower liquidity, wider price gaps and prices formed on incomplete information. Source: [IOSCO, Tokenization of Financial Assets: 2026 Monitoring Report](https://www.iosco.org/library/pubdocs/pdf/IOSCOPD832.pdf).
- One public incident: on 3 July 2025 the tokenized Amazon share AMZNX printed 23,781.22 USD on the Jupiter exchange, more than 100 times the share's closing price. Source: [a summary of a Wall Street Journal report](https://tech.slashdot.org/story/25/07/16/1428240/stock-tracking-tokens-debut-with-price-chaos-amazon-token-spikes-100x). That market is not on Avalanche, and the report does not say whether the stock market was closed at that moment.

**A standard AMM pool has no such rule.** While the reference market is shut there is nothing to arbitrage against, and one trade in a thin pool can move the price far from the last published reference price. Whoever trades into that price, or reads it, carries the result: a trader, a lending protocol, a portfolio valuation, the token's issuer.

**How this is handled today.**

| Example | What its own public information says |
|---|---|
| Dinari | Its Friday 20:00 to Sunday 20:00 ET session is blockchain only, limit orders only, with limited tickers and lower liquidity ([Dinari trading hours](https://docs.dinari.com/docs/trading-hours.md)). |
| Ondo | Weekend trading is enabled per asset, and each asset has its own off-hours limit. At the limit, quote requests may be declined ([Ondo off-hours trading](https://docs.ondo.finance/ondo-stocks/off-hours-trading)). |
| Kraken (xStocks) | While a stock's market is closed, limit orders are post-only and market orders wait for the next open ([Kraken market hours](https://support.kraken.com/articles/market-hours-explained), updated 11 Nov 2026). |
| Chainlink (the oracle side) | Its [24/7 smoothed tokenized equity feeds](https://docs.chain.link/data-feeds/tokenized-equity-feeds/24-7) keep publishing a weekend price, built from perpetual futures, for lending protocols. The same page says that off-hours prices can be manipulated and that other tokenized equities stay on feeds that hold the last Friday price. |
| The largest EURC/USDC pool we found on Avalanche (on Blackhole) | About 121,000 USD of liquidity on 4 December 2026, read from a public market-data API; the reading is not stored in this repository. |

**Why that is not good enough.** The first three are rules of single venues: they limit which orders are accepted, and they do not exist inside an AMM pool, where any swap executes against the pool at once. The fourth is an input for lending protocols, not a rule on swaps. The last row shows how small these pools are today. What is missing is a rule inside the pool itself: one that ties the pool's price to the last published reference price while the reference market is closed, and that does not lock up the LPs' funds to do so.

## 6. Solution

Seans is one contract, `SeansHook`, attached to one Uniswap v4 pool on Avalanche Fuji: USDC as currency0, EURC as currency1, a dynamic fee (the hook sets the fee for each swap) and tick spacing 1 (a liquidity range can start at any tick). It uses the same structure as the overnight rule above: a reference fixed before the close, a band around it, and prevention inside the venue instead of a pause. It is not a compliance product and does not implement that rule.

Prices and ticks on this page are in pool terms: EURC per USDC. The Chainlink feed quotes the inverse, USD per EUR, and the contract converts it.

**What the contract does**

| Topic | Rule in `contracts/src/SeansHook.sol` |
|---|---|
| Calendar | A fixed weekly closure in UTC: Friday 22:00 to Sunday 22:00. It is computed from the block time. |
| Reference | The last Chainlink EUR/USD round published before the close. It is frozen once per closure, by a call anyone can make (`freeze`) or by the first swap of the closure. It is never revised in that closure and cannot be reused in a later one. |
| Proof of the round | The round must have a positive answer and a time strictly before the close. It must also be the feed's latest round, or be followed, in the same phase of the feed, by a round published at or after the close. A phase is one generation of the feed's round ids. |
| Band | 75 ticks either side of the reference, about 0.75 percent. It is computed in sqrt-price space (Uniswap stores the square root of the price), and both edges are rounded toward the inside. |
| Swap rule | While the band applies, a swap must end inside the band, edges included. If the pool starts outside the band, a swap may also end outside it, but only strictly closer and on the same side: it cannot jump through the band. Any other swap reverts as a whole with `OutsideBand`. |
| Reopening | The band stays after the scheduled open until the feed publishes a positive round at or after that time. A feed that reverts, returns too little data or uses up its gas counts as "no new round". |
| No reference | If no round can be proven, swaps revert. Adding and removing liquidity still work. |
| Fee | The LP fee is 0.05% while the session is open and 0.30% while the band applies. The hook sets it per swap through Uniswap v4's dynamic fee override. All of it goes to in-range LPs, the LPs whose price range contains the current price. The hook takes nothing. |
| Liquidity | The hook's address carries three permission bits only: beforeInitialize, beforeSwap, afterSwap (low 14 bits `0x20C0`). The PoolManager therefore never calls the hook when liquidity is added or removed. |
| Control | No owner, no setters, no upgrade, no pause. The hook holds no tokens. One account, fixed at deployment, may initialize the pool and has no other power. |

**The path through the product**

1. An LP adds USDC and EURC to the pool through the organizers' PositionManager. The hook is not called.
2. On Friday 22:00 UTC the session closes by the calendar. Anyone calls `freeze(roundId)` with the last Chainlink round published before the close. If nobody does, the first swap of the closure does it. The contract proves the round and stores the band.
3. A trader swaps through the organizers' swap router. Before the swap, the hook sets the LP fee to 0.30% and records the pool price. After the swap, it compares the end price with the band.
4. The swap settles if it ends inside the band, or if the pool started outside and the swap brought it strictly closer on the same side. Otherwise the whole swap reverts and no tokens move. A trader can preview this without a wallet through the organizers' quoter.
5. An LP can remove liquidity at any moment, also when no reference can be proven and swaps are stopped.
6. On Sunday 22:00 UTC the scheduled open passes. The band stays until the feed publishes a positive round at or after that time. From then on the LP fee is 0.05% and no band applies.

**Who it is for, and what it costs them**

| Party | What Seans gives | What it costs |
|---|---|---|
| Trader | While the band applies, no swap can move the pool's price out of the band, or further from it. | A large order waits or is split. |
| Issuer of the token, or a protocol that reads the pool price | A swap starting inside must finish inside. From outside, a swap can still publish an outside price if it moves closer on the same side. Section 3.2 includes a Fuji receipt for that case. | A price move farther away from the frozen band waits for the reopening. |
| LP | The 0.30% fee goes to in-range liquidity during protection. The hook enforces the swap rule and cannot veto withdrawal. | A refused trade earns no fee. LPs still bear inventory risk and the price gap at the reopening. |

**What makes it different:**

1. The limit is inside the pool and is checked on every swap, against a reference that the contract proves on chain. No keeper (an off-chain bot with a special role), operator or admin sets or updates it.
2. The hook cannot stop an LP from leaving. It has no callback on adding or removing liquidity, and that is fixed in its address. If the oracle fails, swaps stop and exits stay open.
3. Compared with earlier work: [`trading-days`](https://github.com/horsefacts/trading-days) (a 2023 demo) reverts every swap while the New York market is closed. Uniswap's [StablePair hook](https://blog.uniswap.org/stablepair-hook-a-fee-that-moves-with-the-market) (September 2026) raises the fee with the distance from a reference price and sets no hard limit. [Arrakis Pro](https://docs.arrakis.finance/arrakis-pro) offers a "Price Convergence" hook that aligns a pool's price with an external reference for RWAs, inside a market-making vault that the issuer owns and Arrakis operates. Seans has no operator: it keeps the pool trading during the closure, applies a hard limit around a reference that the contract proves on chain, and lets a swap that corrects the price pass. We do not claim to be the first or the only one.

**Business model:** The hook takes no cut of swaps: its address carries no return-delta permission and it never holds tokens, so the whole dynamic fee goes to in-range LPs. The code is MIT-licensed and has no owner, so nobody has to pay to use it. What we plan to sell is the work around the hook that has to be kept up for each asset.

| Package | For whom | What it contains | Price |
|---|---|---|---|
| Community | Anyone who runs the hook alone | The open-source hook, the standard weekly FX calendar, the tests and this documentation | Free |
| Managed pool | An issuer with one or a few pools | A band calibrated for the asset from past reopening gaps (section 13 shows the first such measurement); a calendar with holidays and daylight-saving shifts; a keeper that freezes the reference at every close; monitoring and alerts; a weekly report of refused volume, band use and fees | Hypothesis: 500 USD per pool per month, after a free pilot |
| Venue | A venue or an issuer with many pools | The same for many pools; a second reference feed; the calendars of several exchanges; a written description of the control with its test evidence; parameter changes behind a timelock; the rule as a module inside the venue's own hook | Hypothesis: an annual contract, from 4,000 USD a month for up to 20 pools, plus a one-time set-up of 5,000 USD; more pools are priced in tiers |

**Who pays, and why they would.** The buyer we will test is the party that answers for the pool: the issuer of a tokenized asset, or a venue that lists such pools. The budget we expect is the issuer's brand and compliance budget, not the pool's fee income; that is a hypothesis. Two public documents show that this kind of work is paid for today, in lending markets. Gauntlet's proposed 2026 renewal with Compound prices risk management at 450,000 USD a year for up to 50 markets, which is at least 750 USD per market per month ([proposal, 15 Oct 2026](https://www.comp.xyz/t/compound-x-gauntlet-year-6-renewal/8181)). LlamaRisk's agreement with Aave, 3.5 million USD for one year, lists "off-hour protection modules for tokenized equities" in its scope ([proposal, 14 Apr 2026](https://governance.aave.com/t/arfc-renew-llamarisk-as-risk-service-provider-epoch-4/24446)). Issuers are also asked to pay for the quality of their own pools: Arrakis, which manages pool liquidity for token issuers, proposed 1 percent of the managed assets a year plus half of the trading fees earned to Compound in 2023 and to Lisk in 2024 ([Compound forum](https://www.comp.xyz/t/comp-market-making-proposal-arrakis-palm/4115), [Lisk forum](https://forum.lisk.com/t/onchain-market-making-for-lsk-on-ethereum-via-arrakis-palm/84)). We found no vendor that sells a closed-hours price band for AMM pools as a product.

**First pilot, as an experiment.** A venue that operates an FX stablecoin pool on Avalanche brings one weekend of its own swaps and its current trading policy. We replay those swaps at several band widths with the tool of section 15, and its market operator marks the legitimate trades that each width would have refused. The commercial test is whether the operator then wants a paid configuration and monitoring service for that pool.

**Later revenue lines, not built.** A managed LP vault that provides liquidity only in protected pools: public vault managers charge 10 to 15 percent of the swap fees earned ([ICHI](https://docs.ichi.org/home/protocol-fees), [Steer](https://docs.steer.finance/flagship-apps/smart-pools)). A separate fee-sharing version of the hook for pools too small for a service contract: published hook fees start at 5 percent of the swap fee ([Doppler](https://docs.doppler.lol/explainer)) and one protocol caps them at 20 percent ([Angstrom](https://docs.angstrom.xyz/contracts/l2/angstroml2)). The deployed hook cannot take a fee and will not be changed.

**Price hypothesis, to be tested with design partners.** The first three design partners would get a 90-day pilot free of charge, in return for weekly data and a public reference. The pilot would start with the replay described above, on the partner's own swaps and with no funds at risk. A live pool would follow only after the hook has had an external review; none has been done yet (section 13). After the pilot the managed service would cost 500 USD per pool per month; venues with many pools would get an annual contract. At 500 USD a pool costs less than the 750 USD per market per month that the Gauntlet proposal above implies, as befits a vendor with no track record. An FX pool of the size that section 15 studies (214 swaps and about 9,496 USDC of volume in nine weekend closures, which is about 28 USDC of fees at 0.30 percent) cannot carry this price from its weekend fees: such pools are the proof, and the price is aimed at issuers and venues of tokenized securities. These numbers are a hypothesis until a partner has paid.

There is no customer, partner or pilot yet.

## 7. Demo

Screenshots of the live page, taken on 5 December 2026 at 15:28 Istanbul time, fourteen and a half hours into the closure:

![The session board: protected, the frozen Chainlink round 965, the pool price inside the band](docs/assets/seans-state-card.jpg)

![The refusal preview: a 2 USDC sale is refused with OutsideBand; the largest passing size is about 1.15 USDC](docs/assets/seans-refusal-preview.jpg)

**How to try it:** under two minutes, no wallet needed. The page is in Turkish; the labels below are quoted as they appear, with a translation.

1. Open the live demo: https://enesteve0.github.io/seans-demo/
2. Open "01 Durum" ("status") in the top menu and read the state card. See: the session is closed, which Chainlink round is frozen, the pool price and its distance from the band.
3. Go to "Kırmayı dene" ("try to break it"). Choose a direction, enter a large amount and press "Önizle" ("preview"). See: a preview of a trade that the hook refuses, with the reason, and the largest size that passes. The preview sends no transaction.
4. Open "Makbuzlar" ("receipts") and follow two explorer links: a corrective swap and the liquidity withdrawal. See: both succeeded on Fuji while the session was closed.
5. In "Gerçek takas ve likidite çekme" ("real swap and liquidity withdrawal") press "%10 çekimi önizle" ("preview a 10% withdrawal"). See: a simulated withdrawal of a tenth of the demo position succeeds while the band applies. Nothing is sent.
6. Look at "Kanca izinleri" ("hook permissions"). See: which callbacks the hook's address allows, and that none of them is on liquidity.
7. Optional: with a Fuji wallet that holds test USDC or EURC, make a swap in "Gerçek takas" ("real swap"). Test AVAX for gas: https://build.avax.network/console/primary-network/faucet

Further down, "Operatör provası" ("operator rehearsal") shows the dataset of section 15, and "Dürüst sınırlar" ("honest limits") lists the limits of section 13 with every contract address.

State of the page:

| Part of the page | State |
|---|---|
| Session state read from the hook (`status()`), countdown, latest Chainlink round | Working |
| Receipts list, permission card (decoded from the deployed hook's address, with the verified-source badge), rehearsal section, limits | Working |
| Frozen round, pool price and distance from the band (step 2) | Working: read from `frozen()`, the feed's `getRoundData` and the organizers' StateView |
| Refusal preview (step 3) | Working: checked on the live page on 5 December at 05:16 Istanbul time, and the 2 USDC case again at 15:28 after the page's restyle. A 2 USDC sale and a 10,000 USDC sale are refused with `OutsideBand`, the start and end prices and the band edges are shown, and the largest passing size found was about 1.15 USDC. A 0.01 USDC sale passes. |
| Wallet swap (step 7) | Built: connect, balances, approval, swap, and the LP fee read from the receipt's `Swap` event. The flow was exercised in a browser with a test wallet on a local Fuji fork at block 62,109,902 (0.460971 EURC out for 0.5 USDC, fee 0.30%); that harness is not in the repository. A swap signed through the page on public Fuji has not been made: the public swaps in section 3.2 were sent from the deployer's key through the same router, the three inside the closure by the deployment script's demo stage and the open-session swap by a direct `cast send`. |
| Liquidity withdrawal preview (step 5) | Working: checked on the live page on 5 December at 08:32 Istanbul time. "%10 çekimi önizle" pins the position's owner, the pool, the position's liquidity and the hook's status to one Fuji block, then simulates the removal of a tenth of the remaining liquidity to the owner. It uses only `eth_call`; no wallet signs anything. The page also links the confirmed withdrawal of section 3.2. A withdrawal button for a connected wallet is not built. |

## 8. Architecture

```mermaid
flowchart LR
    Visitor(["Visitor or judge"])
    LP(["Liquidity provider"])
    Anyone(["Anyone"])
    Page["Demo page: static Next.js site on GitHub Pages"]
    Wallet["Injected wallet: Core or MetaMask, optional"]
    Data["rehearsal.json: built by scripts/rehearsal/build.mjs from public Avalanche mainnet data"]

    subgraph FUJI["Avalanche Fuji, chain id 43113"]
        Router["Organizers' V4SwapRouter"]
        Posm["Organizers' PositionManager"]
        Quoter["Organizers' V4Quoter and StateView"]
        Manager[("Organizers' Uniswap v4 PoolManager: holds the USDC/EURC pool")]
        Hook[("SeansHook")]
        Feed["Chainlink EUR/USD data feed"]
    end

    Visitor --> Page
    Data --> Page
    Page -->|"read-only calls over the public Fuji RPC"| Quoter
    Page -->|"withdrawal preview: eth_call at a pinned block"| Posm
    Page -->|"status, frozen, findRound"| Hook
    Page -->|"latest round"| Feed
    Page -->|"optional swap"| Wallet
    Wallet -->|"exactInputSingle"| Router
    LP -->|"modifyLiquidities"| Posm
    Anyone -->|"freeze"| Hook
    Router -->|"swap"| Manager
    Quoter -->|"simulated swap, pool state"| Manager
    Posm -->|"add or remove liquidity: the hook is not called"| Manager
    Manager -->|"beforeInitialize, beforeSwap, afterSwap"| Hook
    Hook -->|"latestRoundData, getRoundData"| Feed
    Hook -->|"pool price, read only"| Manager
```

There is no backend, no indexer and no database.

**Components**

| Component | Responsibility | Tech |
|---|---|---|
| `SeansHook` (`contracts/src/SeansHook.sol`) | The calendar, the reference freeze and its proof, the band rule, the LP fee per swap | Solidity 0.8.26, Uniswap v4 hook |
| Organizers' PoolManager (external) | Holds the pool, runs swaps and liquidity changes, calls the hook | Uniswap v4 |
| Organizers' V4SwapRouter, PositionManager, V4Quoter, StateView (external) | Swap entry, liquidity positions and withdrawal simulation, swap preview, pool state reads | Uniswap v4 periphery |
| Chainlink EUR/USD feed (external) | The reference rounds, and the signal that the market has reopened | Chainlink data feed |
| Demo page (`app/`) | One page with seven sections: the session board, the refusal preview through the quoter, the wallet actions, the receipts, the hook permissions, the operator rehearsal and the limits. Section 7 says which of them are connected. | Next.js, wagmi, viem, Tailwind CSS. A static site on GitHub Pages that reads the chain over the public Fuji RPC. |
| Deployment script (`contracts/script/Seans.s.sol`) | Four stages: approvals, hook deployment through CREATE2, pool opening, demo transactions | Foundry script |
| Deployment record (`deployments/fuji.json`, `scripts/sync-deployments.mjs`) | The single record of addresses and demo receipts, copied into the page's config | JSON, Node.js |
| Rehearsal dataset (`scripts/rehearsal/build.mjs`) | Labels the weekend swaps of one mainnet pool with the same rule (section 15) | Node.js 22, no dependencies |

**Key flows:** a swap while the band applies, end to end.

```mermaid
sequenceDiagram
    participant T as Trader
    participant R as V4SwapRouter
    participant M as PoolManager
    participant H as SeansHook
    participant F as Chainlink feed
    T->>R: exactInputSingle
    R->>M: swap
    M->>H: beforeSwap
    H->>F: read rounds when needed
    Note over H: Session closed by the calendar. Freeze the reference if this closure has none. Record the start price.
    H-->>M: LP fee 0.30 percent with the override flag
    M->>M: run the swap
    M->>H: afterSwap
    alt end price inside the band, or outside but strictly closer on the same side
        H-->>M: ok
        M-->>T: the swap settles
    else any other end price
        H-->>M: revert OutsideBand
        M-->>T: the whole swap reverts and no tokens move
    end
```

1. The trader calls `exactInputSingle` on the organizers' V4SwapRouter with the pool key (the two tokens, the dynamic-fee flag, tick spacing 1, the hook address).
2. The router calls the PoolManager, and the PoolManager calls `SeansHook.beforeSwap`.
3. The hook works out the session from the block time. If this closure has no reference yet, it walks back from the feed's latest round to the last round before the close (`findRound`), proves it and stores the band (`_freeze`). If it cannot, the swap reverts with `ReferenceUnavailable` or `RoundNotEligible`.
4. The hook records the pool's current price in transient storage and returns the LP fee for this swap: 0.30%, with the override flag.
5. The PoolManager runs the swap and calls `SeansHook.afterSwap`.
6. The hook reads the end price. If the swap ends outside the band and not strictly closer on the same side, it reverts with `OutsideBand(startPrice, endPrice, lo, hi)`, and the PoolManager unwinds the whole swap.
7. Otherwise the router settles the tokens between the trader and the PoolManager. The hook never holds or moves a token.

When an LP adds or removes liquidity, the call goes from the PositionManager to the PoolManager and back. The hook is not called, because its address has no permission bit for liquidity.

**Design decisions:**

1. **The session comes from the calendar, not from the feed's liveness.** The feed keeps publishing at weekends, so a recent round does not mean an open market. On the weekend of 27 to 29 November 2026 the Fuji feed published two rounds inside the closure, and its first round after the scheduled open came 3 hours 21 minutes later (`contracts/test/SeansFeedReplay.t.sol`). So the close is a fixed time, and the reopening needs both the scheduled time and a new positive round.
2. **The reference is proven, not trusted.** Anyone may call `freeze`, and only one round can pass the proof. There is no keeper role and no admin who picks a price.
3. **The exit is guaranteed by the address, not by a promise.** The hook has no permission bit for liquidity callbacks, and Uniswap v4 reads permissions from the address, which cannot change.
4. **The rule looks at where a swap ends, relative to where it started.** That lets a pool that is outside the band be repaired by trades that bring it closer, and refuses every trade that moves it away or through the band.
5. **No admin.** The band width, the fees, the calendar and the feed are constants or immutables (values fixed at deployment). The cost: changing any of them means a new hook and a new pool.

### 8.1 Security and risks

| Risk | Applies? | How it is handled | Test |
|---|---|---|---|
| Reentrancy | Low | The hook makes no state-changing external call. It only reads the feed and the PoolManager's storage, through static calls (calls that cannot change state). It holds no tokens and transfers none. Its three callbacks accept calls only from the PoolManager. The start price of a swap is kept in transient storage and cleared in `afterSwap`. | `test_RevertWhen_CallerIsNotPoolManager`, `testFork_hookHoldsNoTokensAfterSwaps`. There is no dedicated reentrancy test: the hook has no outbound call to re-enter through. |
| Oracle manipulation / stale prices | Yes. This is the main risk. | The pool's own price is never used as the reference. The session comes from the calendar, so a weekend round cannot open it and a dead feed cannot either. The reference must pass the proof in section 6: published strictly before the close, positive, and the last such round. It is frozen once per closure, never revised, and not reusable in a later closure. `freeze` also rejects a feed whose decimals changed and an answer whose band would be empty or outside Uniswap's price range. If no round can be proven, swaps revert and liquidity exits stay open. After the scheduled open the band stays until a positive round at or after it; a feed that reverts, returns too little data or burns its gas keeps the band. | `test_RevertWhen_freezeRoundInsideClosure`, `test_RevertWhen_freezeRoundAtExactCloseSecond`, `test_RevertWhen_freezeRoundHasPreCloseSuccessor`, `test_RevertWhen_freezeAnswerNotPositive`, `test_RevertWhen_freezeAnswerLeavesNoUsableBand`, `test_RevertWhen_feedDecimalsChangedBeforeTheFreeze`, `test_RevertWhen_nextRoundIsEmpty`, `test_RevertWhen_roundIsFromAnotherPhase`, `test_freezeTwice_keepsTheFirstReference`, `test_referenceFromPreviousWeekNotReused`, `test_RevertWhen_noReference_swapsFailClosed`, `test_protectionHeldAfterOpenUntilFreshRound`, `test_roundPublishedBeforeTheOpenDoesNotRelease`, `test_deadFeedStaysProtectedAndKeepsTheBand`, `test_feedReturningNothingStaysProtectedAndKeepsTheBand`, `test_feedBurningItsGasStaysProtectedAndKeepsTheBand`, `testFork_freeze_lastWeeksClosure_acceptsOnly953`, `testFork_liquidityRemovalWorksWhenReferenceUnavailable`, and the four tests in `SeansFeedReplay.t.sol` |
| Liquidation / insolvency / bad debt | N/A | The product has no debt, no leverage and no collateral. The hook holds no tokens. | N/A |
| Access control (admin, upgrade, pause) | Yes | There is no owner, no setter, no upgrade path and no pause. One account fixed at construction (`INITIALIZER`, the deployer in the deployment script) may initialize the pool, so that nobody else can open it first at a price of their choosing. It has no other power. Only the one pool fixed at construction can use the hook. `freeze` is open to anyone, but it can only store the one round that passes the proof, once per closure. The hook's address has no permission bit for liquidity callbacks. | `test_permissionsMatchAddressBits`, `test_RevertWhen_CallerIsNotPoolManager`, `test_RevertWhen_initializeWithWrongKey`, `test_RevertWhen_initializeByAnyoneButTheInitializer`, `test_RevertWhen_callbackWithoutPermissionIsCalled`, `test_freeze_canBeCalledByAnyone`, `testFork_RevertWhen_someoneElseInitializesThePool`, `testFork_liquidityRemovalWorksWhileProtected`, `testFork_liquidityCanBeAddedWhileProtected` |
| Decimals and rounding | Yes | The constructor requires a feed with 8 decimals and two tokens with equal decimals. The band is computed in sqrt-price space and both edges are rounded toward the inside, so rounding can only narrow the band. A swap that ends exactly on an edge passes; one unit beyond it reverts. | `test_RevertWhen_feedDecimalsUnexpected`, `test_RevertWhen_tokenDecimalsDiffer`, `test_bandEdgesAre75TicksFromReference`, `testFuzz_referenceConversion`, `testFork_swapFilledExactlyToTheBandEdgePasses_oneUnitBeyondReverts` |
| Front-running / MEV | Yes, partly | Every swap is checked on its own start and end price. Pushing the pool out of the band and pulling it back in one transaction fails at the first leg. A swap cannot jump through the band to the other side. Outside the band only a strictly improving swap passes. Only the named initializer can open the pool, so its opening price cannot be front-run. `freeze` cannot be front-run to a different result, because one round passes the proof. Not handled: ordinary sandwiching inside the band (a trade placed just before and just after someone else's swap), where the trader's own minimum-output setting on the router still applies; and a competing swap that first uses up the room left inside the band, after which the later swap reverts and costs gas only. | `test_pushOutThenPullBack_firstLegReverts`, `test_RevertWhen_swapOvershootsThroughBand`, `test_RevertWhen_outsideAndNotStrictlyCloser`, `test_correctiveSwapOutsideBandPasses`, `testFuzz_protectedSwapNeverWorsensOutsideDeviation`, `testFork_correctiveSwapOutsideBandPasses`, `testFork_RevertWhen_someoneElseInitializesThePool` |
| First-depositor / share inflation (vaults) | N/A | There is no vault and there are no shares. LP positions are standard Uniswap v4 positions held through the organizers' PositionManager. | N/A |

**Paths that move funds.** The hook moves no funds. Funds move inside the organizers' contracts when someone swaps or changes liquidity on the hooked pool. The fork tests run each of those paths on the live Fuji contracts, with the failure path where one exists.

| Path | Passing case | Refused case |
|---|---|---|
| Swap while the band applies | `testFork_inBandSwapPasses_feeIs3000`, `testFork_correctiveSwapOutsideBandPasses` | `testFork_RevertWhen_swapEndsOutsideBand`, `testFork_swapFilledExactlyToTheBandEdgePasses_oneUnitBeyondReverts` |
| Swap while the session is open | `testFork_openSessionSwap_feeIs500_noBand` | None: no band applies |
| Swap when no reference can be proven | None: swaps stop | `testFork_liquidityRemovalWorksWhenReferenceUnavailable` |
| Removing liquidity | `testFork_liquidityRemovalWorksWhileProtected`, `testFork_liquidityRemovalWorksWhenReferenceUnavailable` | None: the hook is not called |
| Adding liquidity | `testFork_liquidityCanBeAddedWhileProtected` | None: the hook is not called |
| Initializing the pool | The set-up of `SeansFork.t.sol` | `testFork_RevertWhen_someoneElseInitializesThePool` |
| Previewing a swap through the quoter | `testFork_quoterPreviewsARefusal` | The same test: the refusal is returned to the caller |

**Static analysis:** Slither 0.11.6 on `contracts/src`, with `lib/` filtered out (`slither . --filter-paths "lib/"` in `contracts/`). Besides nine informational style notes (`assembly`, `naming-convention`) it reports 16 results in five detector classes. Slither's default labels rate `weak-prng` as high impact and `incorrect-equality` and `unused-return` as medium impact. After triage none of the 16 is an exploitable finding:

| Detector | Results | Slither's impact label | Why it is accepted |
|---|---|---|---|
| `weak-prng` | 1 | High | False positive. The weekly calendar uses a modulo on the timestamp. It is not a source of randomness. |
| `incorrect-equality` | 1 | Medium | The identity of the closure is compared for equality on purpose. |
| `unused-return` | 7 | Medium | Only some fields of the feed's and the pool's return tuples are needed. |
| `calls-loop` | 2 | Low | The walk back over feed rounds is bounded to eight steps. |
| `timestamp` | 5 | Low | The calendar is the design: the contract is meant to compare times. |

**Independent review:** A second AI agent (OpenAI Codex) reviewed the hook before deployment. It returned no critical or high finding. Its findings were acted on in commits `2ef42ba` and `ea2dd54`: only a named account can initialize the pool, the reopening check reads the feed defensively, and `freeze` has extra sanity checks. The review report is not part of the repository. No external audit has been done.

## 9. Tech stack

| Layer | Technology | Why this choice |
|---|---|---|
| Contracts | Solidity 0.8.26 (EVM version cancun), Foundry 1.10.1, Uniswap `v4-core` and `v4-periphery` | The organizers' DEX on Fuji is Uniswap v4, and a hook is its extension point. Cancun gives transient storage for the start price of a swap. Foundry runs fork tests against the live contracts. |
| Frontend | Next.js 16.5.0, React 19.3.1, wagmi 2, viem 2, TanStack Query 5, Tailwind CSS 4.3.3, Radix UI accordion, class-variance-authority, lucide-react, motion, Paper Shaders | A static page that reads the chain in the browser. No server to keep running through judging. |
| Backend / indexing | None | The page reads over Avalanche's public Fuji RPC. That endpoint rate-limits by IP, so when it does not answer the page tries two more public endpoints in a fixed order (PublicNode, then dRPC). The dataset is built by a Node.js 22 script with no dependencies. |
| Oracles / data | Chainlink EUR/USD data feed on Fuji. For the dataset: the public Avalanche C-Chain RPC and Routescan's keyless logs API. | Chainlink keeps past rounds readable on chain, which the proof of the last round before the close needs. |
| AI / ML | N/A | There is no AI component in the product at runtime. |
| Blockchain | Avalanche Fuji (C-Chain testnet, chain id 43113), Solidity, Foundry | The organizers' Uniswap v4 deployment, Circle's USDC and EURC and the Chainlink feed are all on Fuji. |

## 10. AI and agents

N/A: there is no AI component in the product at runtime.

## 11. Getting started

**Prerequisites:** git, Node.js 22, pnpm 10, Foundry 1.10.1. No wallet is needed to build, test or run the page. To deploy or to swap you need a wallet with Fuji test AVAX. Faucet: https://build.avax.network/console/primary-network/faucet

```bash
git clone --recurse-submodules https://github.com/enesteve0/defi-hackathon-template
cd defi-hackathon-template

# Contracts: build and test. The fork tests read the public Fuji and C-Chain RPCs.
cd contracts && forge build && forge test && cd ..

# Optional: regenerate the rehearsal dataset from public mainnet data.
node scripts/rehearsal/build.mjs

# Frontend: unit tests, then the page on http://localhost:3000
cd app && pnpm install && pnpm test && pnpm dev
```

Deployment runs in four stages. The commands are in the header of `contracts/script/Seans.s.sol`:

```bash
cd contracts
# PRIVATE_KEY must be set in the environment: a Fuji-only test key. Never commit it.
forge script script/Seans.s.sol --rpc-url fuji --broadcast --slow --sig "approvals()"
forge script script/Seans.s.sol --rpc-url fuji --broadcast --slow --sig "deployHook()"
SEANS_HOOK=0x... forge script script/Seans.s.sol --rpc-url fuji --broadcast --slow --sig "openPool(int24)" 110
SEANS_HOOK=0x... SEANS_TOKEN_ID=n forge script script/Seans.s.sol --rpc-url fuji --broadcast --slow --sig "demo()"
```

**Environment variables:** variable names and what they are for. Values stay in your own `.env`, which is never committed. Building, testing and running the page need none of them.

| Variable | Required | What it is for |
|---|---|---|
| `FUJI_RPC_URL` | No | Fuji RPC endpoint. A public default exists: the code does not read this variable, and the public endpoint is set in `contracts/foundry.toml` (alias `fuji`) and in `deployments/fuji.json`. |
| `PRIVATE_KEY` | Only to deploy | Fuji-only deployer key, read from the environment by the deployment script. Use a test key that holds nothing of value. Never commit it. |
| `SEANS_HOOK` | Only for deployment stages 3 and 4 | Address of the deployed hook. Stage 2 prints it. |
| `SEANS_TOKEN_ID` | Only for deployment stage 4 | Id of the liquidity position. Stage 3 prints it. |
| `NEXT_PUBLIC_BASE_PATH` | Only to build the page for a sub-path host | Base path of the static export, for example `/seans-demo` on GitHub Pages. `scripts/publish-demo.sh` sets it. |

**Tests:** `cd contracts && forge test` runs 77 tests in six files. The fork tests read public RPC endpoints; if one of them rate-limits a cold run (HTTP 429 in a `setUp`), run that file again with `forge test --match-path test/<File>.t.sol`. The hook moves no funds; every path that moves funds through the hooked pool has a fork test (section 8.1). Fuzz tests (tests with randomized inputs) run 256 cases each.

| File | Tests | What they cover |
|---|---|---|
| `contracts/test/SeansHook.t.sol` | 50 | Unit and fuzz tests of the calendar, the proof of the reference, the reopening rule and the band rule. A stand-in reports the pool price, so each test sets the price a swap starts from and ends at. |
| `contracts/test/SeansFork.t.sol` | 13 | The live Fuji contracts at pinned block 62,099,874: swaps through the organizers' router, a preview through their quoter, liquidity through their PositionManager, and the real Chainlink feed. |
| `contracts/test/SeansFeedReplay.t.sol` | 4 | The real Fuji feed over the weekend of 27 to 29 November 2026, at five pinned blocks. The PoolManager is a stand-in, because those blocks are older than the organizers' deployment. |
| `contracts/test/SeansScript.t.sol` | 1 | A rehearsal of three of the deployment script's four stages on a Fuji fork: approvals, pool opening and demo transactions, ending with the pool inside the band. The hook itself is deployed by the test, because the script's CREATE2 route only applies when broadcasting. |
| `contracts/test/SeansLive.t.sol` | 4 | The deployed hook itself, at pinned block 62,109,902, 20 blocks after the last demo transaction. No hook is deployed and the clock is not moved. The stored reference is round 965 and the stored band matches; a 2 USDC sale through the organizers' router reverts with `OutsideBand`; a 0.5 USDC sale passes with fee 3000 and stays inside the band; the position's owner removes a tenth of the liquidity while the band applies. |
| `contracts/test/SeansMainnet.t.sol` | 5 | Avalanche C-Chain mainnet at pinned block 102,239,798 (Saturday 5 December 2026, 01:00 UTC, inside the closure). The hook is deployed in the fork against Uniswap's v4 PoolManager, Circle's mainnet USDC and EURC and the Chainlink mainnet EUR/USD feed. The reference freezes at round 4592 and the round before it is refused; a swap inside the band passes with fee 3000; a swap that would leave the band reverts on either side; liquidity can be removed while the band applies. |

Coverage of `SeansHook.sol`, measured with `forge coverage --ir-minimum`: all 23 functions, 112 of 121 lines and 26 of 30 branches. The nine lines reported as not executed are inline assembly, which the tool does not trace: seven belong to the feed read (`_latestRound`), which runs on every swap from the scheduled reopening time on, and two to the transient-storage write and read, which run on every swap.

Run the 26 frontend tests with `cd app && pnpm test`. They cover the calendar, prices, permissions, formatting, decoding refusals, estimating an end price, finding a passing swap amount and encoding the LP withdrawal preview against the recorded Fuji call. Run the three rehearsal price-band tests with `node --test scripts/rehearsal/price-band.test.mjs`.

## 12. Project structure

```text
.
├── contracts/
│   ├── src/SeansHook.sol            the hook, the only contract of the product
│   ├── src/interfaces/              ISeansHook (errors, events, views), IAggregatorV3
│   ├── test/SeansHook.t.sol         unit and fuzz tests
│   ├── test/SeansFork.t.sol         fork tests against the live Fuji contracts
│   ├── test/SeansFeedReplay.t.sol   replay of one real feed weekend
│   ├── test/SeansScript.t.sol       rehearsal of the deployment script
│   ├── test/SeansLive.t.sol         fork tests against the deployed hook
│   ├── test/SeansMainnet.t.sol      fork tests on Avalanche mainnet
│   ├── test/utils/Mocks.sol         stand-ins for the unit tests and the feed replay
│   ├── script/Seans.s.sol           staged Fuji deployment and demo transactions
│   ├── lib/v4-periphery/            Uniswap v4, a git submodule
│   └── foundry.toml
├── app/                             Next.js frontend
│   ├── DESIGN.md                    design rules of the page; `pnpm check:design` enforces them
│   ├── src/app/                     layout, page, providers, global CSS
│   ├── src/components/              one file per page section
│   ├── src/hooks/                   the clock, the Chainlink read, the combined board state
│   ├── src/lib/                     calendar, price and permission-bit math, with its tests
│   ├── src/config/                  chain config, addresses and ABIs
│   └── public/data/rehearsal.json   the weekend rehearsal dataset
├── deployments/fuji.json            single record of addresses and demo receipts
├── scripts/
│   ├── rehearsal/build.mjs          regenerates the dataset from public mainnet data
│   ├── sync-deployments.mjs         copies deployments/fuji.json into the app
│   ├── publish-demo.sh              builds the static site and publishes it to GitHub Pages
│   └── check-submission.mjs         the organizers' submission check
├── hackathon.json                   facts for the jury and the judge tool
├── hackathon.schema.json
├── AGENTS.md                        rules for AI coding agents in this repository
└── docs/                            the template's example and the assets folder
```

## 13. What works, what does not

| Feature | Status | Notes |
|---|---|---|
| Weekly calendar and session state | ✅ Working | Unit tests, fuzz tests and a replay of a real feed weekend. Live on Fuji since 4 December 21:20 UTC; it switched to protected at the 22:00 UTC close. The hours are fixed; holidays and daylight-saving shifts are a separate row below. |
| Reference freeze with a proof on chain | ✅ Working | Round 965 frozen 37 seconds after the close (section 3.2). |
| Band rule on swaps, with the 0.30% closed-hours fee | ✅ Working | Two corrective swaps and one in-band swap inside the closure, each with fee 3000 in its `Swap` event (section 3.2). The refusal is shown live by the quoter preview. |
| Adding and removing liquidity without a hook callback | ✅ Working | Liquidity added through the organizers' PositionManager, and a tenth of it removed while the band applied (section 3.2). Also tested on a fork when no reference can be proven. |
| Open-session path: fee 0.05%, no band | ✅ Working | One swap before the close, with fee 500 in its `Swap` event (section 3.2), and tests (`test_openSessionSwap_feeIs500_noBand`, `testFork_openSessionSwap_feeIs500_noBand`). The reopening falls after judging and is shown by the feed replay tests. |
| Deployment script, four stages | ✅ Working | Three stages are rehearsed on a Fuji fork (`testFork_scriptStages_openPoolAboveBand_thenDemo`): approvals, pool opening and demo transactions. The hook deployment stage runs only when broadcasting. All four stages ran on Fuji; their broadcast records are in `contracts/broadcast/Seans.s.sol/43113/`. The open-session swap and the `freeze` of section 3.2 were sent separately with `cast send` and have no broadcast record. |
| Verified source on the explorer | ✅ Working | Verified through Routescan; the explorer returns the source of `SeansHook`. |
| Demo page | ✅ Working | GitHub Pages reads the hook, pool and feed, runs the swap preview through the organizers' quoter, simulates an LP withdrawal with `eth_call` and links the LP withdrawal receipt (section 7). If Avalanche's public Fuji endpoint rate-limits the visitor, the page falls back to two other public endpoints. |
| Weekend rehearsal dataset | ✅ Working | `scripts/rehearsal/build.mjs` regenerates it from public mainnet data (section 15). |
| Demo video | ✅ Working | Recorded on 5 December 2026: https://youtu.be/0XpCQrp5jNw |
| Calendar with holidays and daylight-saving shifts | ❌ Not started | Next step. |
| Equity market with a second feed | ❌ Not started | Next step. |

Nothing is mocked: `hackathon.json` → `mocked` is an empty array. The unit tests use stand-ins for the feed and for the pool price (`contracts/test/utils/Mocks.sol`) to control time and price, and the feed replay pairs the real feed with a stand-in PoolManager (section 11). The other fork tests and the product use the live contracts.

**Known limitations:**

- The 75-tick band is a demo setting, not a calibrated recommendation. First evidence for its size: `node scripts/rehearsal/weekend-gaps.mjs` measures the Chainlink EUR/USD feed on Avalanche mainnet over all 245 completed weekends from March 2022 to November 2026, with the hook's Friday and Sunday 22:00 UTC cut-offs. The distance between the last price before the close and the first price at or after the reopening had a median of 14.8 ticks and a 90th percentile of 29.6 ticks. It exceeded 75 ticks once: 115.3 ticks, from 31 January to 2 February 2025. This compares two feed prices per weekend. It does not measure pool prices, moves inside the weekend or LP results; a production band also needs those.
- The calendar is a fixed weekly window. Daylight-saving shifts and holidays are not handled.
- The feed's nominal settings are a 24-hour heartbeat (its longest planned gap between two rounds) and a new round when the price moves by about 0.25 percent. The frozen reference can therefore sit about 0.25 percent from the true close and be about a day old. These are the feed's settings, not limits of the contract: the hook accepts the last round published before the close, whatever its age.
- The reference treats one USDC as one US dollar and one EURC as one euro: the feed prices the currencies, not the tokens.
- A missing round or a change of the feed's phase during a closure, before the reference is frozen, leaves no proof of the last round before the close. Swaps then stop until the session reopens with a new round. Liquidity removal stays open.
- The automatic search for the reference walks back at most eight rounds. If the feed has published more rounds than that since the close, a swap cannot freeze the reference by itself, and someone has to call `freeze` with the round id.
- Protection is released by the first round published at or after the scheduled open, even if that round is only a heartbeat.
- The band limits the pool's end price after each swap. It does not guarantee a trader's average fill price.
- A pool can be outside the band when a closure starts, because no band applies while the session is open. Swaps can then only bring it closer.
- The band width, the fees, the calendar and the feed cannot be changed. A different setting means a new hook and a new pool.
- One pool only. No reopening auction, no equity market, no event windows.
- No external audit.

**Next steps:** a holiday-aware calendar, set through a timelock (a contract that delays a change so that users can react before it applies); an equity market with a second feed; calibration of the band from at least two years of weekend gaps; an external review. The owner gives the project about 10 hours a week after the hackathon; other people, budget and dates for these steps are not set yet.

## 14. Team

| Name | Role in this project | GitHub | Contact (X / LinkedIn) |
|---|---|---|---|
| Enes Özkan | Product and business. The code was written with AI coding agents under his direction. | [@enesteve0](https://github.com/enesteve0) | Through GitHub |

**Team name:** HWBT (Hard Work Beats Talent), a team of one.

**After the hackathon:** Enes continues with Seans at about 10 hours a week. The planned next steps are in section 13; dates are not set yet.

## 15. Anything else

**Answers to the questions judges usually ask**

1. **Which parts of the demo run on real contracts and which on mock data?** Everything the demo shows on chain is real: the hook, the organizers' Uniswap v4 contracts, Circle's Fuji USDC and EURC, and the Chainlink Fuji EUR/USD feed. Nothing is mocked. Four things are not live transactions: the page's swap preview and its LP withdrawal preview, which are simulations (`eth_call`) against the live contracts; the reopening, which falls after judging and is shown by the feed replay tests; and the mainnet rehearsal, which is a labelled dataset. The hook is deployed at `0x45c0c096526f048271Ff571623e98f1188cf60C0` with verified source.
2. **What is the biggest security risk, and how did you handle it?** A wrong or stale reference price. The session comes from the calendar and not from the feed's liveness, the reference must be proven on chain to be the last round published before the close, and if no round can be proven the pool fails closed: swaps stop and liquidity exits stay open. The hook has no owner and holds no tokens.
3. **Who uses this first, and how do they solve the problem today?** The party that sets up a pool for an asset whose reference market closes: an issuer of tokenized stocks, or a venue that lists an FX stablecoin pair. Today the answer is a rule of the venue, not of the pool: Dinari documents that its weekend session is blockchain only, limit orders only, with limited tickers and lower liquidity. There is no customer, partner or pilot yet.
4. **Why Avalanche? What would you lose on another EVM chain?** Seans runs on the organizers' Uniswap v4 deployment on Fuji, with Circle's USDC and EURC and the Chainlink EUR/USD feed there, and Avalanche is the announced ledger for the clearing firm of an NYSE-affiliated tokenized-securities platform (planned, not live). The Solidity is portable to any chain with Uniswap v4. The deployment, the fork tests and the market case are specific to Avalanche.
5. **(L1 teams) Why your own L1 instead of C-Chain?** Not an L1 team. Nothing here needs its own L1: the product needs an existing Uniswap v4 deployment, two stablecoins and a price feed, and all of them are on C-Chain.
6. **How does it make money?** Not from swaps: the hook takes no cut. Its address carries no return-delta permission and it never holds tokens. The code is open source and ownerless; what we plan to sell is the work around it: a managed service per pool for issuers and venues (a calibrated band, a calendar with holidays, the reference freeze, monitoring, a written description of the control), and later a managed LP vault. Comparable risk services are paid for today in lending markets (section 6). Price hypothesis: a free 90-day pilot for the first three design partners, then 500 USD per pool per month. There is no customer yet.
7. **What existed before kickoff, and what did you build this week?** Nothing existed before kickoff except the organizers' template. This week: the hook, its tests, the deployment script, the rehearsal dataset and the demo page.
8. **Will you keep building after the hackathon, and how much time can the team give it?** Yes. The owner continues at about 10 hours a week. The plan is the list in question 9; dates are not set yet.
9. **What do you want to achieve in the next 3 months, and what do you need for it?** A holiday-aware calendar set through a timelock, an equity market with a second feed, calibration of the band from at least two years of weekend gaps, and an external review. The owner gives it about 10 hours a week; other people, budget and dates for these steps are not set yet.

**Weekend rehearsal dataset**

`scripts/rehearsal/build.mjs` regenerates `app/public/data/rehearsal.json` from public Avalanche mainnet data. It takes every swap of one mainnet Uniswap v4 EURC/USDC pool during nine weekend closures in October and November 2026, and labels each swap with the hook's rule at four band widths. The rule is applied to the exact start and end price of each swap (`sqrtPriceX96`), against band edges rounded inward as in the hook. Whole ticks are shown only for context. It is a tool for a pool operator: it shows what a given band width would have refused in that pool. It is not evidence of harm.

| Item | Value |
|---|---|
| Pool | Uniswap v4 on Avalanche mainnet (chain id 43114), pool id `0x921cf0c62ffa5d194fd9af7b02804109b267f6f12952cdc9b7299d965cdd3592`, fee 0.30%, tick spacing 60, no Seans hook |
| Reference | The last Chainlink EUR/USD mainnet round before each window (feed `0x192f2DBA961Bb0277520C082d6bfa87D5961333E`) |
| Windows | Nine, from 2 October to 29 November 2026. Each runs from Friday 17:00 to Sunday 17:00 New York time. The first five start at 21:00 UTC and the last four at 22:00 UTC, so they are not identical to the hook's fixed 22:00 UTC calendar. The fifth lasts 49 hours, because New York clocks go back during it. |
| Swaps | 214, with about 9,496 USDC of volume in total |
| Largest distance from the reference in any window | 226 ticks |

| Band half-width in ticks | Ends in band | Corrective, still outside | Refused |
|---|---|---|---|
| 50 | 84 | 81 | 49 |
| 75 (the demo setting) | 151 | 29 | 34 |
| 100 | 184 | 13 | 17 |
| 300 | 214 | 0 | 0 |

At 75 ticks, the 34 refused swaps have a median size of 64.61 USDC, and 22 of them are under 100 USDC. For 16 of them a correcting swap followed within 60 seconds. Three of the nine windows have no refused swap at 75 ticks.

One example from the file: on 4 October 2026 at 05:33:40 UTC two swaps settled in the same block. The first, 52.72 USDC, moved the pool from about 57 ticks to about 140 ticks from the reference, on the same side; the rule labels it refused ([`0x083e…5bc4`](https://snowtrace.io/tx/0x083eee0a5b7e2b89cee338524f01efaa8eef0382961a8987bef2c6a4a6035bc4)). The second, 41.10 USDC, moved it back toward the reference, to about 75 ticks. Its exact end price is still just outside the inward-rounded edge, so the rule labels it corrective, still outside ([`0xbbe4…1986`](https://snowtrace.io/tx/0xbbe40a49fbd59fc60e69a603943d6c1779223ca5fbc8160e77b5aee7a0ba1986)).

The same labels for the weekend in progress: `node scripts/rehearsal/build.mjs --this-weekend` (snapshot of Saturday 5 December 2026, 07:14 UTC, in `scripts/rehearsal/this-weekend.json`; section 5 describes its two refused swaps). It is the first example of the weekly report that the managed service of section 6 would deliver.

What the numbers do not say:

- The labels describe swaps that settled on a pool without the hook. With a live hook, prices, fees and trader behaviour would differ.
- The counts say nothing about LP profit or loss, or about money saved.
- The sample is one thin pool. The widths describe this sample and give no recommendation.
- The data do not show that weekends are worse than weekdays. As a comparison, `node scripts/rehearsal/build.mjs --weekday-control` holds the reference fixed for 18 weekday windows of 48 hours in the same pool and weeks, and writes `scripts/rehearsal/weekday-control.json`. At 75 ticks it labels 305 of 1,457 observed swaps as refused (20.9%), against 34 of 214 at weekends (15.9%); 999 of those weekday swaps fall in two of the 18 windows. This is an artificial weekday rule: it is not what the hook does in the open session, and it is not an estimate of LP losses.

## 16. License

MIT, see [LICENSE](LICENSE). Third-party components copied into `app/src/components/` keep their own licences, which are stated in those files and listed in section 4.

---

<sub>Built at the DeFi Hackathon by 4Vision × Team1 Türkiye. Started from the DeFi Hackathon template, based on the <a href="https://github.com/Team1-Turkiye/hackathon-template">Team1 Türkiye hackathon template</a>.</sub>
