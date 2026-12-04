# Seans frontend

A single-page Next.js app (App Router, TypeScript, Tailwind CSS v4, wagmi v2, viem, TanStack Query). All user-facing copy is Turkish.

There is no backend and there are no API routes. The browser reads Avalanche Fuji over the public JSON-RPC endpoint and loads one static file, `public/data/rehearsal.json`. Nothing else leaves the page.

## Run

Node 22 and pnpm.

```bash
pnpm install
pnpm dev                  # http://localhost:3000
pnpm build && pnpm start  # production build
pnpm lint
pnpm test                 # calendar, price, permission-bit and formatting math
```

To deploy, set the project root to `app/`. No environment variables are needed.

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
