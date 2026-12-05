import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { priceBand, classifySwap } from './price-band.mjs';

const CHAIN_ID = 43114;
const RPC = 'https://api.avax.network/ext/bc/C/rpc';
const ROUTESCAN = `https://api.routescan.io/v2/network/mainnet/evm/${CHAIN_ID}/etherscan/api`;
const POOL = {
  id: '0x921cf0c62ffa5d194fd9af7b02804109b267f6f12952cdc9b7299d965cdd3592',
  manager: '0x06380c0e0912312b5150364b9dc4542ba0dbbc85',
  feeBps: 30,
  tickSpacing: 60,
};
const STATE_VIEW = '0xc3c9e198c735a4b97e3e683f391ccbdd60b69286';
const FEED = '0x192f2DBA961Bb0277520C082d6bfa87D5961333E';
const SWAP_TOPIC = '0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f';
const GET_SLOT0 = '0xc815641c';
const LATEST_ROUND_DATA = '0xfeaf968c';
const GET_ROUND_DATA = '0x9a6fc8f5';
const WIDTHS = [50, 75, 100, 300];
const DEMO_WIDTH = 75;
const FIRST_FRIDAY = Date.UTC(2026, 9, 2);
const WEEKEND_COUNT = 9;
const DAY_MS = 86_400_000;
const NY_CLOCK = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', timeZoneName: 'longOffset',
});
const LOG_PAGE_SIZE = 1_000;
const LOG_BLOCK_SPAN = 50_000;
const LOG_REQUEST_INTERVAL_MS = 1_250;
const REQUEST_ATTEMPTS = 6;
const OUTPUT_DIR = new URL('../../app/public/data/', import.meta.url);
const OUTPUT = new URL('rehearsal.json', OUTPUT_DIR);
const WEEKDAY_OUTPUT = new URL('weekday-control.json', import.meta.url);
const THIS_WEEKEND_OUTPUT = new URL('this-weekend.json', import.meta.url);

const METHOD = 'Each weekend uses the last Chainlink EUR/USD round before the close. The rehearsal applies the inward-rounded price bounds to the exact pre-swap and post-swap sqrtPriceX96 from StateView and ordered Swap events. Whole ticks are displayed for context.';
const CAVEATS = [
  'These are labels on observed pre- and post-swap states of swaps that settled on a pool without the hook.',
  'With a live hook, prices, fees and trader behaviour would differ.',
  'The counts say nothing about LP profit or loss or about money saved.',
  'The sample covers one thin pool.',
  'The tested widths describe this sample and give no recommendation.',
  'These data do not show that weekends are worse than weekdays.',
];

function newYorkTime(date, hour) {
  // At 17:00 UTC, New York has already passed any early-morning clock change.
  const zone = NY_CLOCK.formatToParts(date + 17 * 3_600_000).find(({ type }) => type === 'timeZoneName').value;
  const [, sign, hours, minutes] = /^GMT([+-])(\d{2}):(\d{2})$/.exec(zone);
  const offsetSeconds = (sign === '+' ? 1 : -1) * (Number(hours) * 60 + Number(minutes)) * 60;
  return date / 1_000 + hour * 3_600 - offsetSeconds;
}

function studyWindows(weekdayControl) {
  const windows = [];
  for (let i = 0; i < WEEKEND_COUNT; i++) {
    const friday = FIRST_FRIDAY + i * 7 * DAY_MS;
    if (weekdayControl) {
      // Two adjacent 48-hour periods in the same week as the Friday closure.
      for (const previousDays of [4, 2]) {
        const date = friday - previousDays * DAY_MS;
        windows.push({ start: newYorkTime(date, 0), end: newYorkTime(date + 2 * DAY_MS, 0) });
      }
    } else {
      windows.push({ start: newYorkTime(friday, 17), end: newYorkTime(friday + 2 * DAY_MS, 17) });
    }
  }
  return windows;
}

