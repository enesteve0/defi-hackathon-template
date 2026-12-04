# Weekend swap rule rehearsal

From the repository root, run `node scripts/rehearsal/build.mjs` with Node 22. The script uses Avalanche’s public C-Chain RPC for block timestamps and historical reads and Routescan’s keyless logs API for swaps. It writes `app/public/data/rehearsal.json` after all nine windows finish. Progress goes to stderr and the summary tables go to stdout.

The windows start Friday at 17:00 and end Sunday at 17:00 in `America/New_York`, with the start included and the end excluded. The October 30 window lasts 49 hours because New York moves its clocks back on November 1. The other eight windows last 48 hours.

At the last block strictly before each start, the script reads the pool’s opening tick from Uniswap v4 StateView and the last pre-close Chainlink EUR/USD round. `referencePrice` is USD per EUR, `referenceRound` is the decimal aggregator round number from the proxy round ID, and the reference tick is the floor of the base-1.0001 logarithm of EURC per USDC. Swaps are ordered by block and log index. Each post-swap tick becomes the next pre-swap tick. Volume is the absolute USDC leg, and maximum deviation includes the opening tick and all post-swap ticks.

A swap ending within the band is in-band. A swap ending outside is corrective only when it moved strictly closer on the same side from outside the band. All other swaps are labelled refused. The 60-second count includes each refused swap once if any later swap in that window is labelled corrective-outside within 60 seconds. The example uses consecutive swaps and selects the shortest timestamp gap, with chain order breaking ties. Fields for an absent example or undefined median are `null`.

These labels describe swaps that settled in one thin pool without the hook. A live hook would change prices, fees and trader behaviour. The counts say nothing about LP profit or loss or money saved. The widths describe this sample and give no recommendation. The sample does not show that weekends are worse than weekdays.
