# Seans frontend

A single-page Next.js app (App Router, TypeScript, Tailwind CSS v4, wagmi v2, viem, TanStack Query). All user-facing copy is Turkish.

There is no backend and there are no API routes. The browser reads Avalanche Fuji over public JSON-RPC endpoints, in a fixed order: the Avalanche endpoint in `src/config/fuji.json`, then publicnode and dRPC, each tried only when the one before fails (`src/config/wagmi.ts`). It also loads one static file, `public/data/rehearsal.json`. Nothing else leaves the page.

## Run

Node 22 and pnpm.

```bash
pnpm install
pnpm dev                  # http://localhost:3000
pnpm build && pnpm start  # static export in out/, served on http://localhost:3000
pnpm lint
pnpm test                 # calendar, price, permission-bit and formatting math
pnpm check:design         # the rules in DESIGN.md: colour tokens and contrast, 12px floor, no glyphs or ! overrides
```

`pnpm build` writes a static site to `out/` (`output: "export"`); any static host can serve it. Set `NEXT_PUBLIC_BASE_PATH` (for example `/repository-name`) at build time when the site is not served from the domain root.

In the liquidity card, **%10 çekimi önizle** checks the configured NFT position against the Seans pool. It reads the current owner and remaining position liquidity, then simulates the same decrease-and-transfer actions as the recorded withdrawal. All calls use one Fuji block. The zero minimum token amounts test whether the exit can execute. The result reports liquidity units, and the historical withdrawal has its own receipt link.

UI changes follow [`DESIGN.md`](DESIGN.md): one amber accent that means "protected", outcome notes instead of colour alone, one primary action per section, and the checks to run before publishing.

## Configuration

`src/config/fuji.json` is the only file that changes after a contract deploy: `hook`, `pool.poolId`, `pool.positionTokenId` and `receipts`. While `hook` is `null`, every value that needs the hook shows "Kanca henüz deploy edilmedi" instead of a number.

`src/config/contracts.ts` reads that file, holds every ABI and validates the config when the app is built: a malformed address, transaction hash or pool id fails `pnpm build` with the JSON path in the message.

## Layout

| Path | What lives there |
| --- | --- |
| `src/app` | layout, page, providers, global CSS |
| `src/components` | one file per page section |
| `src/hooks` | the clock, the Chainlink read, the combined board state |
| `src/lib` | pure math (weekly calendar, prices, permission bits, formatting) and its tests |
