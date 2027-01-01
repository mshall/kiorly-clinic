// C14 two-window strengthening (red-first, fixture tests only; no live run). The record must carry an exact pinned historical start per repo
// (declared.repos.<k>.historicalStart) AND the prospective section bound start == candidate, both verified in the same record.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from './ci-gate-inventory.mjs';
import { buildBaseline } from './c14-direct-push-classifier.mjs';

const SHA = (c) => c.repeat(40);
const HEAD = { clinic: SHA('a'), marketplace: SHA('b'), 'provider-services': SHA('c'), 'backend-components': SHA('d') };
const HS = { clinic: SHA('7'), marketplace: SHA('8'), 'provider-services': SHA('9'), 'backend-components': SHA('6') };
const APP = 15368;
const clone = (o) => JSON.parse(JSON.stringify(o));
const world = () => ({
  declared: { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: APP, exclusions: [], acceptedDirectPushes: [], historicalStart: HS[k] }])) },
  observed: { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { sha: HEAD[k], startCommit: HS[k], complete: true, checkRuns: [], exclusions: [], commits: [] }])) },
});
const hist = ({ unverified = [], original = 2053 } = {}) => ({
  original: { count: original, byRepo: Object.fromEntries(M.REPO_KEYS.map((k) => [k, k === 'clinic' ? original : 0])) },
  classes: { byRepo: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { A: 0, B: unverified.filter((u) => u.repo === k && u.cls === 'B').length, C: unverified.filter((u) => u.repo === k && u.cls === 'C').length, NONE: 0 }])) },
  reconciled: { direct_push_B_plus_C: unverified.length, B_or_C_unverified: unverified.length, met: unverified.length === 0 },
  verify: unverified.map((u) => ({ ...u, disposition: { status: 'UNVERIFIED' } })),
});
function report({ heads = HEAD, start = HS, historical = hist(), violations = [] } = {}) {
  const baseline = buildBaseline(heads);
  const refs = Object.fromEntries(M.REPO_KEYS.map((k) => [k, { candidate: heads[k], start: start[k], current: heads[k] }]));
  const per = Object.fromEntries(M.REPO_KEYS.map((k) => [k, { commits: 0, direct: 0, A: 0, B: 0, C: 0, NONE: 0 }]));
  const r = { generatedBy: 'c14-direct-push-classifier/0.1.0', baseline, meta: { refs }, historical, prospective: { baselineId: baseline.baselineId, heads, per, prospective_unauthorized_direct_code_pushes: violations.length, threshold: 0, met: violations.length === 0, violations, dispositionedB: [], classA_visible: 0, classA: [] } };
  if (historical === null) delete r.historical;
  return clone(r);
}
const cs = (w, rep) => M.classifierSection(rep, w.observed, { declared: w.declared });

