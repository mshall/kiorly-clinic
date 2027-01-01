// D7b (red-first): the direct-push classifier result must enter the C14 record, and the record must FAIL (not read zero)
// when the classifier was not run or its inputs are not the candidate. Fixture tests only; no live run.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as M from './ci-gate-inventory.mjs';
import { buildBaseline } from './c14-direct-push-classifier.mjs';
import { validateRecord } from './ah-c2-evidence-record.mjs';

const NOW = new Date('2026-12-27T20:00:00Z');
const COLLECTED = '2026-12-27T19:00:00Z';
const SHA = (c) => c.repeat(40);
const HEAD = { clinic: SHA('a'), marketplace: SHA('b'), 'provider-services': SHA('c'), 'backend-components': SHA('d') };
const HS = { clinic: SHA('7'), marketplace: SHA('8'), 'provider-services': SHA('9'), 'backend-components': SHA('6') };
const DECL_HS = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { historicalStart: HS[k] }])) };
const CS = (r, o, opt = {}) => M.classifierSection(r, o, { declared: DECL_HS, ...opt });
const HIST = { original: { count: 0, byRepo: Object.fromEntries(M.REPO_KEYS.map((k) => [k, 0])) }, classes: { byRepo: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { A: 0, B: 0, C: 0, NONE: 0 }])) }, reconciled: { direct_push_B_plus_C: 0, B_or_C_unverified: 0, met: true }, verify: [] };
const APP = 15368;
const clone = (o) => JSON.parse(JSON.stringify(o));

function world() {
  const declared = {
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: APP, exclusions: [], acceptedDirectPushes: [], historicalStart: HS[k] }])),
    negativeControls: M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: `d ${k}`, workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })),
  };
  const observed = {
    collectedAtUtc: COLLECTED, source: 'collect',
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { sha: HEAD[k], startCommit: HS[k], complete: true, checkRuns: [{ name: 'ci-required', conclusion: 'success', headSha: HEAD[k], appId: APP }], exclusions: [], commits: [] }])),
    negativeControlRuns: M.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: 100 + i, headSha: HEAD[k], conclusion: 'failure', workflow: 'nc.yml', event: 'workflow_dispatch', failedJobs: ['ci-required'] })),
  };
  return { declared, observed };
}
// a report shaped like c14-direct-push-classifier main() output, prospective window empty unless `rows` given
function report({ heads = HEAD, start = HS, violations = [], per = {} } = {}) {
  const baseline = buildBaseline(heads);
  const refs = Object.fromEntries(M.REPO_KEYS.map((k) => [k, { candidate: heads[k], start: start[k], current: heads[k] }]));
  const p = Object.fromEntries(M.REPO_KEYS.map((k) => [k, { commits: 0, direct: 0, A: 0, B: 0, C: 0, NONE: 0, originalRuleCount: 0, ...(per[k] ?? {}) }]));
  return clone({ generatedBy: 'c14-direct-push-classifier/0.1.0', baseline, meta: { refs }, historical: HIST, prospective: { baselineId: baseline.baselineId, heads, per: p, prospective_unauthorized_direct_code_pushes: violations.length, threshold: 0, met: violations.length === 0, violations, dispositionedB: [], classA_visible: 0, classA: [] } });
}
const viol = (repo, sha, cls, topPath) => ({ repo, sha, cls, topRule: 'B_X', topPath, subject: 'SECRET SUBJECT' });
const measure = (w, classifier, extra = {}) => M.measure({ declared: w.declared, observed: w.observed, now: NOW, environment: 'LOCAL', classifier, ...extra });