// The closure that contains the head block, or the latest finished one. It ends at the head block while it is still running.
function currentWeekend(headTime) {
  const head = new Date(headTime * 1_000);
  const today = Date.UTC(head.getUTCFullYear(), head.getUTCMonth(), head.getUTCDate());
  for (let back = 0; back < 8; back++) {
    const date = today - back * DAY_MS;
    if (new Date(date).getUTCDay() !== 5) continue;
    const start = newYorkTime(date, 17);
    if (start < headTime) return { start, end: Math.min(newYorkTime(date + 2 * DAY_MS, 17), headTime) };
  }
  throw new Error('No Friday close before the head block');
}

function iso(seconds) {
  return new Date(seconds * 1_000).toISOString();
}

function quantity(value, name) {
  // The explorer API encodes zero as a bare "0x" (for example the first log of a block).
  if (value === '0x') return 0;
  if (/^(?:0x[\da-f]+|\d+)$/i.test(value) && Number.isSafeInteger(Number(value))) return Number(value);
  throw new Error(`Invalid ${name}: ${value}`);
}

function hex(value) {
  return `0x${value.toString(16)}`;
}

function abiWords(data, count) {
  if (typeof data !== 'string' || data.length !== 2 + 64 * count || !/^0x[0-9a-f]+$/i.test(data)) {
    throw new Error(`Expected ${count} ABI words`);
  }
  return data.slice(2).match(/.{64}/g).map((word) => BigInt(`0x${word}`));
}

