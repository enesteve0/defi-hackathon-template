import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceBand, classifySwap } from './price-band.mjs';

test('75-tick bounds match the values frozen on Fuji at block 62109861', () => {
  const band = priceBand(108362000n, 75);
  assert.deepEqual(band, { lo: 75825023718180055490445217667n, hi: 76395820669788566700814405372n });
  for (const edge of [band.lo, band.hi]) assert.equal(classifySwap(edge, edge, band), 'inBand');
  assert.equal(classifySwap(band.lo, band.lo - 1n, band), 'refused');
  assert.equal(classifySwap(band.hi, band.hi + 1n, band), 'refused');
});

test('outside finishes must improve on the same side, including sub-tick price changes', () => {
  const band = priceBand(108362000n, 75);
  assert.equal(classifySwap(band.hi + 2n, band.hi + 1n, band), 'correctiveOutside');
  assert.equal(classifySwap(band.lo - 2n, band.lo - 1n, band), 'correctiveOutside');
  assert.equal(classifySwap(band.lo - 2n, band.lo - 2n, band), 'refused');
  assert.equal(classifySwap(band.hi + 2n, band.lo - 1n, band), 'refused');
  assert.equal(classifySwap(band.lo - 2n, band.hi + 1n, band), 'refused');
});

test('October 4 mainnet swap ends outside despite its rounded tick touching the boundary', () => {
  // Block 96716311, log 19. The preceding swap at log 13 supplies the true starting price.
  const band = priceBand(112549000n, 75);
  assert.equal(classifySwap(75204185822207525569383947929n, 74962019431632886858997140723n, band), 'correctiveOutside');
});
