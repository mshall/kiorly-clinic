import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from './ci-gate-inventory.mjs';
import { evaluateRow, sha256Hex } from './ah-c2-verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const NOW = new Date('2026-12-27T20:00:00Z');
const SHA = (c) => c.repeat(40);
const HEAD = { clinic: SHA('a'), marketplace: SHA('b'), 'provider-services': SHA('c'), 'backend-components': SHA('d') };

const clone = (o) => JSON.parse(JSON.stringify(o));
function good() {
  const declared = {
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, {
      requiredChecks: ['ci-required'],
      exclusions: [{ id: 'ci.yml#two-service:continue-on-error', exitCondition: 'remove when two-service is stable' }],
      acceptedDirectPushes: [{ sha: SHA('9'), ruling: 'coordinator ruling R1' }],
    }])),
    negativeControls: [{ id: 'nc-missing-required', repo: 'clinic', command: 'dispatch nc-missing-required' }, { id: 'nc-bad-head', repo: 'marketplace', command: 'dispatch nc-bad-head' }],
  };
  const observed = {
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, {
      sha: HEAD[k], startCommit: SHA('0'), complete: true,
      checkRuns: [{ name: 'ci-required', conclusion: 'success', headSha: HEAD[k] }],
      exclusions: [{ id: 'ci.yml#two-service:continue-on-error', kind: 'continue-on-error' }],
      commits: [
        { sha: SHA('1'), prNumbers: [12], paths: ['src/a.ts'] },
        { sha: SHA('2'), prNumbers: [], paths: ['_docs/x.md', 'README.md'] },
        { sha: SHA('9'), prNumbers: [], paths: ['src/accepted.ts'] },
      ],
    }])),
    negativeControlRuns: [
      { id: 'nc-missing-required', repo: 'clinic', runId: 11, headSha: HEAD.clinic, conclusion: 'failure' },
      { id: 'nc-bad-head', repo: 'marketplace', runId: 12, headSha: HEAD.marketplace, conclusion: 'failure' },
    ],
  };
  return { declared, observed };
}
const metrics = (d, o) => M.measure({ declared: d, observed: o, now: NOW }).evidence.measured;

test('green input measures four zeros and ok', () => {
  const { declared, observed } = good();
  const r = M.measure({ declared, observed, now: NOW });
  assert.equal(r.ok, true);
  assert.deepEqual(r.evidence.measured, { required_checks_failing: 0, undeclared_exclusions: 0, new_direct_code_pushes: 0, negative_controls_not_red: 0 });
  assert.equal(r.evidence.criterion, 14); assert.equal(r.evidence.kind, 'MEASURED'); assert.equal(r.evidence.skipped, 0);
  assert.equal(r.evidence.expected, r.evidence.actual);
  assert.deepEqual(r.evidence.shaSet, HEAD);
  assert.equal(r.evidence.executedAtUtc, '2026-12-27T20:00:00Z'); assert.equal(r.evidence.validUntilUtc, '2026-12-30T20:00:00Z');
});

