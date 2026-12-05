// Run with Node 22. Add --windows to print the selected oracle rounds for every weekend.
import { setTimeout as delay } from 'node:timers/promises';

const RPC = 'https://api.avax.network/ext/bc/C/rpc';
const FEED = '0x192f2DBA961Bb0277520C082d6bfa87D5961333E';
const SNAPSHOT = 102_258_764;
const SNAPSHOT_HASH = '0x63e8e8ee2f5856f1ab9ccb22578eafe862df9d5c217ec41276ebec084440398e';
const PHASE_2_ACTIVATION = 50_083_006;
const FIRST_CLOSE = Date.parse('2022-03-25T22:00:00Z') / 1000;
const LAST_CLOSE = Date.parse('2026-11-27T22:00:00Z') / 1000;
const DAY = 86_400;
const ROUND_ID_MASK = (1n << 64n) - 1n;
const GET_ROUND = '0x9a6fc8f5';
const LATEST_ROUND = '0xfeaf968c';
const hex = (value) => '0x' + value.toString(16);
const iso = (seconds) => new Date(seconds * 1000).toISOString().replace('.000Z', 'Z');

// Responses in a JSON-RPC batch may arrive in any order.
async function rpcBatch(requests) {
  const body = requests.map(([method, params], id) => ({ jsonrpc: '2.0', id, method, params }));
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(RPC, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok) {
        const error = new Error('Avalanche RPC HTTP ' + response.status);
        if (response.status === 429) {
          const header = response.headers.get('retry-after');
          const requestedMs = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
          error.waitMs = Math.max(5_000, requestedMs || 0);
          if (error.waitMs > 60_000) error.message += '. Retry in ' + Math.ceil(error.waitMs / 1000) + ' seconds.';
        }
        throw error;
      }
      const replies = await response.json();
      if (!Array.isArray(replies) || replies.length !== body.length) throw new Error('Incomplete RPC batch');
      const byId = new Map(replies.map((reply) => [reply.id, reply]));
      return body.map(({ id, method }) => {
        const reply = byId.get(id);
        if (reply?.result == null) throw new Error(method + ': ' + (reply?.error?.message ?? 'missing result'));
        return reply.result;
      });
    } catch (error) {
      if (attempt === 6 || error.waitMs > 60_000) throw error;
      await delay(Math.max(1000 * 2 ** attempt, error.waitMs ?? 0));
    }
  }
}

const call = (data, block = SNAPSHOT) => ['eth_call', [{ to: FEED, data }, hex(block)]];

function decode(data) {
  if (!/^0x[0-9a-f]{320}$/i.test(data)) throw new Error('Malformed oracle response');
  const [id, rawAnswer, , updatedAt, answeredIn] = data.slice(2).match(/.{64}/g).map((w) => BigInt('0x' + w));
  const answer = Number(BigInt.asIntN(256, rawAnswer));
  const time = Number(updatedAt);
  if (answeredIn < id || !Number.isSafeInteger(answer) || answer <= 0 || !Number.isSafeInteger(time) || time <= 0) {
    throw new Error('Invalid EUR/USD round ' + id);
  }
  return { id, phase: Number(id >> 64n), number: Number(id & ROUND_ID_MASK), time, answer };
}

// Each boundary needs two adjacent rounds. Binary search them simultaneously and cache shared midpoints.
async function bracket(times, phase, first, last) {
  const positions = times.map((time) => ({ time, low: first - 1, high: last + 1 }));
  const rounds = new Map();
  while (positions.some(({ low, high }) => high - low > 1)) {
    const active = positions.filter(({ low, high }) => high - low > 1);
    const midpoint = ({ low, high }) => Math.floor((low + high) / 2);
    const missing = [...new Set(active.map(midpoint))].filter((n) => !rounds.has(n));
    for (let i = 0; i < missing.length; i += 40) {
      const numbers = missing.slice(i, i + 40);
      const ids = numbers.map((n) => (BigInt(phase) << 64n) + BigInt(n));
      const replies = await rpcBatch(ids.map((id) => call(GET_ROUND + id.toString(16).padStart(64, '0'))));
      for (const [index, raw] of replies.entries()) {
        const round = decode(raw);
        if (round.id !== ids[index]) throw new Error('Round identifier mismatch');
        rounds.set(round.number, round);
      }
    }
    for (const position of active) {
      const middle = midpoint(position);
      if (rounds.get(middle).time < position.time) position.low = middle;
      else position.high = middle;
    }
  }
  return positions.map(({ time, low, high }) => {
    const before = rounds.get(low);
    const after = rounds.get(high);
    if (!before || !after || high !== low + 1 || before.time >= time || after.time < time) {
      throw new Error('Unbracketed boundary at ' + iso(time));
    }
    return [time, { before, after }];
  });
}

