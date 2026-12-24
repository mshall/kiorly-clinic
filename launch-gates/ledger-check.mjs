#!/usr/bin/env node
// Evidence registry check (V20.1 s19, V20.2 s13). Deterministic and read-only. The registry sits beside the manifest; the manifest stays the authority.
// Fails when: a status is outside the vocabulary; a CI_VERIFIED+ row lacks commitSha/ciRun (and DEPLOYED_TEST+ lacks deployEvidence/verifiedAt);
// a registry row lacks one of the audit fields (release candidate, repo SHAs, runtime versions, contract versions, config and migration
// fingerprints, test results, evidence timestamp, validity, owner); the manifest says PASS while the registry is below E2E_VERIFIED;
// the registry or manifest differs from what tools/derive.mjs re-derives from the facts (a hand-set status); a row is STALE
// against the current observation (repo SHA, contract version or fingerprint changed after the evidence) while it claims CURRENT.
// Usage: node launch-gates/ledger-check.mjs [--ledger f] [--manifest f] [--facts f] [--probes f] [--current facts-now.json] [--json]
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validityOf } from './lib/staleness.mjs';
import { derive, REGISTRY_STATUSES, rank } from './tools/derive.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
export const STATUSES = REGISTRY_STATUSES;
const needsDeploy = new Set(['DEPLOYED_TEST', 'RUNTIME_VERIFIED', 'E2E_VERIFIED', 'COMPLETE']);
const needsCi = new Set(['CI_VERIFIED', 'FIXTURE_TESTED', 'DEPLOYED_TEST', 'RUNTIME_VERIFIED', 'E2E_VERIFIED', 'COMPLETE']);
export const AUDIT_FIELDS = ['releaseCandidate', 'repoShas', 'runtimeVersions', 'contractVersions', 'configFingerprint', 'migrationFingerprint', 'testResults', 'evidenceTimestampUtc', 'evidenceValidity', 'owner'];

export function currentOf(facts) {
  return { heads: Object.fromEntries(Object.entries(facts.repos).map(([r, v]) => [r, v.sha])), fingerprints: facts.fingerprints, contractVersions: facts.contractVersions };
}
export function check(ledger, manifest, ancestor, opts = {}) {
  const errs = []; const rows = ledger.rows ?? []; const gateIds = new Set();
  let shasChecked = 0, missing = 0, stale = 0;
  const now = opts.now ? new Date(opts.now) : new Date();
  for (const r of rows) {
    if (!STATUSES.includes(r.status)) { errs.push(`${r.id}: bad status ${r.status}`); continue; }
    gateIds.add(r.gate ?? r.id);
    if (ledger.schemaVersion >= 2) for (const f of AUDIT_FIELDS) if (!(f in r) || r[f] === undefined) errs.push(`${r.id}: missing audit field ${f}`);
    const has = (f) => r[f] !== undefined && r[f] !== null && String(r[f]).length > 0;
    let miss = false;
    if (needsCi.has(r.status)) { if (!has('commitSha') || !has('ciRun') || (ledger.schemaVersion < 2 && !has('pr'))) { errs.push(`${r.id}: ${r.status} requires commitSha, ciRun${ledger.schemaVersion < 2 ? ', pr' : ''}`); miss = true; } }
    if (needsDeploy.has(r.status)) { if (!has('deployEvidence') || !has('verifiedAt')) { errs.push(`${r.id}: ${r.status} requires deployEvidence and verifiedAt`); miss = true; } }
    if (has('commitSha') && needsCi.has(r.status) && ancestor) { shasChecked++; if (!ancestor(r.repo, r.commitSha)) errs.push(`${r.id}: ${r.commitSha} is not an ancestor of ${r.repo} main`); }
    if (opts.current && r.evidenceTimestampUtc) {
      const v = validityOf(r, opts.current, now, opts.maxAgeHours ?? 72);
      if (v === 'STALE') stale++;
      if (v === 'STALE' && r.evidenceValidity === 'CURRENT') errs.push(`${r.id}: row is STALE against the current observation but the registry says CURRENT (regenerate with collect-facts and derive)`);
    }
    if (miss) missing++;
  }
  const regOf = (id) => rows.find((r) => (r.gate ?? r.id) === id);
  for (const g of manifest.gates ?? []) if (g.status === 'PASS' && rank(regOf(g.id)?.status ?? 'NOT_STARTED') < rank('E2E_VERIFIED')) errs.push(`${g.id}: manifest PASS but registry is below E2E_VERIFIED`);
  if (opts.derived) {
    for (const r of opts.derived.registry.rows) { const have = regOf(r.id); if (!have) errs.push(`${r.id}: derived row missing from registry`); else if (have.status !== r.status) errs.push(`${r.id}: registry status ${have.status} differs from derived ${r.status} (hand-set status)`); }
    for (const g of opts.derived.manifest.gates) { const have = (manifest.gates ?? []).find((x) => x.id === g.id); if (!have || have.status !== g.status) errs.push(`${g.id}: manifest status ${have?.status} differs from derived ${g.status} (hand-set status)`); }
  }
  return { errs, denominator: { rows: rows.length, gates: gateIds.size, repos: new Set(rows.map((r) => r.repo).filter(Boolean)).size, shasChecked, rowsMissingEvidence: missing, rowsStaleAgainstCurrent: stale } };
}
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const read = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
  const ledger = read(arg('--ledger', '_docs/launch-gates/v20-1-evidence-ledger.json'));
  const manifest = read(arg('--manifest', 'launch-gates/launch-manifest.json'));
  const facts = read(arg('--facts', 'launch-gates/evidence/facts.json'));
  const probes = read(arg('--probes', 'launch-gates/gate-probes.json'));
  const currentFile = arg('--current');
  const derived = derive({ facts, probes, prevManifest: manifest });
  const ancestor = (repo, sha) => { if (!repo) return false; const dir = repo === 'kiorly-clinic' ? ROOT : join(ROOT, '..', repo); if (!existsSync(dir)) return true; try { execFileSync('git', ['-C', dir, 'cat-file', '-e', `${sha}^{commit}`], { stdio: 'ignore' }); return true; } catch { return false; } };
  const res = check(ledger, manifest, ancestor, { derived, current: currentFile ? currentOf(read(currentFile)) : null });
  if (process.argv.includes('--json')) console.log(JSON.stringify(res, null, 2)); else { for (const e of res.errs) console.log('FAIL ' + e); console.log(`rows ${res.denominator.rows} gates ${res.denominator.gates} repos ${res.denominator.repos} shas checked ${res.denominator.shasChecked} rows missing evidence ${res.denominator.rowsMissingEvidence} rows stale vs current ${res.denominator.rowsStaleAgainstCurrent} -> ${res.errs.length ? 'FAIL' : 'PASS'}`); }
  process.exitCode = res.errs.length ? 1 : 0;
}