test('D7b-1: classifier per-class counts and B/C shas with paths enter the record; no subject text', () => {
  const w = world();
  const v = [viol('clinic', SHA('1'), 'B', 'scripts/x.mjs'), viol('marketplace', SHA('2'), 'C', '.github/workflows/a.yml')];
  const r = measure(w, CS(report({ violations: v, per: { clinic: { direct: 1, B: 1 }, marketplace: { direct: 1, C: 1 } } }), w.observed));
  assert.equal(r.evidence.measured.direct_push_class_b, 1);
  assert.equal(r.evidence.measured.direct_push_class_c, 1);
  assert.equal(r.evidence.measured.direct_push_class_a, 0);
  assert.match(r.evidence.notes, new RegExp(`clinic:${SHA('1')}:B:scripts/x.mjs`));
  assert.match(r.evidence.notes, new RegExp(`marketplace:${SHA('2')}:C:\\.github/workflows/a.yml`));
  assert.ok(!/SECRET SUBJECT/.test(JSON.stringify(r.evidence)));
});
test('D7b-2: unauthorised B/C push is counted in new_direct_code_pushes, so the record is not zero', () => {
  const w = world();
  const r = measure(w, CS(report({ violations: [viol('clinic', SHA('1'), 'B', 'a.mjs')], per: { clinic: { direct: 1, B: 1 } } }), w.observed));
  assert.equal(r.evidence.measured.new_direct_code_pushes, 1); assert.equal(r.ok, false);
  assert.notEqual(r.evidence.expected, r.evidence.actual);
});
test('D7b-3: a B/C sha the collector also found is not double counted', () => {
  const w = world(); w.observed.repos.clinic.commits = [{ sha: SHA('1'), prNumbers: [], paths: ['a.mjs'] }];
  const r = measure(w, CS(report({ violations: [viol('clinic', SHA('1'), 'B', 'a.mjs')], per: { clinic: { direct: 1, B: 1 } } }), w.observed));
  assert.equal(r.evidence.measured.new_direct_code_pushes, 1);
});
test('D7b-4: clean classifier report keeps the record at zero and the registrable record passes the schema', () => {
  const w = world(); const r = measure(w, CS(report(), w.observed), { requireClassifier: true });
  assert.equal(r.ok, true);
  const rec = M.toRegistrableRecord(r.evidence);
  assert.ok(!validateRecord(rec).some((e) => /unknown key/.test(e)), validateRecord(rec).join(';'));
  assert.ok(/classifier/.test(rec.notes) && /baseline/.test(rec.notes));
});
test('D7b-5: classifier not run: requireClassifier refuses (no zero)', () => {
  const w = world();
  assert.throws(() => measure(w, undefined, { requireClassifier: true }), M.IncompleteData);
});
test('D7b-6: classifier input not equal to candidate refuses', () => {
  const w = world();
  const other = { ...HEAD, clinic: SHA('e') };
  assert.throws(() => CS(report({ heads: other }), w.observed), M.IncompleteData); // baseline heads differ from the candidate
  assert.throws(() => CS(report({ start: { ...HS, clinic: SHA('0') } }), w.observed), /historical start/); // classifier start is not the declared pin
  const w2 = world(); w2.observed.repos.marketplace.startCommit = SHA('0'); // collector start is not the declared pin
  assert.throws(() => CS(report(), w2.observed), /historical start/);
});
test('D7b-7: tampered or malformed report refuses', () => {
  const w = world();
  const bad = [];
  let r = report(); r.baseline.baselineId = 'f'.repeat(64); bad.push(r);
  r = report({ violations: [viol('clinic', SHA('1'), 'B', 'a')] }); r.prospective.prospective_unauthorized_direct_code_pushes = 0; bad.push(r);
  r = report(); r.generatedBy = 'other/1'; bad.push(r);
  r = report(); delete r.prospective.per.clinic; bad.push(r);
  bad.push(null, [], {});
  for (const b of bad) assert.throws(() => CS(clone(b), w.observed), M.IncompleteData);
});
test('D7b-8: CLI: --registrable-out without --classifier-report exits 3 and writes nothing; with a good report it passes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd7b-')); const w = (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const { declared, observed } = world(); const base = ['--declared', w('d.json', declared), '--input', w('o.json', observed), '--now', '2026-12-27T20:00:00Z'];
  const errs = console.error; console.error = () => {};
  try {
    const reg = path.join(dir, 'rec.json');
    assert.equal(await M.main([...base, '--out', path.join(dir, 'e.json'), '--registrable-out', reg], { out: () => {} }), 3);
    assert.ok(!fs.existsSync(reg));
    assert.equal(await M.main([...base, '--out', path.join(dir, 'e.json'), '--registrable-out', reg, '--classifier-report', w('c.json', report())], { out: () => {} }), 0);
    const rec = JSON.parse(fs.readFileSync(reg, 'utf8')); assert.ok('direct_push_class_b' in rec.measured);
    assert.equal(await M.main([...base, '--out', path.join(dir, 'e2.json'), '--classifier-report', w('c2.json', report({ start: { ...HS, clinic: SHA('0') } }))], { out: () => {} }), 3);
  } finally { console.error = errs; }
});
