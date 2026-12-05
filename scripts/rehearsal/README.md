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

## EUR/USD reference at reopening

`node scripts/rehearsal/weekend-gaps.mjs` reproduces the [reference-gap summary](weekend-gaps.json) directly from the Chainlink EUR/USD proxy on Avalanche C-Chain at block 102,258,764. Add `--windows` to see every selected round, timestamp and answer. This study uses the deployed demo's fixed Friday 22:00 to Sunday 22:00 UTC schedule year-round. The pool-swap study above uses New York time and has its own sample.

For each weekend the script pairs the last answer strictly before Friday's cutoff with the first at or after Sunday's cutoff. It checks the adjacent rounds at each boundary and accounts for the proxy's aggregator change. Distances are absolute log price changes in units of one tick, where a tick has a price ratio of 1.0001.

The 245 consecutive weekends from 25 March 2022 through 29 November 2026 had a median gap of 14.79 ticks and a 90th percentile of 29.64 ticks (nearest rank). One gap exceeded 75 ticks. On 31 January to 2 February 2025 the feed moved from 1.03678 to 1.02490 USD per EUR, a gap of 115.25 ticks. At the slowest reopening the first report arrived 23 hours and 6 minutes after the scheduled open. The observations measure two published prices per weekend. They cannot establish the largest move between those reports, an optimal pool band or LP returns.

## This weekend

Run `node scripts/rehearsal/build.mjs --this-weekend` to label the swaps of the same mainnet pool in the closure that contains the head block, from Friday 17:00 New York time to the head block. It writes [this-weekend.json](this-weekend.json) with one row per swap: time, block, transaction, USDC amount, distance from the reference in whole ticks before and after, and the label at 75 ticks. The file is a snapshot of the moment it was generated; run the command again for the current state. The same limits apply as above: these swaps settled in a pool without the hook.
