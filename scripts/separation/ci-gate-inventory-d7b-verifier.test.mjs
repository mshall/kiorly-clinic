// D7b review fix (red-first): the VERIFIER side must also refuse a C14 record without the classifier result, and the
// classifier report's own counts must agree with its lists (ok is derived from counts, never trusted).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from './ci-gate-inventory.mjs';
import { buildBaseline } from './c14-direct-push-classifier.mjs';
import { validateRecord } from './ah-c2-evidence-record.mjs';
import { c14ClassifierErrors } from './c14-classifier-evidence.mjs';

const SHA = (c) => c.repeat(40);
const HEAD = { clinic: SHA('a'), marketplace: SHA('b'), 'provider-services': SHA('c'), 'backend-components': SHA('d') };
const HS = { clinic: SHA('7'), marketplace: SHA('8'), 'provider-services': SHA('9'), 'backend-components': SHA('6') };
const DECL_HS = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { historicalStart: HS[k] }])) };
const CS = (r, o, opt = {}) => M.classifierSection(r, o, { declared: DECL_HS, ...opt });
const HIST = { original: { count: 0, byRepo: Object.fromEntries(M.REPO_KEYS.map((k) => [k, 0])) }, classes: { byRepo: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { A: 0, B: 0, C: 0, NONE: 0 }])) }, reconciled: { direct_push_B_plus_C: 0, B_or_C_unverified: 0, met: true }, verify: [] };
const APP = 15368;
const clone = (o) => JSON.parse(JSON.stringify(o));
function world() {
  const declared = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: APP, exclusions: [], acceptedDirectPushes: [] }])),
    negativeControls: M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: `d ${k}`, workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })) };
  const observed = { collectedAtUtc: '2026-12-27T19:00:00Z', source: 'collect',
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { sha: HEAD[k], startCommit: HS[k], complete: true, checkRuns: [{ name: 'ci-required', conclusion: 'success', headSha: HEAD[k], appId: APP }], exclusions: [], commits: [] }])),
    negativeControlRuns: M.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: 100 + i, headSha: HEAD[k], conclusion: 'failure', workflow: 'nc.yml', event: 'workflow_dispatch', failedJobs: ['ci-required'] })) };
  return { declared, observed };
}
function report({ violations = [], dispositionedB = [], per = {} } = {}) {
  const baseline = buildBaseline(HEAD);
  const refs = Object.fromEntries(M.REPO_KEYS.map((k) => [k, { candidate: HEAD[k], start: HS[k], current: HEAD[k] }]));
  const p = Object.fromEntries(M.REPO_KEYS.map((k) => [k, { commits: 0, direct: 0, A: 0, B: 0, C: 0, NONE: 0, originalRuleCount: 0, ...(per[k] ?? {}) }]));
  return clone({ generatedBy: 'c14-direct-push-classifier/0.1.0', baseline, meta: { refs }, historical: HIST, prospective: { baselineId: baseline.baselineId, heads: HEAD, per: p, prospective_unauthorized_direct_code_pushes: violations.length, threshold: 0, met: violations.length === 0, violations, dispositionedB, classA_visible: 0, classA: [] } });
}
const viol = (repo, sha, cls, topPath) => ({ repo, sha, cls, topRule: 'B_X', topPath, subject: 's' });
const rec = (w, rep, hash = 'f'.repeat(64)) => M.toRegistrableRecord(M.measure({ declared: w.declared, observed: w.observed, now: new Date('2026-12-27T20:00:00Z'), environment: 'LOCAL', classifier: CS(rep, w.observed, { reportSha256: hash }), requireClassifier: true }).evidence);