test('TW-1: both sections verified in one record; original count 2053 stays visible', () => {
  const w = world(); const s = cs(w, report());
  assert.equal(s.historical.originalCount, 2053);
  assert.deepEqual(s.historical.windowStart, HS);
  assert.equal(s.historical.unverified.length, 0);
  assert.equal(s.counts.direct, 0);
});
test('TW-2 (late start): starts.json == candidate is refused', () => {
  const w = world(); w.observed.repos.clinic.startCommit = HEAD.clinic;
  assert.throws(() => cs(w, report({ start: { ...HS, clinic: HEAD.clinic } })), /historical start/);
});
test('TW-3 (late start): starts.json = any non-declared commit is refused in classifier report and in collector', () => {
  const w = world();
  assert.throws(() => cs(w, report({ start: { ...HS, clinic: SHA('5') } })), /historical start/);
  const w2 = world(); w2.observed.repos.marketplace.startCommit = SHA('5');
  assert.throws(() => cs(w2, report()), /historical start/);
});
test('TW-4 (missing historical start): declared without historicalStart, or not 40 hex, is refused', () => {
  for (const bad of [undefined, 'abc', SHA('G'), 42]) {
    const w = world(); if (bad === undefined) delete w.declared.repos['provider-services'].historicalStart; else w.declared.repos['provider-services'].historicalStart = bad;
    assert.throws(() => cs(w, report()), /historicalStart/);
  }
  assert.throws(() => M.classifierSection(report(), world().observed), /declared/); // no declared at all
});
test('TW-5 (missing historical section): record without or with malformed historical is refused', () => {
  const w = world();
  assert.throws(() => cs(w, report({ historical: null })), /historical/);
  assert.throws(() => cs(w, report({ historical: {} })), /historical/);
  const h = hist(); delete h.original; assert.throws(() => cs(w, report({ historical: h })), /historical/);
  const h2 = hist(); h2.reconciled.B_or_C_unverified = 3; assert.throws(() => cs(w, report({ historical: h2 })), /historical/); // count differs from the verify list
  const h3 = hist(); h3.original.count = 1; assert.throws(() => cs(w, report({ historical: h3 })), /historical/); // byRepo sum differs from the original count
});
test('TW-6 (swapped repos): historical starts of two repos swapped are refused', () => {
  const w = world();
  assert.throws(() => cs(w, report({ start: { ...HS, clinic: HS.marketplace, marketplace: HS.clinic } })), /historical start/);
});
test('TW-7: prospective binding is unchanged: heads must still equal the candidate', () => {
  const w = world(); const other = { ...HEAD, clinic: SHA('e') };
  assert.throws(() => cs(w, report({ heads: other })), M.IncompleteData);
});
test('TW-8: undispositioned historical B/C stay counted: the record is not zero', () => {
  const w = world(); w.declared.negativeControls = M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: 'c', workflow: 'n.yml', event: 'workflow_dispatch', failingJob: 'ci-required' }));
  const s = cs(w, report({ historical: hist({ unverified: [{ repo: 'clinic', sha: SHA('1'), cls: 'B' }, { repo: 'marketplace', sha: SHA('2'), cls: 'C' }] }) }));
  assert.equal(s.historical.unverified.length, 2);
  assert.equal(s.historical.thresholdMet, false);
});
test('TW-9 (late start pinned in declared): declared historicalStart == candidate is refused even when report and collector agree', () => {
  const w = world(); w.declared.repos.clinic.historicalStart = HEAD.clinic; w.observed.repos.clinic.startCommit = HEAD.clinic;
  assert.throws(() => cs(w, report({ start: { ...HS, clinic: HEAD.clinic } })), /equals the candidate/);
});
test('TW-10: undispositioned historical B/C reach measure(): new_direct_code_pushes counts them, ok=false', () => {
  const w = world(); w.declared.negativeControls = M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: 'c', workflow: 'n.yml', event: 'workflow_dispatch', failingJob: 'ci-required' }));
  w.observed.collectedAtUtc = '2026-12-27T19:00:00Z';
  w.observed.repos = Object.fromEntries(M.REPO_KEYS.map((k) => [k, { ...w.observed.repos[k], checkRuns: [{ name: 'ci-required', conclusion: 'success', headSha: HEAD[k], appId: APP }] }]));
  w.observed.negativeControlRuns = M.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: 100 + i, headSha: HEAD[k], conclusion: 'failure', workflow: 'n.yml', event: 'workflow_dispatch', failedJobs: ['ci-required'] }));
  const s = cs(w, report({ historical: hist({ unverified: [{ repo: 'clinic', sha: SHA('1'), cls: 'B' }] }) }));
  const r = M.measure({ declared: w.declared, observed: w.observed, now: new Date('2026-12-27T20:00:00Z'), environment: 'LOCAL', classifier: s });
  assert.equal(r.evidence.measured.new_direct_code_pushes, 1); assert.equal(r.ok, false);
  const clean = M.measure({ declared: w.declared, observed: w.observed, now: new Date('2026-12-27T20:00:00Z'), environment: 'LOCAL', classifier: cs(w, report()) });
  assert.equal(clean.ok, true);
});
test('TW-11 (kills M8): B+C count that differs from the verify list length is refused', () => {
  const w = world(); const h = hist({ unverified: [{ repo: 'clinic', sha: SHA('1'), cls: 'B' }] }); h.reconciled.direct_push_B_plus_C = 0;
  assert.throws(() => cs(w, report({ historical: h })), /B\+C count differs/);
  const h2 = hist(); h2.verify = [{ repo: 'clinic', sha: SHA('1'), cls: 'B', disposition: { status: 'DISPOSITIONED' } }]; // dropped/forged count: B+C says 0 but a list entry exists
  assert.throws(() => cs(w, report({ historical: h2 })), /B\+C count differs/);
});
test('TW-12 (kills M9): malformed verify entries (bad repo, non-40-hex sha, class A) are refused', () => {
  const w = world();
  for (const bad of [{ repo: 'nope', sha: SHA('1'), cls: 'B' }, { repo: 'clinic', sha: 'abc', cls: 'B' }, { repo: 'clinic', sha: SHA('1'), cls: 'A' }, null]) {
    const h = hist({ unverified: [{ repo: 'clinic', sha: SHA('1'), cls: 'B' }] }); h.verify[0] = bad === null ? null : { ...bad, disposition: { status: 'UNVERIFIED' } };
    assert.throws(() => cs(w, report({ historical: h })), /malformed verify entry/);
  }
});