async function fetchJson(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(25_000) });
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`);
    const retryAfter = response.headers.get('retry-after');
    error.waitMs = retryAfter === null ? 0 : /^\d+$/.test(retryAfter)
      ? 1_000 * Number(retryAfter) : Date.parse(retryAfter) - Date.now();
    if (response.status === 429) error.waitMs = Math.max(error.waitMs || 0, 5_000);
    throw error;
  }
  return response.json();
}

async function retry(label, request) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      if (attempt === REQUEST_ATTEMPTS - 1) {
        throw new Error(`${label}: ${error.cause?.message ?? error.message}`, { cause: error });
      }
      await delay(Math.max(1_000 * 2 ** attempt, error.waitMs || 0));
    }
  }
}

async function rpc(method, params = []) {
  return retry(`${method} ${JSON.stringify(params)}`, async () => {
    const body = await fetchJson(RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    if (body.error || body.result == null) {
      throw new Error(body.error?.message ?? 'Missing RPC result');
    }
    return body.result;
  });
}

async function blockAt(tag) {
  const block = await rpc('eth_getBlockByNumber', [tag, false]);
  return { number: quantity(block.number, 'block number'), time: quantity(block.timestamp, 'block timestamp') };
}

async function blockBefore(time, low, high) {
  if (low.time >= time || high.time < time) throw new Error(`Could not bracket ${iso(time)}`);
  // Search by timestamp even when multiple blocks share a second.
  while (high.number - low.number > 1) {
    const mid = await blockAt(hex(Math.floor((low.number + high.number) / 2)));
    if (mid.time < time) low = mid;
    else high = mid;
  }
  return low;
}

async function call(to, data, block) {
  return rpc('eth_call', [{ to, data }, hex(block.number)]);
}

async function readReference(start, before) {
  let data = await call(FEED, LATEST_ROUND_DATA, before);
  for (;;) {
    const [roundId, rawAnswer, , updatedAt] = abiWords(data, 5);
    const aggregatorRound = BigInt.asUintN(64, roundId);
    const answer = BigInt.asIntN(256, rawAnswer);
    if (roundId === 0n || answer <= 0n || updatedAt === 0n) {
      throw new Error(`Invalid Chainlink round at block ${before.number}`);
    }
    if (updatedAt < BigInt(start)) {
      return {
        answer,
        round: aggregatorRound.toString(),
        price: Number(answer) / 1e8,
        tick: Math.floor(Math.log(1e8 / Number(answer)) / Math.log1p(0.0001)),
      };
    }
    // The proxy's high bits encode its phase. Do not underflow into another phase.
    if (aggregatorRound <= 1n) throw new Error(`No earlier round within Chainlink phase at ${iso(start)}`);
    data = await call(FEED, GET_ROUND_DATA + (roundId - 1n).toString(16).padStart(64, '0'), before);
  }
}

async function startingState(before) {
  const [sqrtPriceX96, tick] = abiWords(await call(STATE_VIEW, GET_SLOT0 + POOL.id.slice(2), before), 4);
  if (sqrtPriceX96 === 0n) throw new Error(`Pool is uninitialized at block ${before.number}`);
  return { sqrtPriceX96, tick: Number(BigInt.asIntN(24, tick)) };
}

let nextLogRequest = 0;

async function logPage(fromBlock, toBlock, page) {
  const url = new URL(ROUTESCAN);
  url.search = new URLSearchParams({
    module: 'logs', action: 'getLogs', address: POOL.manager, topic0: SWAP_TOPIC,
    topic1: POOL.id, topic0_1_opr: 'and', fromBlock, toBlock, page, offset: LOG_PAGE_SIZE,
  });
  return retry(`Routescan logs ${fromBlock}-${toBlock}, page ${page}`, async () => {
    await delay(Math.max(0, nextLogRequest - Date.now()));
    nextLogRequest = Date.now() + LOG_REQUEST_INTERVAL_MS;
    const body = await fetchJson(url);
    if (body.status === '1' && Array.isArray(body.result)) return body.result;
    if (body.status === '0' && /^no (?:records|logs) found$/i.test(body.message)) return [];
    const message = `${body.message ?? 'Invalid response'} ${JSON.stringify(body.result ?? '')}`;
    const error = new Error(message);
    if (/rate limit|too many requests/i.test(message)) error.waitMs = 5_000;
    throw error;
  });
}

async function readSwaps(fromBlock, toBlock, start, end) {
  const swaps = [];
  const seen = new Set();
  for (let first = fromBlock; first <= toBlock; first += LOG_BLOCK_SPAN) {
    const last = Math.min(first + LOG_BLOCK_SPAN - 1, toBlock);
    for (let page = 1; ; page++) {
      const logs = await logPage(first, last, page);
      for (const log of logs) {
        const block = quantity(log.blockNumber, 'log block number');
        const index = quantity(log.logIndex, 'log index');
        const time = quantity(log.timeStamp ?? (await blockAt(hex(block))).time, 'log timestamp');
        const key = `${block}:${index}`;
        if (block < first || block > last || time < start || time >= end || log.removed ||
            log.address?.toLowerCase() !== POOL.manager || log.topics?.[0]?.toLowerCase() !== SWAP_TOPIC ||
            log.topics?.[1]?.toLowerCase() !== POOL.id || !/^0x[0-9a-f]{64}$/i.test(log.transactionHash)) {
          throw new Error(`Unexpected swap log at ${key}`);
        }
        if (seen.has(key)) throw new Error(`Duplicate swap log at ${key}`);
        seen.add(key);
        const [amount0, , sqrtPriceX96, , tick] = abiWords(log.data, 6);
        const signedAmount = BigInt.asIntN(128, amount0);
        swaps.push({
          block, index, time, tx: log.transactionHash, sqrtPriceX96,
          microUsdc: signedAmount < 0n ? -signedAmount : signedAmount,
          tick: Number(BigInt.asIntN(24, tick)),
        });
      }
      if (logs.length < LOG_PAGE_SIZE) break;
    }
  }
  return swaps.sort((a, b) => a.block - b.block || a.index - b.index);
}

function counts() {
  return { inBand: 0, correctiveOutside: 0, refused: 0 };
}

function usdc(microUsdc) {
  return Number(microUsdc) / 1e6;
}

function exampleSwap(swap, label) {
  const displayPrice = (sqrtPrice) => (2 ** 96 / Number(sqrtPrice)) ** 2;
  return {
    tx: swap.tx, time: iso(swap.time), block: swap.block, logIndex: swap.index,
    usdc: usdc(swap.microUsdc), fromTicks: swap.from, toTicks: swap.to,
    fromPrice: displayPrice(swap.startSqrtPriceX96), toPrice: displayPrice(swap.sqrtPriceX96),
    referencePrice: swap.referencePrice, label,
  };
}

function summarizeWindow(swaps, opening, reference, totals, refusedAmounts, closest) {
  const at75 = counts();
  const bands = totals.map(({ ticks }) => priceBand(reference.answer, ticks));
  let from = opening.tick - reference.tick;
  let startSqrtPriceX96 = opening.sqrtPriceX96;
  let previous;
  let maxAbsDeviationTicks = Math.abs(from);
  let volume = 0n;
  for (const swap of swaps) {
    if (previous && swap.time < previous.time) throw new Error(`Out-of-order timestamp at ${swap.tx}`);
    swap.from = from;
    swap.to = swap.tick - reference.tick;
    swap.startSqrtPriceX96 = startSqrtPriceX96;
    swap.referencePrice = reference.price;
    for (const [i, width] of totals.entries()) {
      const label = classifySwap(startSqrtPriceX96, swap.sqrtPriceX96, bands[i]);
      width[label]++;
      if (width.ticks === DEMO_WIDTH) {
        at75[label]++;
        swap.label = label;
      }
    }
    if (previous?.label === 'refused' && swap.label === 'correctiveOutside') {
      const gap = swap.time - previous.time;
      if (gap < closest.gap) Object.assign(closest, { gap, first: previous, second: swap });
    }
    previous = swap;
    from = swap.to;
    startSqrtPriceX96 = swap.sqrtPriceX96;
    maxAbsDeviationTicks = Math.max(maxAbsDeviationTicks, Math.abs(from));
    volume += swap.microUsdc;
  }

  let nextCorrectionTime = Infinity;
  let followedWithin60s = 0;
  for (let i = swaps.length - 1; i >= 0; i--) {
    const swap = swaps[i];
    if (swap.label === 'correctiveOutside') nextCorrectionTime = swap.time;
    if (swap.label !== 'refused') continue;
    refusedAmounts.push(swap.microUsdc);
    if (nextCorrectionTime - swap.time <= 60) followedWithin60s++;
  }
  return { at75, maxAbsDeviationTicks, usdcVolume: usdc(volume), followedWithin60s };
}

function refusedStats(amounts, followedByCorrectingSwapWithin60s) {
  amounts.sort((a, b) => Number(a > b) - Number(a < b));
  const count = amounts.length;
  const medianUsdc = count === 0 ? null :
    usdc(amounts[Math.floor((count - 1) / 2)] + amounts[Math.floor(count / 2)]) / 2;
  return { count, medianUsdc, under100Usdc: amounts.filter((amount) => amount < 100_000_000n).length,
    followedByCorrectingSwapWithin60s };
}

async function writeDataset(dataset, output) {
  const directory = new URL('.', output);
  await mkdir(directory, { recursive: true });
  const temporary = new URL(`.rehearsal-${process.pid}-${Date.now()}.json`, directory);
  try {
    await writeFile(temporary, `${JSON.stringify(dataset, null, 2)}\n`, { flag: 'wx' });
    await rename(temporary, output);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function main() {
  const args = process.argv.slice(2);
  const weekdayControl = args.length === 1 && args[0] === '--weekday-control';
  const thisWeekend = args.length === 1 && args[0] === '--this-weekend';
  if (args.length && !weekdayControl && !thisWeekend) {
    throw new Error('Usage: node scripts/rehearsal/build.mjs [--weekday-control | --this-weekend]');
  }
  const [chainId, head, genesis] = await Promise.all([rpc('eth_chainId'), blockAt('latest'), blockAt('0x0')]);
  if (Number(chainId) !== CHAIN_ID) throw new Error(`Expected chain ${CHAIN_ID}, received ${chainId}`);

  const widths = WIDTHS.map((ticks) => ({ ticks, ...counts() }));
  const observations = [];
  const refusedAmounts = [];
  const closest = { gap: Infinity };
  let followedTotal = 0;
  let lower = genesis;
  let listed = [];
  const windows = thisWeekend ? [currentWeekend(head.time)] : studyWindows(weekdayControl);
  for (const [i, { start, end }] of windows.entries()) {
    const before = await blockBefore(start, lower, head);
    const last = await blockBefore(end, before, head);
    const [reference, opening, swaps] = await Promise.all([
      readReference(start, before),
      startingState(before),
      readSwaps(before.number + 1, last.number, start, end),
    ]);
    const summary = summarizeWindow(swaps, opening, reference, widths, refusedAmounts, closest);
    if (thisWeekend) listed = swaps;
    const { at75, maxAbsDeviationTicks, usdcVolume, followedWithin60s } = summary;
    followedTotal += followedWithin60s;
    observations.push({
      start: iso(start), end: iso(end), referenceRound: reference.round, referencePrice: reference.price,
      preWindowBlock: before.number, lastWindowBlock: last.number,
      swaps: swaps.length, usdcVolume, at75, maxAbsDeviationTicks,
    });
    console.error(`${i + 1}/${windows.length} ${iso(start)} to ${iso(end)} (${(end - start) / 3_600}h): ` +
      `${swaps.length} swaps, ${usdcVolume.toFixed(6)} USDC, ${at75.refused} refused at ${DEMO_WIDTH}`);
    lower = last;
  }

  const refusedAt75 = refusedStats(refusedAmounts, followedTotal);
  const examplePair = closest.first ? {
    note: 'two consecutive real swaps on the same pool',
    first: exampleSwap(closest.first, 'refused'),
    second: exampleSwap(closest.second, 'corrective-outside'),
  } : null;
  const metadata = { generatedAt: new Date().toISOString(), chainId: CHAIN_ID, pool: POOL, feed: FEED };
  if (thisWeekend) {
    await writeDataset({
      ...metadata, method: 'The closure that contains the head block, from Friday 17:00 New York time to the head block, or to Sunday 17:00 New York time when it is over. Labels as in the nine-weekend rehearsal. A snapshot: run the command again for the current state.',
      headBlock: head.number, asOf: iso(head.time), widths, weekend: observations[0], refusedAt75,
      swaps: listed.map((swap) => ({
        time: iso(swap.time), block: swap.block, tx: swap.tx, usdc: usdc(swap.microUsdc),
        fromTicks: swap.from, toTicks: swap.to, label: swap.label,
      })),
      caveats: CAVEATS,
    }, THIS_WEEKEND_OUTPUT);
  } else if (weekdayControl) {
    await writeDataset({
      ...metadata, method: 'Two 48-hour windows per week beginning at 00:00 New York time on Monday and Wednesday. Each holds the last pre-window Chainlink observation fixed for comparison. The actual open-session hook applies no band after a qualifying post-open round.',
      widths, windows: observations, caveats: CAVEATS,
    }, WEEKDAY_OUTPUT);
  } else {
    await writeDataset({
      ...metadata, method: METHOD, widths, weekends: observations, refusedAt75, examplePair, caveats: CAVEATS,
    }, OUTPUT);
  }
  console.table(widths);
  console.log(`${observations.reduce((sum, w) => sum + w.swaps, 0)} swaps across ${windows.length} windows.`);
  console.table([refusedAt75]);
}

try {
  await main();
} catch (error) {
  console.error(`Rehearsal build failed: ${error.message}`);
  process.exitCode = 1;
}