test('V-1 (a): a C14 record with no classifier fields is refused by validateRecord', () => {
  const w = world();
  const { evidence } = M.measure({ declared: w.declared, observed: w.observed, now: new Date('2026-12-27T20:00:00Z'), environment: 'LOCAL' });
  const r = M.toRegistrableRecord(evidence);
  assert.ok(!('direct_push_class_b' in r.measured));
  assert.ok(validateRecord(r).some((e) => /classifier/i.test(e)), validateRecord(r).join(';'));
});
test('V-2 (a): a full classifier record passes; dropping any required field is refused', () => {
  const w = world(); const good = rec(w, report());
  assert.deepEqual(c14ClassifierErrors(good), []); assert.deepEqual(validateRecord(good).filter((e) => /classifier/i.test(e)), []);
  for (const k of ['direct_push_class_a', 'direct_push_class_b', 'direct_push_class_c']) { const b = clone(good); delete b.measured[k]; assert.ok(c14ClassifierErrors(b).length > 0, k); }
  const nn = clone(good); delete nn.notes; assert.ok(c14ClassifierErrors(nn).length > 0);
  for (const [name, re] of [['baseline', /baseline [0-9a-f]{64}/], ['rules', /rules [0-9a-f]{64}/], ['report', /report [0-9a-f]{64}/]]) { const b = clone(good); b.notes = b.notes.replace(re, `${name} n/a`); assert.ok(c14ClassifierErrors(b).length > 0, name); }
});
test('V-3 (a): non-zero B/C count with no listed shas, or counts not equal to list lengths, is refused', () => {
  const w = world();
  const good = rec(w, report({ violations: [viol('clinic', SHA('1'), 'B', 'a.mjs'), viol('marketplace', SHA('2'), 'C', 'b.yml')], per: { clinic: { direct: 1, B: 1 }, marketplace: { direct: 1, C: 1 } } }));
  assert.deepEqual(c14ClassifierErrors(good), []);
  const noList = clone(good); noList.notes = noList.notes.replace(/B\/C \(.*$/, 'B/C (repo:sha:class:path, dispositioned marked): none'); assert.ok(c14ClassifierErrors(noList).length > 0);
  const bump = clone(good); bump.measured.direct_push_class_b = 2; assert.ok(c14ClassifierErrors(bump).length > 0);
  const lower = clone(good); lower.measured.direct_push_class_c = 0; assert.ok(c14ClassifierErrors(lower).length > 0);
  const noPath = clone(good); noPath.notes = noPath.notes.replace(/(clinic:1{40}:B):a\.mjs/, '$1:'); assert.ok(c14ClassifierErrors(noPath).length > 0);
  const hidden = clone(good); hidden.measured.new_direct_code_pushes = 0; assert.ok(c14ClassifierErrors(hidden).length > 0); // undispositioned B/C must be counted as pushes
});
test('V-4 (b): per.B=5 with an empty violation list is refused, not ok=true', () => {
  const w = world();
  assert.throws(() => CS(report({ per: { clinic: { direct: 5, B: 5 } } }), w.observed), /count|list/i);
  assert.throws(() => CS(report({ per: { clinic: { direct: 1, C: 1 } } }), w.observed), M.IncompleteData);
  assert.throws(() => CS(report({ violations: [viol('clinic', SHA('1'), 'B', 'a')], per: { clinic: { direct: 1 } } }), w.observed), M.IncompleteData); // list longer than counts
});
test('V-5 (b): dispositioned B counts toward per.B; cross-repo mismatch refused; ok follows the counts', () => {
  const w = world();
  const okRep = report({ dispositionedB: [viol('clinic', SHA('3'), 'B', 'c')], per: { clinic: { direct: 1, B: 1 } } });
  const s = CS(okRep, w.observed); assert.equal(s.counts.B, 1);
  const r = M.measure({ declared: w.declared, observed: w.observed, now: new Date('2026-12-27T20:00:00Z'), environment: 'LOCAL', classifier: s });
  assert.equal(r.ok, true); assert.equal(r.evidence.measured.new_direct_code_pushes, 0);
  const swapped = report({ violations: [viol('marketplace', SHA('1'), 'B', 'a')], per: { clinic: { direct: 1, B: 1 } } });
  assert.throws(() => CS(swapped, w.observed), M.IncompleteData);
});
test('V-6: tool version bumped (evidence shape changed)', () => { assert.equal(M.TOOL_VERSION, 'ci-gate-inventory/0.4.0'); });
