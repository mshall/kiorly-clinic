#!/usr/bin/env node
// Turn the results of a REAL authorised TEST window into launch-gates/evidence/G13.json (V20.2 s14, W185). Validates with the launch-gate validator.
//   node scripts/release-rollback/rr-evidence.mjs --results <results.json> [--write]
// Default is validate-only. --write refuses unless every founder case A-H (D-P, 24 Dec 2026) and every W185 extra is PASS with a GitHub Actions run link and all seven verification points are recorded with evidence. Exit 0 valid, 1 refused, 2 usage.
// This script cannot create evidence: it only formats what an operator recorded. Results file shape: see _docs/release-rollback/RELEASE_ROLLBACK_MATRIX_A-H.md section 6.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildG13Record } from './rr-lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
if (!opt('--results')) { console.error('usage: rr-evidence.mjs --results <results.json> [--write]'); process.exit(2); }
const r = buildG13Record(JSON.parse(readFileSync(resolve(opt('--results')), 'utf8')));
if (!r.ok) { console.error('REFUSED:\n- ' + r.errors.join('\n- ')); process.exit(1); }
if (args.includes('--write')) { const out = join(HERE, '../../launch-gates/evidence/G13.json'); writeFileSync(out, JSON.stringify(r.record, null, 2) + '\n'); console.log('wrote ' + out + ' (then: npm run launch:collect && npm run launch:derive && npm run launch:ledger)'); }
else console.log('VALID (not written; add --write)');