function reportRound({ id, answer, time }) {
  return { proxyRoundId: id.toString(), usdPerEur: answer / 1e8, updatedAt: iso(time) };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length && !(args.length === 1 && args[0] === '--windows')) {
    throw new Error('Usage: node scripts/rehearsal/weekend-gaps.mjs [--windows]');
  }
  const [chain, block, change, oldRaw, newRaw, lastRaw, decimals] = await rpcBatch([
    ['eth_chainId', []], ['eth_getBlockByNumber', [hex(SNAPSHOT), false]],
    ['eth_getBlockByNumber', [hex(PHASE_2_ACTIVATION), false]],
    call(LATEST_ROUND, PHASE_2_ACTIVATION - 1), call(LATEST_ROUND, PHASE_2_ACTIVATION),
    call(LATEST_ROUND), call('0x313ce567'),
  ]);
  const old = decode(oldRaw), next = decode(newRaw), last = decode(lastRaw);
  if (Number(chain) !== 43114 || block.hash !== SNAPSHOT_HASH || Number(decimals) !== 8 ||
      old.phase !== 1 || next.phase !== 2 || last.phase !== 2) throw new Error('Unexpected feed snapshot');

  const changeTime = Number(change.timestamp);
  const closes = [];
  for (let close = FIRST_CLOSE; close <= LAST_CLOSE; close += 7 * DAY) closes.push(close);
  const boundaries = closes.flatMap((close) => [close, close + 2 * DAY]);
  // Both contracts transmitted for a time around migration. Only use the rounds
  // the proxy exposed while that phase was active. The switch took place on a Tuesday.
  if (closes.some((close) => close <= changeTime && changeTime <= close + 2 * DAY)) {
    throw new Error('A weekend spans the proxy migration');
  }
  const phase1 = await bracket(boundaries.filter((t) => t < changeTime), 1, 1, old.number);
  const phase2 = await bracket(boundaries.filter((t) => t >= changeTime), 2, next.number, last.number);
  const brackets = new Map([...phase1, ...phase2]);
  const windows = closes.map((close) => {
    const open = close + 2 * DAY;
    const pre = brackets.get(close).before, post = brackets.get(open).after;
    const larger = BigInt(Math.max(pre.answer, post.answer)), smaller = BigInt(Math.min(pre.answer, post.answer));
    return {
      close: iso(close), open: iso(open), preClose: reportRound(pre), postOpen: reportRound(post),
      absoluteTicks: Math.abs(Math.log(post.answer / pre.answer)) / Math.log1p(0.0001),
      beyond75: larger * 10_000n ** 75n > smaller * 10_001n ** 75n,
      preCloseAgeSeconds: close - pre.time, postOpenDelaySeconds: post.time - open,
    };
  });
  const ordered = [...windows].sort((a, b) => a.absoluteTicks - b.absoluteTicks);
  const n = ordered.length;
  const report = {
    feed: FEED, chainId: Number(chain), snapshotBlock: SNAPSHOT, snapshotHash: block.hash,
    phase2ActivationBlock: PHASE_2_ACTIVATION, firstClose: iso(FIRST_CLOSE), lastClose: iso(LAST_CLOSE),
    schedule: 'Friday 22:00 UTC to Sunday 22:00 UTC, year-round as in the deployed demo',
    metric: 'Absolute log ratio of the first EUR/USD answer at or after reopening to the last answer strictly before closing, divided by log(1.0001)',
    weekends: n,
    medianAbsoluteTicks: (ordered[Math.floor((n - 1) / 2)].absoluteTicks + ordered[Math.floor(n / 2)].absoluteTicks) / 2,
    p90NearestRankAbsoluteTicks: ordered[Math.ceil(n * 0.9) - 1].absoluteTicks,
    maximumAbsoluteTicks: ordered.at(-1).absoluteTicks,
    above75Ticks: windows.filter((w) => w.beyond75).length,
    maxPreCloseAgeSeconds: Math.max(...windows.map((w) => w.preCloseAgeSeconds)),
    maxPostOpenDelaySeconds: Math.max(...windows.map((w) => w.postOpenDelaySeconds)),
    maximumWindow: ordered.at(-1),
  };
  if (args.includes('--windows')) report.windows = windows;
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
