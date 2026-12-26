#!/usr/bin/env node
// Usage: node scripts/drift/deploy-drift-check.mjs --expected expected.json --observed observed.json [--json]
// Exit 0 = no drift, 1 = drift or unknown (unknown fails closed), 2 = usage error. Read-only: this file performs no network or AWS call.
import { readFileSync } from 'node:fs';
import { checkDrift } from './deploy-drift-lib.mjs';
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const [ep, op] = [arg('--expected'), arg('--observed')];
if (!ep || !op) { console.error('usage: deploy-drift-check.mjs --expected <file> --observed <file> [--json]'); process.exit(2); }
let r;
try { r = checkDrift(JSON.parse(readFileSync(ep, 'utf8')), JSON.parse(readFileSync(op, 'utf8'))); } catch (e) { console.error(`drift check error: ${e.message}`); process.exit(2); }
if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
else { console.log(r.ok ? 'DRIFT CHECK: clean' : `DRIFT CHECK: ${r.findings.length} finding(s) ${JSON.stringify(r.counts)}`); for (const x of r.findings) console.log(`  [${x.severity}] ${x.kind} ${x.subject}: ${x.message}`); }
process.exit(r.ok ? 0 : 1);
