// C14 corrective integration: (a) the dispositioned prospective row must carry its topPath through the real pipeline
// (evaluateProspective -> classifierSection -> evidence notes -> c14ClassifierErrors); (b) the registration-only class R.
// Every report shape here is produced by the tool's own code, never hand-written with a path the tool would not emit.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from './c14-direct-push-classifier.mjs';
import * as G from './ci-gate-inventory.mjs';
import { c14ClassifierErrors } from './c14-classifier-evidence.mjs';

const SHA = (c) => c.repeat(40);
const HEAD = { clinic: SHA('a'), marketplace: SHA('b'), 'provider-services': SHA('c'), 'backend-components': SHA('d') };
const HS = { clinic: SHA('7'), marketplace: SHA('8'), 'provider-services': SHA('9'), 'backend-components': SHA('6') };
const DECL = { repos: Object.fromEntries(C.REPO_KEYS.map((k) => [k, { historicalStart: HS[k] }])) };
const APP = 15368;
const PATH = '_docs/agent-mailbox/20270102T0216Z-claude-review-worker-q1-to-deepseek-ANSWER-review-x.md';
const HIST = { original: { count: 0, byRepo: Object.fromEntries(C.REPO_KEYS.map((k) => [k, 0])) }, classes: { byRepo: Object.fromEntries(C.REPO_KEYS.map((k) => [k, { A: 0, B: 0, C: 0, NONE: 0 }])) }, reconciled: { direct_push_B_plus_C: 0, B_or_C_unverified: 0, met: true }, verify: [] };
const mkRow = (o) => ({ sha: SHA('1'), direct: true, prNumbers: [], cls: 'B', originalCounted: false, acceptedByDeclared: false, author: { name: 'ann', email: 'ann@x' }, committer: { name: 'ann', email: 'ann@x' }, at: 't', topRule: 'B_MAILBOX_REVIEW_RECORD', topPath: PATH, pathCount: 1, subject: 'docs(mailbox): s', parents: 1, ...o });
const observedWindow = (rows) => ({ repos: Object.fromEntries(C.REPO_KEYS.map((k) => [k, { repo: k, start: HEAD[k], head: HEAD[k], rows: k === 'clinic' ? rows : [] }])) });
function world() {
  const declared = { repos: Object.fromEntries(C.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: APP, exclusions: [], acceptedDirectPushes: [] }])),
    negativeControls: C.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: `d ${k}`, workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })) };
  const observed = { collectedAtUtc: '2026-12-27T19:00:00Z', source: 'collect',
    repos: Object.fromEntries(C.REPO_KEYS.map((k) => [k, { sha: HEAD[k], startCommit: HS[k], complete: true, checkRuns: [{ name: 'ci-required', conclusion: 'success', headSha: HEAD[k], appId: APP }], exclusions: [], commits: [] }])),
    negativeControlRuns: C.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: 100 + i, headSha: HEAD[k], conclusion: 'failure', workflow: 'nc.yml', event: 'workflow_dispatch', failedJobs: ['ci-required'] })) };
  return { declared, observed };
}
/** A full report whose prospective half comes from the REAL evaluateProspective. */
function realReport(rows, dispositions) {
  const baseline = C.buildBaseline(HEAD);
  const prospective = C.evaluateProspective(baseline, observedWindow(rows), dispositions ? { dispositions } : {});
  const refs = Object.fromEntries(C.REPO_KEYS.map((k) => [k, { candidate: HEAD[k], start: HS[k], current: HEAD[k] }]));
  return JSON.parse(JSON.stringify({ generatedBy: C.CLASSIFIER_VERSION, baseline, meta: { refs }, historical: HIST, prospective }));
}
const recordOf = (rep) => { const w = world(); const s = G.classifierSection(rep, w.observed, { declared: DECL, reportSha256: 'f'.repeat(64) }); return G.toRegistrableRecord(G.measure({ declared: w.declared, observed: w.observed, now: new Date('2026-12-27T20:00:00Z'), environment: 'LOCAL', classifier: s, requireClassifier: true }).evidence); };

test('TP-1 (red first): a dispositioned prospective B row keeps its topPath, rule and subject in the report', () => {
  const d = { sha: SHA('1'), verifier: 'reviewer-x', evidence: 'diff read', ruling: 'R' };
  const rep = realReport([mkRow({})], [d]);
  assert.equal(rep.prospective.dispositionedB.length, 1);
  assert.equal(rep.prospective.dispositionedB[0].topPath, PATH);
  assert.equal(rep.prospective.dispositionedB[0].topRule, 'B_MAILBOX_REVIEW_RECORD');
});
test('TP-2 (red first): the evidence notes of a dispositioned B row are accepted by c14ClassifierErrors', () => {
  const d = { sha: SHA('1'), verifier: 'reviewer-x', evidence: 'diff read', ruling: 'R' };
  const rec = recordOf(realReport([mkRow({})], [d]));
  assert.match(rec.notes, new RegExp(`clinic:${SHA('1')}:B:${PATH.replace(/[.]/g, '\\.')}:dispositioned`));
  assert.deepEqual(c14ClassifierErrors(rec), []);
});
test('TP-3: truly malformed entries are still rejected (empty path, bad class, short sha, unknown repo, class C dispositioned)', () => {
  const rec = recordOf(realReport([mkRow({})], [{ sha: SHA('1'), verifier: 'reviewer-x', evidence: 'e', ruling: 'R' }]));
  const base = `clinic:${SHA('1')}:B:${PATH}:dispositioned`;
  for (const bad of [`clinic:${SHA('1')}:B::dispositioned`, `clinic:${SHA('1')}:A:${PATH}:dispositioned`, `clinic:${SHA('1').slice(0, 39)}:B:${PATH}:dispositioned`, `nope:${SHA('1')}:B:${PATH}:dispositioned`, `clinic:${SHA('1')}:C:${PATH}:dispositioned`]) {
    const r = JSON.parse(JSON.stringify(rec)); r.notes = r.notes.replace(base, bad);
    assert.ok(c14ClassifierErrors(r).length > 0, bad);
  }
});
test('TP-4: classifierSection refuses an entry with no path instead of emitting an unregistrable notes line', () => {
  const rep = realReport([mkRow({})], [{ sha: SHA('1'), verifier: 'reviewer-x', evidence: 'e', ruling: 'R' }]);
  delete rep.prospective.dispositionedB[0].topPath;
  assert.throws(() => G.classifierSection(rep, world().observed, { declared: DECL }), /topPath/);
});
