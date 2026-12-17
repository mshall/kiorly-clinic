// CI check: skeleton is intact (28 sections, locked row count) and MANIFEST.json equals a fresh aggregation modulo timestamp.
import fs from 'node:fs'; import path from 'node:path';
import { SECTIONS } from './sections.mjs';
import { build, V2 } from './build.mjs';
const errs = [];
if (SECTIONS.length !== 28) errs.push(`expected 28 sections, found ${SECTIONS.length}`);
const ids = new Set(); for (const s of SECTIONS) for (const r of s.rows) { if (ids.has(r)) errs.push(`duplicate row text in ${s.n}`); ids.add(r); }
const fresh = build({ write: false }).manifest;
const cur = JSON.parse(fs.readFileSync(path.join(V2, 'MANIFEST.json'), 'utf8'));
const strip = (m) => JSON.stringify({ ...m, generated_at: null });
if (strip(fresh) !== strip(cur)) errs.push('MANIFEST.json is stale: run npm run passport:v2:manifest');
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`v2 manifest ok: ${fresh.total_rows} rows, ${fresh.aggregation_warnings.length} warnings`);
