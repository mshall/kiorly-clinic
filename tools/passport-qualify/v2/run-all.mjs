// Runs datasets t10k..t10m (guarded), suite A-G and the six-entry matrix; writes evidence/*.json and renders the v2 documents.
//   node tools/passport-qualify/v2/run-all.mjs [--tiers t10k,t100k,t1m,t10m]
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTier } from './scale-run.mjs';
import { runSuite } from './suite.mjs';
import { runEntryMatrix } from './entry-points.mjs';
import { render } from './render.mjs';

const here = dirname(fileURLToPath(import.meta.url)); const EV = resolve(here, 'evidence');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
mkdirSync(EV, { recursive: true });
const tiers = arg('tiers', 't10k,t100k,t1m,t10m').split(',');
const scale = {};
for (const t of tiers) { scale[t] = await runTier(t); writeFileSync(`${EV}/scale-${t}.json`, JSON.stringify(scale[t], null, 1) + '\n'); }
const suite = await runSuite(); writeFileSync(`${EV}/suite.json`, JSON.stringify(suite, null, 1) + '\n');
const matrix = await runEntryMatrix(); writeFileSync(`${EV}/entry-matrix.json`, JSON.stringify(matrix, null, 1) + '\n');
render({ scale, suite, matrix });
const failed = Object.values(scale).filter((r) => r.verdict === 'FAIL').length + Object.values(suite).filter((s) => s.steps.some((x) => x.status === 'FAIL')).length + matrix.filter((c) => c.status === 'FAIL').length;
console.log(`v2 qualification: scale ${Object.values(scale).map((r) => r.verdict).join(',')}; suite ${Object.entries(suite).map(([k, s]) => `${k}:${s.status}`).join(' ')}; matrix cells ${matrix.length}; failures ${failed}`);
process.exit(failed ? 1 : 0);