const MUT = [
  ['missing required check', (d, o) => { o.repos.clinic.checkRuns = []; }, 'required_checks_failing'],
  ['required check failing', (d, o) => { o.repos.marketplace.checkRuns[0].conclusion = 'failure'; }, 'required_checks_failing'],
  ['required check skipped', (d, o) => { o.repos['provider-services'].checkRuns[0].conclusion = 'skipped'; }, 'required_checks_failing'],
  ['required check on another head', (d, o) => { o.repos['backend-components'].checkRuns[0].headSha = SHA('e'); }, 'required_checks_failing'],
  ['undeclared continue-on-error', (d, o) => { o.repos.clinic.exclusions.push({ id: 'ci.yml#lint:continue-on-error', kind: 'continue-on-error' }); }, 'undeclared_exclusions'],
  ['declared exclusion without exit condition', (d) => { delete d.repos.clinic.exclusions[0].exitCondition; }, 'undeclared_exclusions'],
  ['direct code push', (d, o) => { o.repos.marketplace.commits.push({ sha: SHA('3'), prNumbers: [], paths: ['apps/api/x.ts'] }); }, 'new_direct_code_pushes'],
  ['negative control stays green', (d, o) => { o.negativeControlRuns[0].conclusion = 'success'; }, 'negative_controls_not_red'],
  ['negative control not run', (d, o) => { o.negativeControlRuns.pop(); }, 'negative_controls_not_red'],
  ['negative control on a stale head', (d, o) => { o.negativeControlRuns[1].headSha = SHA('e'); }, 'negative_controls_not_red'],
];
for (const [name, mutate, metric] of MUT) {
  test(`red: ${name} raises ${metric} and expected differs from actual`, () => {
    const { declared, observed } = good(); mutate(declared, observed);
    const r = M.measure({ declared, observed, now: NOW });
    assert.equal(r.ok, false);
    assert.ok(r.evidence.measured[metric] > 0, metric);
    assert.notEqual(r.evidence.expected, r.evidence.actual);
    assert.ok(r.evidence.findings && Object.values(r.evidence.findings).some((a) => a.length > 0));
  });
}

test('a direct push with an accepted ruling is not counted, a docs-only one is not counted', () => {
  const { declared, observed } = good();
  assert.equal(metrics(declared, observed).new_direct_code_pushes, 0);
  declared.repos.clinic.acceptedDirectPushes = [];
  assert.equal(metrics(declared, observed).new_direct_code_pushes, 1);
});

test('fail closed: incomplete data never yields evidence', () => {
  for (const mutate of [(d, o) => { o.repos.clinic.complete = false; }, (d, o) => { delete o.repos.marketplace; }, (d, o) => { delete o.negativeControlRuns; }, (d, o) => { o.repos.clinic.sha = 'abc'; }, (d, o) => { d.repos.clinic.acceptedDirectPushes = [{ sha: SHA('9') }]; }]) {
    const { declared, observed } = good(); mutate(declared, observed);
    assert.throws(() => M.measure({ declared, observed, now: NOW }), M.IncompleteData);
  }
  assert.throws(() => M.measure({ ...good(), now: 'not a date' }), M.IncompleteData);
});

test('green evidence satisfies the real evaluator row 14 (and tampering does not)', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
  const row = clone(manifest.rows.find((r) => r.id === 14));
  const run = (evidence) => {
    const raw = Buffer.from(JSON.stringify(evidence));
    row.evidence = [{ file: 'evidence/c14.json', sha256: sha256Hex(raw) }];
    row.blocker = null; row.verifiers = []; // independence and reviews are out of scope: only the evidence reasons are checked
    const candidate = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { sha: HEAD[k] }])) };
    const out = evaluateRow(row, { candidate, policy: manifest.policy, now: NOW, readEvidence: () => raw, reviews: [], remoteHeads: HEAD });
    return out.reasons.map((x) => x.code).filter((c) => !['NO_VERIFIER'].includes(c));
  };
  const { declared, observed } = good();
  assert.deepEqual(run(M.measure({ declared, observed, now: NOW }).evidence), []);
  observed.repos.clinic.checkRuns = [];
  assert.ok(run(M.measure({ declared, observed, now: NOW }).evidence).includes('THRESHOLD_NOT_MET'));
});

test('scanWorkflowExclusions finds continue-on-error and pull_request-only jobs', () => {
  const yml = ['name: ci', 'on: [push]', 'jobs:', '  lint:', '    runs-on: x', '    continue-on-error: true', '  oa:', "    if: github.event_name == 'pull_request'", '  ok:', "    if: github.event_name == 'pull_request' || github.ref == 'main'", '    steps: []'].join('\n');
  assert.deepEqual(M.scanWorkflowExclusions('ci.yml', yml).map((e) => e.id), ['ci.yml#lint:continue-on-error', 'ci.yml#oa:pull_request-only']);
  assert.deepEqual(M.scanWorkflowExclusions('ci.yml', 'name: x\nenv:\n  continue-on-error: true\n'), []);
});

