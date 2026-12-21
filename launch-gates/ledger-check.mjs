#!/usr/bin/env node
// V20.1 s19 evidence ledger check (deterministic, read-only). Ledger beside the launch manifest — the manifest stays the launch authority.
// Fails when: a COMPLETE/E2E_VERIFIED/RUNTIME_VERIFIED/DEPLOYED_TEST row lacks the matching evidence fields; a SHA is not an ancestor of the
// repo's current main for CI_VERIFIED+ rows; the manifest says PASS while the ledger is below E2E_VERIFIED for that gate.
// Usage: node launch-gates/ledger-check.mjs [--ledger _docs/launch-gates/v20-1-evidence-ledger.json] [--manifest launch-gates/launch-manifest.json] [--json]
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const json = process.argv.includes('--json');
export const STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'IMPLEMENTED', 'MERGED', 'CI_VERIFIED', 'DEPLOYED_TEST', 'RUNTIME_VERIFIED', 'E2E_VERIFIED', 'BLOCKED', 'FAILED', 'COMPLETE'];
const RANK = Object.fromEntries(STATUSES.map((s, i) => [s, i]));
const needsDeploy = new Set(['DEPLOYED_TEST', 'RUNTIME_VERIFIED', 'E2E_VERIFIED', 'COMPLETE']);
const needsCi = new Set(['CI_VERIFIED', 'DEPLOYED_TEST', 'RUNTIME_VERIFIED', 'E2E_VERIFIED', 'COMPLETE']);
export function check(ledger, manifest, ancestor) {
  const errs = []; const rows = ledger.rows ?? []; const gateIds = new Set();
  let shasChecked = 0, missing = 0;
  for (const r of rows) {
    if (!STATUSES.includes(r.status)) { errs.push(`${r.id}: bad status ${r.status}`); continue; }
    gateIds.add(r.gate ?? r.id);
    const has = (f) => r[f] !== undefined && r[f] !== null && String(r[f]).length > 0;
    let miss = false;
    if (needsCi.has(r.status)) { if (!has('commitSha') || !has('pr') || !has('ciRun')) { errs.push(`${r.id}: ${r.status} requires commitSha, pr, ciRun`); miss = true; } }
    if (needsDeploy.has(r.status)) { if (!has('deployEvidence') || !has('verifiedAt')) { errs.push(`${r.id}: ${r.status} requires deployEvidence and verifiedAt`); miss = true; } }
    if (has('commitSha') && needsCi.has(r.status) && ancestor) { shasChecked++; if (!ancestor(r.repo, r.commitSha)) errs.push(`${r.id}: ${r.commitSha} is not an ancestor of ${r.repo} main`); }
    if (miss) missing++;
  }
  for (const g of manifest.gates ?? []) if (g.status === 'PASS' && RANK[(rows.find((r) => (r.gate ?? r.id) === g.id)?.status ?? 'NOT_STARTED')] < RANK.E2E_VERIFIED) errs.push(`${g.id}: manifest PASS but ledger is below E2E_VERIFIED`);
  return { errs, denominator: { rows: rows.length, gates: gateIds.size, repos: new Set(rows.map((r) => r.repo).filter(Boolean)).size, shasChecked, rowsMissingEvidence: missing } };
}
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const ledger = JSON.parse(readFileSync(resolve(ROOT, arg('--ledger', '_docs/launch-gates/v20-1-evidence-ledger.json')), 'utf8'));
  const manifest = JSON.parse(readFileSync(resolve(ROOT, arg('--manifest', 'launch-gates/launch-manifest.json')), 'utf8'));
  const ancestor = (repo, sha) => { if (!repo || !existsSync(join(ROOT, '..', repo))) return false; try { execFileSync('git', ['-C', join(ROOT, '..', repo), 'merge-base', '--is-ancestor', sha, 'origin/main'], { stdio: 'ignore' }); return true; } catch { return false; } };
  const res = check(ledger, manifest, ancestor);
  if (json) console.log(JSON.stringify(res, null, 2)); else { for (const e of res.errs) console.log('FAIL ' + e); console.log(`rows ${res.denominator.rows} gates ${res.denominator.gates} repos ${res.denominator.repos} shas checked ${res.denominator.shasChecked} rows missing evidence ${res.denominator.rowsMissingEvidence} -> ${res.errs.length ? 'FAIL' : 'PASS'}`); }
  process.exitCode = res.errs.length ? 1 : 0;
}
