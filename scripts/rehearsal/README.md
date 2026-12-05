# Weekend swap rule rehearsal

From the repository root, run `node scripts/rehearsal/build.mjs` with Node 22. The script uses Avalanche’s public C-Chain RPC for block timestamps and historical reads and Routescan’s keyless logs API for swaps. It writes `app/public/data/rehearsal.json` after all nine windows finish. Progress goes to stderr and the summary tables go to stdout.

The windows start Friday at 17:00 and end Sunday at 17:00 in `America/New_York`, with the start included and the end excluded. The October 30 window lasts 49 hours because New York moves its clocks back on November 1. The other eight windows last 48 hours.

At the last block strictly before each start, the script reads the pool’s opening `sqrtPriceX96` and tick from Uniswap v4 StateView and the last pre-close Chainlink EUR/USD round. Swaps are ordered by block and log index, including multiple trades in one block. Each post-swap price becomes the next pre-swap price.

Classification uses integer `sqrtPriceX96` and the inward rounding in `SeansHook._band`. Both tokens have six decimals. The pool price is EURC per USDC. Displayed prices invert that ratio and use USDC per EURC. The USD-per-EUR feed supplies the benchmark, assuming each stablecoin tracks its fiat currency. `referenceRound` is the aggregator round number within its proxy phase. Whole-tick distances and floating-point display prices are explanatory fields. Volume is the absolute USDC leg, and maximum tick distance includes the opening tick and all post-swap ticks.

A swap ending within the band is in-band. A swap ending outside is corrective only when it moved strictly closer on the same side from outside the band. All other swaps are labelled refused. The 60-second count includes each refused swap once if any later swap in that window is labelled corrective-outside within 60 seconds. The example uses consecutive swaps and selects the shortest timestamp gap, with chain order breaking ties. Fields for an absent example or undefined median are `null`.

Run `node --test scripts/rehearsal/price-band.test.mjs` to check both exact bounds against the values stored on Fuji at block 62,109,861, the correction and overshoot rules, and a historical edge case where a rounded tick touches the boundary but the price remains outside.

These labels describe swaps that settled in one thin pool without the hook. A live hook would change prices, fees and trader behaviour. The counts say nothing about LP profit or loss or money saved. The widths describe this sample and give no recommendation. The sample does not show that weekends are worse than weekdays.

## Weekday comparison

Run `node scripts/rehearsal/build.mjs --weekday-control` to regenerate [the weekday observations](weekday-control.json) independently of the weekend export. This uses the same pool, feed, reference proof and price math over two 48-hour windows per study week, Monday through Tuesday and Wednesday through Thursday in New York. The benchmark is artificially frozen at the start of each window. Actual open-session swaps on Seans carry no such band after the feed confirms reopening.

At ±75 ticks, 34 of 214 weekend swaps (15.9%) and 305 of 1,457 weekday swaps (20.9%) would have been refused under their respective frozen references. The two busiest weekday windows account for 999 swaps. Market conditions, trade mix and time of day differ. This comparison documents the cost of one hypothetical policy in one pool. It cannot establish that closing the external FX market caused the deviations.
