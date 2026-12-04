// Copies deployments/fuji.json, the single record of addresses and receipts, into the frontend's config.
// Run from the repository root after every change to deployments/fuji.json:
//   node scripts/sync-deployments.mjs
import { readFile, writeFile } from 'node:fs/promises';

const source = 'deployments/fuji.json';
const target = 'app/src/config/fuji.json';

const text = await readFile(source, 'utf8');
JSON.parse(text); // fail loudly on a malformed file instead of shipping it
await writeFile(target, text);
console.log(`${source} -> ${target}`);