// fake gh/git runner: no network
function fakeRun(over = {}) {
  return (cmd, args) => {
    const a = args.join(' ');
    if (over.fail && over.fail(a)) throw new Error('rate limited');
    if (a.includes('/check-runs')) return `{"name":"ci-required","conclusion":"success","headSha":"${a.match(/commits\/([0-9a-f]{40})/)[1]}"}\n`;
    if (a.includes('contents/.github/workflows?ref')) return 'ci.yml\n';
    if (a.includes('contents/.github/workflows/ci.yml')) return 'jobs:\n  x:\n    continue-on-error: true\n';
    if (a.includes('/compare/')) return `${SHA('1')}\n${SHA('2')}\n`;
    if (a.includes('graphql')) return JSON.stringify({ data: { repository: { c0: { associatedPullRequests: { nodes: [{ number: 5 }] } }, c1: { associatedPullRequests: { nodes: [] } } } } });
    if (a.includes(`commits/${SHA('2')}`)) return '["_docs/a.md"]';
    if (a.includes('/actions/runs/')) return '{"headSha":"' + HEAD.clinic + '","conclusion":"failure"}';
    throw new Error(`unexpected call ${cmd} ${a}`);
  };
}
test('collect uses only the injected runner and marks data complete', () => {
  const o = M.collect({ heads: HEAD, starts: Object.fromEntries(M.REPO_KEYS.map((k) => [k, SHA('0')])), controls: [{ id: 'nc', repo: 'clinic', runId: 77 }] }, fakeRun());
  assert.equal(o.repos.clinic.complete, true);
  assert.deepEqual(o.repos.clinic.exclusions.map((e) => e.id), ['ci.yml#x:continue-on-error']);
  assert.deepEqual(o.repos.clinic.commits.map((c) => [c.prNumbers.length, c.paths.length]), [[1, 0], [0, 1]]);
  assert.deepEqual(o.negativeControlRuns, [{ id: 'nc', repo: 'clinic', runId: 77, headSha: HEAD.clinic, conclusion: 'failure' }]);
});

test('CLI: gh failure emits no evidence (exit 3); offline input path writes evidence', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-'));
  const w = (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const { declared, observed } = good();
  const decl = w('declared.json', declared);
  const spy = []; const errs = console.error; console.error = () => {};
  try {
    const args = ['--collect', '--declared', decl, '--heads', w('heads.json', HEAD), '--starts', w('starts.json', Object.fromEntries(M.REPO_KEYS.map((k) => [k, SHA('0')]))), '--controls', w('controls.json', [])];
    assert.equal(await M.main(args, { run: fakeRun({ fail: (a) => a.includes('check-runs') && a.includes(SHA('c')) }), out: (s) => spy.push(s) }), 3);
    assert.equal(spy.length, 0);
    const out = path.join(dir, 'e.json');
    assert.equal(await M.main(['--declared', decl, '--input', w('observed.json', observed), '--now', '2026-12-27T20:00:00Z', '--out', out], { run: () => { throw new Error('no network'); }, out: () => {} }), 0);
    assert.equal(JSON.parse(fs.readFileSync(out, 'utf8')).criterion, 14);
    observed.repos.clinic.checkRuns = [];
    assert.equal(await M.main(['--declared', decl, '--input', w('o2.json', observed), '--out', path.join(dir, 'e2.json')], { run: null, out: () => {} }), 1);
    assert.equal(await M.main([], {}), 2);
  } finally { console.error = errs; }
});

test('source has no network client, no writes outside --out, and never edits declared data', () => {
  const code = fs.readFileSync(path.join(here, 'ci-gate-inventory.mjs'), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/fetch\(|https?\.request|require\('net'\)/.test(code));
  assert.equal((code.match(/writeFileSync/g) ?? []).length, 2); // import + the single --out write
});
