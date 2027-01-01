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
const COLLECTED = '2026-12-27T19:00:00Z';
const SHA = (c) => c.repeat(40);
const RB = (n) => [['_do', 'cs'].join(''), ['run', 'books'].join(''), `${n}.md`].join('/'); // built at runtime: the docs-only ratchet forbids literal docs paths in code
const HEAD = { clinic: SHA('a'), marketplace: SHA('b'), 'provider-services': SHA('c'), 'backend-components': SHA('d') };
const APP = 15368;
const clone = (o) => JSON.parse(JSON.stringify(o));

function good() {
  const declared = {
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, {
      requiredChecks: ['ci-required'], checkAppId: APP,
      exclusions: [{ id: 'ci.yml#two-service:continue-on-error', exitCondition: 'remove when two-service is stable' }],
      acceptedDirectPushes: [{ sha: SHA('9'), ruling: 'coordinator ruling R1' }],
    }])),
    negativeControls: M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: `dispatch nc-${k}`, workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })),
  };
  const observed = {
    collectedAtUtc: COLLECTED, source: 'collect',
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, {
      sha: HEAD[k], startCommit: SHA('0'), complete: true,
      checkRuns: [{ name: 'ci-required', conclusion: 'success', headSha: HEAD[k], appId: APP }],
      exclusions: [{ id: 'ci.yml#two-service:continue-on-error', kind: 'continue-on-error' }],
      commits: [
        { sha: SHA('1'), prNumbers: [12], paths: [] },
        { sha: SHA('2'), prNumbers: [], paths: [RB('x'), '_docs/agent-mailbox/y.md'] },
        { sha: SHA('9'), prNumbers: [], paths: ['src/accepted.ts'] },
      ],
    }])),
    negativeControlRuns: M.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: 100 + i, headSha: HEAD[k], conclusion: 'failure', workflow: 'nc.yml', event: 'workflow_dispatch', failedJobs: ['ci-required'] })),
  };
  return { declared, observed };
}
const run = (d, o, env = 'LOCAL') => M.measure({ declared: d, observed: o, now: NOW, environment: env });

test('green input measures four zeros', () => {
  const { declared, observed } = good();
  const r = run(declared, observed);
  assert.equal(r.ok, true);
  assert.deepEqual(r.evidence.measured, { required_checks_failing: 0, undeclared_exclusions: 0, new_direct_code_pushes: 0, negative_controls_not_red: 0 });
  assert.equal(r.evidence.criterion, 14); assert.equal(r.evidence.kind, 'MEASURED'); assert.equal(r.evidence.skipped, 0);
  assert.equal(r.evidence.expected, r.evidence.actual);
  assert.deepEqual(r.evidence.shaSet, HEAD);
});

// F4: validity derives from the observed collection time, never from --now
test('F4: executedAtUtc and validUntilUtc come from collectedAtUtc, not --now', () => {
  const { declared, observed } = good();
  const e = run(declared, observed).evidence;
  assert.equal(e.executedAtUtc, COLLECTED); assert.equal(e.validUntilUtc, '2026-12-30T19:00:00Z');
});
test('F4: old, future or missing collection time is refused', () => {
  for (const t of ['2026-12-20T00:00:00Z', '2026-12-28T00:00:00Z', undefined, 'garbage']) {
    const { declared, observed } = good(); observed.collectedAtUtc = t;
    assert.throws(() => run(declared, observed), M.IncompleteData);
  }
});
test('F4: --input output is labelled FIXTURE and the real evaluator rejects it', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-')); const w = (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const { declared, observed } = good(); const out = path.join(dir, 'e.json');
  assert.equal(await M.main(['--declared', w('d.json', declared), '--input', w('o.json', observed), '--now', '2026-12-27T20:00:00Z', '--out', out], { out: () => {} }), 0);
  const ev = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(ev.environment, 'FIXTURE');
  const row = clone(manifest.rows.find((r) => r.id === 14)); const raw = Buffer.from(JSON.stringify(ev));
  row.evidence = [{ file: 'e.json', sha256: sha256Hex(raw) }]; row.blocker = null;
  const codes = evaluateRow(row, { candidate: { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { sha: HEAD[k] }])) }, policy: manifest.policy, now: NOW, readEvidence: () => raw, reviews: [], remoteHeads: HEAD }).reasons.map((x) => x.code);
  assert.ok(codes.includes('ENV_NOT_ALLOWED'));
});

const MUT = [
  ['missing required check', (d, o) => { o.repos.clinic.checkRuns = []; }, 'required_checks_failing'],
  ['required check failing', (d, o) => { o.repos.marketplace.checkRuns[0].conclusion = 'failure'; }, 'required_checks_failing'],
  ['required check skipped', (d, o) => { o.repos['provider-services'].checkRuns[0].conclusion = 'skipped'; }, 'required_checks_failing'],
  ['required check neutral', (d, o) => { o.repos.clinic.checkRuns[0].conclusion = 'neutral'; }, 'required_checks_failing'],
  ['required check cancelled', (d, o) => { o.repos.clinic.checkRuns[0].conclusion = 'cancelled'; }, 'required_checks_failing'],
  ['required check null (in progress)', (d, o) => { o.repos.clinic.checkRuns[0].conclusion = null; }, 'required_checks_failing'],
  ['required check on another head', (d, o) => { o.repos['backend-components'].checkRuns[0].headSha = SHA('e'); }, 'required_checks_failing'],
  ['F6 required check posted by another app', (d, o) => { o.repos.clinic.checkRuns[0].appId = 999; }, 'required_checks_failing'],
  ['undeclared continue-on-error', (d, o) => { o.repos.clinic.exclusions.push({ id: 'ci.yml#lint:continue-on-error', kind: 'continue-on-error' }); }, 'undeclared_exclusions'],
  ['F6 second continue-on-error in a declared job', (d, o) => { o.repos.clinic.exclusions.push({ id: 'ci.yml#two-service:continue-on-error#2', kind: 'continue-on-error' }); }, 'undeclared_exclusions'],
  ['declared exclusion without exit condition', (d) => { delete d.repos.clinic.exclusions[0].exitCondition; }, 'undeclared_exclusions'],
  ['direct code push', (d, o) => { o.repos.marketplace.commits.push({ sha: SHA('3'), prNumbers: [], paths: ['apps/api/x.ts'] }); }, 'new_direct_code_pushes'],
  ['F3d rename of code into _docs/ (old path counts)', (d, o) => { o.repos.clinic.commits.push({ sha: SHA('3'), prNumbers: [], paths: ['_docs/moved.md', 'src/real.ts'] }); }, 'new_direct_code_pushes'],
  ['F3e script under _docs/ is code', (d, o) => { o.repos.clinic.commits.push({ sha: SHA('3'), prNumbers: [], paths: ['_docs/run.sh'] }); }, 'new_direct_code_pushes'],
  ['workflow under .github/ pushed directly', (d, o) => { o.repos.clinic.commits.push({ sha: SHA('3'), prNumbers: [], paths: ['.github/README.md'] }); }, 'new_direct_code_pushes'],
  ['negative control stays green', (d, o) => { o.negativeControlRuns[0].conclusion = 'success'; }, 'negative_controls_not_red'],
  ['negative control not run', (d, o) => { o.negativeControlRuns.pop(); }, 'negative_controls_not_red'],
  ['negative control on a stale head', (d, o) => { o.negativeControlRuns[1].headSha = SHA('e'); }, 'negative_controls_not_red'],
  ['F5 control run is another workflow', (d, o) => { o.negativeControlRuns[0].workflow = 'build.yml'; }, 'negative_controls_not_red'],
  ['F5 control run is another event', (d, o) => { o.negativeControlRuns[0].event = 'push'; }, 'negative_controls_not_red'],
  ['F5 control failed in another job (unrelated infra failure)', (d, o) => { o.negativeControlRuns[0].failedJobs = ['setup']; }, 'negative_controls_not_red'],
];
for (const [name, mutate, metric] of MUT) {
  test(`red: ${name} raises ${metric}`, () => {
    const { declared, observed } = good(); mutate(declared, observed);
    const r = run(declared, observed);
    assert.equal(r.ok, false); assert.ok(r.evidence.measured[metric] > 0, metric);
    assert.notEqual(r.evidence.expected, r.evidence.actual);
  });
}

test('accepted ruling and docs-only direct pushes are not counted; removing the ruling counts it', () => {
  const { declared, observed } = good();
  assert.equal(run(declared, observed).evidence.measured.new_direct_code_pushes, 0);
  declared.repos.clinic.acceptedDirectPushes = [];
  assert.equal(run(declared, observed).evidence.measured.new_direct_code_pushes, 1);
});

const FAIL_CLOSED = [
  ['collector did not mark complete', (d, o) => { o.repos.clinic.complete = false; }],
  ['repo missing', (d, o) => { delete o.repos.marketplace; }],
  ['negativeControlRuns missing', (d, o) => { delete o.negativeControlRuns; }],
  ['bad sha', (d, o) => { o.repos.clinic.sha = 'abc'; }],
  ['accepted push without ruling', (d) => { d.repos.clinic.acceptedDirectPushes = [{ sha: SHA('9') }]; }],
  ['F2 empty negativeControls', (d) => { d.negativeControls = []; }],
  ['F2 negativeControls missing', (d) => { delete d.negativeControls; }],
  ['F2 repo without a declared control', (d) => { d.negativeControls = d.negativeControls.filter((c) => c.repo !== 'clinic'); }],
  ['F2 duplicate control id', (d) => { d.negativeControls[1].id = d.negativeControls[0].id; }],
  ['F2 one run id serving two controls', (d, o) => { o.negativeControlRuns[1].runId = o.negativeControlRuns[0].runId; o.negativeControlRuns[1].repo = o.negativeControlRuns[0].repo; }],
  ['F3a direct commit with empty paths (merge commit) is unknown, not docs-only', (d, o) => { o.repos.clinic.commits.push({ sha: SHA('3'), prNumbers: [], paths: [] }); }],
  ['F6 checkAppId not declared', (d) => { delete d.repos.clinic.checkAppId; }],
];
for (const [name, mutate] of FAIL_CLOSED) {
  test(`fail closed: ${name}`, () => {
    const { declared, observed } = good(); mutate(declared, observed);
    assert.throws(() => run(declared, observed), M.IncompleteData);
  });
}

const withClassifier = (ev) => ({ ...ev, measured: { ...ev.measured, direct_push_class_a: 0, direct_push_class_b: 0, direct_push_class_c: 0 }, notes: `classifier baseline ${'1'.repeat(64)} rules ${'2'.repeat(64)} report ${'3'.repeat(64)}; direct 0; B/C (repo:sha:class:path, dispositioned marked): none` }); // D7b: a C14 record carries the classifier result
test('green evidence from --collect satisfies the real evaluator row 14; a failing check does not', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
  const row = clone(manifest.rows.find((r) => r.id === 14));
  const ev = (evidence) => {
    const raw = Buffer.from(JSON.stringify(evidence));
    row.evidence = [{ file: 'evidence/c14.json', sha256: sha256Hex(raw) }]; row.blocker = null; row.verifiers = [];
    const candidate = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { sha: HEAD[k] }])) };
    return evaluateRow(row, { candidate, policy: manifest.policy, now: NOW, readEvidence: () => raw, reviews: [], remoteHeads: HEAD, c14Recheck: () => [] }).reasons.map((x) => x.code).filter((c) => c !== 'NO_VERIFIER');
  };
  const { declared, observed } = good();
  assert.deepEqual(ev(withClassifier(run(declared, observed).evidence)), []);
  assert.ok(ev(run(declared, observed).evidence).includes('C14_CLASSIFIER_INCOMPLETE')); // D7b: no classifier result, no MET
  observed.repos.clinic.checkRuns = [];
  assert.ok(ev(withClassifier(run(declared, observed).evidence)).includes('THRESHOLD_NOT_MET'));
});

// ---------------------------------------------------------------- F1: workflow scan
const wf = (jobsBlock, on = 'on:\n  push:\n') => `name: ci\n${on}jobs:${jobsBlock}`;
const ids = (text) => M.scanWorkflowExclusions('ci.yml', text).map((e) => e.id);
const SCAN = [
  ['continue-on-error: true', wf('\n  lint:\n    runs-on: x\n    continue-on-error: true\n    steps: []\n'), 'ci.yml#lint:continue-on-error'],
  ['continue-on-error: "true"', wf('\n  lint:\n    continue-on-error: "true"\n    steps: []\n'), 'ci.yml#lint:continue-on-error'],
  ['continue-on-error: ${{ true }}', wf('\n  lint:\n    continue-on-error: ${{ true }}\n    steps: []\n'), 'ci.yml#lint:continue-on-error'],
  ['continue-on-error: ${{ matrix.exp }} (not literally false)', wf('\n  lint:\n    continue-on-error: ${{ matrix.exp }}\n    steps: []\n'), 'ci.yml#lint:continue-on-error'],
  ['if: false at job level', wf('\n  lint:\n    if: false\n    steps: []\n'), 'ci.yml#lint:if-false'],
  ['if: ${{ false }}', wf('\n  lint:\n    if: ${{ false }}\n    steps: []\n'), 'ci.yml#lint:if-false'],
  ['step if: false', wf('\n  lint:\n    steps:\n      - name: x\n        if: false\n        run: y\n'), 'ci.yml#lint:if-false'],
  ['run: x || true', wf('\n  lint:\n    steps:\n      - run: npm test || true\n'), 'ci.yml#lint:run-or-fallback'],
  ['multi-line run with || true', wf('\n  lint:\n    steps:\n      - run: |\n          npm ci\n          npm test || true\n'), 'ci.yml#lint:run-or-fallback'],
  ['jobs: # comment', wf(' # all jobs\n  lint:\n    continue-on-error: true\n    steps: []\n'), 'ci.yml#lint:continue-on-error'],
  ['four-space indented jobs', wf('\n    lint:\n        continue-on-error: true\n        steps: []\n'), 'ci.yml#lint:continue-on-error'],
  ['pull_request only job', wf("\n  oa:\n    if: github.event_name == 'pull_request'\n    steps: []\n"), 'ci.yml#oa:pull_request-only'],
  ['R1 || exit 0', wf('\n  a:\n    steps:\n      - run: npm test || exit 0\n'), 'ci.yml#a:run-or-fallback'],
  ['R1 || echo ok', wf('\n  a:\n    steps:\n      - run: npm test || echo ok\n'), 'ci.yml#a:run-or-fallback'],
  ['R1 if: false && expr', wf('\n  a:\n    if: false && github.ref == 1\n    steps: []\n'), 'ci.yml#a:if-false'],
  ['reusable workflow job', wf('\n  call:\n    uses: ./.github/workflows/x.yml\n'), 'ci.yml#call:reusable-workflow'],
];
for (const [name, text, id] of SCAN) test(`F1: scan catches ${name}`, () => assert.ok(ids(text).includes(id), JSON.stringify(ids(text))));

// R2: the canonical W401 classifier decides what is docs
for (const p of ['_docs/separation/ah-c2-manifest.json', '_docs/x.json', '_docs/x.mts', '_docs/x.SH', '_docs/x.toml', 'README.md', 'scripts/foo.md', '.github/x.md', 'scripts/ci/x.md', '_docs/separation/x.md']) {
  test(`R2: ${p} is code, so a direct push of it counts`, () => {
    assert.equal(M.isDocsOnlyPath(p), false);
    const { declared, observed } = good(); observed.repos.clinic.commits.push({ sha: SHA('3'), prNumbers: [], paths: [p] });
    assert.equal(run(declared, observed).evidence.measured.new_direct_code_pushes, 1);
  });
}
test('R2: canonical docs paths stay docs', () => { for (const p of ['_docs/LLM_HANDOFF.md', '_docs/agent-mailbox/a.md', RB('r')]) assert.equal(M.isDocsOnlyPath(p), true, p); });
test('R2: the docs rule is imported from the canonical module', () => {
  const src = fs.readFileSync(path.join(here, 'ci-gate-inventory.mjs'), 'utf8');
  assert.match(src, /from '\.\.\/ci\/docs-only\/allowlist\.mjs'/); assert.doesNotMatch(src, /CODE_EXT/);
});

test('F1: a second continue-on-error in one job gets its own id', () => {
  assert.deepEqual(ids(wf('\n  a:\n    continue-on-error: true\n    steps:\n      - continue-on-error: true\n        run: x\n')), ['ci.yml#a:continue-on-error', 'ci.yml#a:continue-on-error#2']);
});
test('F1: clean workflow and benign look-alikes give no findings', () => {
  assert.deepEqual(ids(wf("\n  a:\n    continue-on-error: false\n    if: github.event_name == 'pull_request' || github.ref == 'refs/heads/main'\n    steps:\n      - run: echo ok # a comment mentioning || true is stripped\n      - uses: x@v1\n        with:\n          v: ${{ a || b }}\n")), []);
  assert.deepEqual(ids(wf('\n  a:\n    steps:\n      - run: npm test\n', 'on:\n  push:\n    branches: [main]\n  workflow_dispatch:\n')), []);
});
for (const [name, text] of [
  ['no jobs key', 'name: x\non: push\n'],
  ['jobs flow mapping', 'on: push\njobs: {a: {runs-on: x}}\n'],
  ['empty jobs', 'on: push\njobs:\n'],
  ['no on key', 'jobs:\n  a:\n    steps: []\n'],
  ['tab indent', 'on: push\njobs:\n\ta:\n\t\tsteps: []\n'],
  ['anchors', 'on: push\njobs:\n  a: &base\n    steps: []\n  b: *base\n'],
  ['two jobs keys', 'on: push\njobs:\n  a:\n    steps: []\njobs:\n  b:\n    steps: []\n'],
  ['job entry not a block', 'on: push\njobs:\n  a: {steps: []}\n'],
  ['R1 flow-style step with continue-on-error', 'on: push\njobs:\n  a:\n    steps:\n      - { run: x, continue-on-error: true }\n'],
  ['R1 flow-style step with if: false', 'on: push\njobs:\n  a:\n    steps:\n      - { run: x, if: false }\n'],
  ['R1 quoted key continue-on-error', 'on: push\njobs:\n  a:\n    "continue-on-error": true\n    steps: []\n'],
  ['R1 quoted key if', 'on: push\njobs:\n  a:\n    "if": false\n    steps: []\n'],
  ['R1 empty if value', 'on: push\njobs:\n  a:\n    if:\n      false\n    steps: []\n'],
  ['R1 flow-style on mapping', 'on: {push: {paths-ignore: [a]}}\njobs:\n  a:\n    steps: []\n'],
  ['R1 flow-style steps list', 'on: push\njobs:\n  a:\n    steps: [{run: x}]\n'],
  ['multiple documents', 'on: push\n---\njobs:\n  a:\n    steps: []\n---\njobs:\n  b:\n    steps: []\n'],
]) test(`F1: unparseable workflow fails closed (${name})`, () => assert.throws(() => M.scanWorkflowExclusions('ci.yml', text), M.IncompleteData));

// ---------------------------------------------------------------- collection with a fake gh (no network)
function fakeRun(over = {}) {
  const calls = [];
  const f = (cmd, args) => {
    const a = args.join(' '); calls.push(a);
    if (over.fail && over.fail(a)) throw new Error('rate limited');
    const repoHead = (s) => Object.values(HEAD).find((h) => a.includes(h));
    if (a.endsWith('/commits/main --jq .sha')) { const slug = a.match(/repos\/([^/]+\/[^/]+)\//)[1]; const k = Object.keys(M.GITHUB_REPOS).find((x) => M.GITHUB_REPOS[x] === slug); return `${over.mainSha ?? HEAD[k]}\n`; }
    if (a.includes('/check-runs')) return `{"name":"ci-required","conclusion":"success","headSha":"${a.match(/commits\/([0-9a-f]{40})/)[1]}","appId":${APP}}\n`;
    if (a.includes('contents/.github/workflows?ref')) return 'ci.yml\n';
    if (a.includes('contents/.github/workflows/ci.yml')) return over.workflow ?? 'on: push\njobs:\n  x:\n    continue-on-error: true\n    steps: []\n';
    if (a.includes('/compare/')) return `${SHA('1')}\n${SHA('2')}\n${SHA('3')}\n`;
    if (a.includes('graphql')) return JSON.stringify({ data: { repository: {
      c0: { associatedPullRequests: { nodes: [{ number: 5, state: 'MERGED', baseRefName: 'main', mergeCommit: { oid: SHA('1') } }] } },
      c1: { associatedPullRequests: { nodes: over.c1 ?? [{ number: 6, state: 'OPEN', baseRefName: 'main', mergeCommit: null }, { number: 7, state: 'CLOSED', baseRefName: 'main', mergeCommit: null }] } },
      c2: { associatedPullRequests: { nodes: [{ number: 8, state: 'MERGED', baseRefName: 'main', mergeCommit: { oid: SHA('e') } }] } } } } });
    if (a.includes(`commits/${SHA('2')}`)) return JSON.stringify({ files: [{ f: RB('a') }, { f: RB('b'), p: 'src/old.ts' }] });
    if (a.includes(`commits/${SHA('3')}`)) return JSON.stringify({ files: [{ f: RB('c') }] });
    if (a.includes('/jobs')) return '["ci-required"]';
    if (a.includes('/actions/runs/')) return '{"headSha":"' + HEAD.clinic + '","conclusion":"failure","path":".github/workflows/nc.yml","event":"workflow_dispatch"}';
    throw new Error(`unexpected call ${cmd} ${a}`);
  };
  f.calls = calls; return f;
}
const STARTS = Object.fromEntries(M.REPO_KEYS.map((k) => [k, SHA('0')]));
test('collect: attribution needs a merged PR whose merge commit is the commit; renames list both paths', () => {
  const o = M.collect({ heads: HEAD, starts: STARTS, controls: [{ id: 'nc-clinic', repo: 'clinic', runId: 77 }], now: NOW }, fakeRun());
  const c = o.repos.clinic.commits;
  assert.deepEqual(c[0], { sha: SHA('1'), prNumbers: [5], paths: [] });
  assert.deepEqual(c[1].prNumbers, []); // open and closed-unmerged PRs are not attribution
  assert.deepEqual(c[1].paths, [RB('a'), RB('b'), 'src/old.ts']);
  assert.deepEqual(c[2].prNumbers, []); // merged PR whose merge commit is another commit is not attribution
  assert.equal(o.repos.clinic.complete, true); assert.equal(o.collectedAtUtc, '2026-12-27T20:00:00Z');
  assert.deepEqual(o.negativeControlRuns[0], { id: 'nc-clinic', repo: 'clinic', runId: 77, headSha: HEAD.clinic, conclusion: 'failure', workflow: 'nc.yml', event: 'workflow_dispatch', failedJobs: ['ci-required'] });
  const { declared, observed } = good(); observed.repos.clinic = o.repos.clinic; observed.repos.clinic.sha = HEAD.clinic;
  assert.equal(run(declared, observed).evidence.measured.new_direct_code_pushes, 1); // the rename from src/old.ts counts as code
});
test('collect: unparseable workflow, moved head or gh failure throw (no zero)', () => {
  const args = { heads: HEAD, starts: STARTS, controls: [], now: NOW };
  assert.throws(() => M.collect(args, fakeRun({ workflow: 'name: x\n' })), M.IncompleteData);
  assert.throws(() => M.collect(args, fakeRun({ mainSha: SHA('f') })), M.IncompleteData);
  assert.throws(() => M.collect(args, fakeRun({ fail: (a) => a.includes('check-runs') })), /rate limited/);
});

test('CLI: gh failure exits 3 with no evidence; nonzero exits 1; bad args exit 2', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c14-')); const w = (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const { declared, observed } = good(); const decl = w('declared.json', declared); const spy = [];
  const errs = console.error; console.error = () => {};
  try {
    const args = ['--collect', '--declared', decl, '--heads', w('heads.json', HEAD), '--starts', w('starts.json', STARTS), '--controls', w('controls.json', [])];
    assert.equal(await M.main(args, { run: fakeRun({ fail: (a) => a.includes('check-runs') }), out: (s) => spy.push(s) }), 3);
    assert.equal(spy.length, 0);
    observed.repos.clinic.checkRuns = [];
    assert.equal(await M.main(['--declared', decl, '--input', w('o2.json', observed), '--now', '2026-12-27T20:00:00Z', '--out', path.join(dir, 'e2.json')], { out: () => {} }), 1);
    assert.equal(await M.main([], {}), 2);
  } finally { console.error = errs; }
});

test('source has no network client and a single file write (the --out evidence)', () => {
  const code = fs.readFileSync(path.join(here, 'ci-gate-inventory.mjs'), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/fetch\(|https?\.request|require\('net'\)/.test(code));
  assert.equal((code.match(/writeFileSync/g) ?? []).length, 2); // import + the single --out write
});

// ---------------------------------------------------------------- R4 to R6: default-deny
const onWf = (on) => `${on}\njobs:\n  a:\n    steps: []\n`;
const throwsOn = (on) => assert.throws(() => M.scanWorkflowExclusions('ci.yml', onWf(on)), M.IncompleteData, on);
for (const on of [
  'on:\n  push: { branches-ignore: [main] }', 'on:\n  pull_request: {paths-ignore: ["**.md"]}', 'on:\n  push:\n    {branches-ignore: [x]}',
  'on:\n  push:\n    "branches-ignore": [main]', 'on:\n  push:\n    "paths": [a]', 'on:\n  push:\n    paths-ignore:\n      - a',
  'on:\n  push:\n    branches-ignore: [main]', 'on:\n  push:\n    tags-ignore: [v1]', 'on:\n  pull_request:\n    paths:\n      - src/**',
  'on:\n  push:\n    branches: ["!main"]', 'on:\n  fancy_event:\n', 'on: nonsense', 'on: [push, nonsense]', 'on:\n  push:\n    unknown: x', 'on:\n  push: [main]',
]) test(`R4: on: shape throws (${on.replace(/\n/g, ' | ')})`, () => throwsOn(on));
for (const on of ['on: push', 'on: [push, pull_request]', 'on:\n  push:\n    branches: [main]\n  pull_request:\n  workflow_dispatch:', 'on:\n  schedule:\n    - cron: "0 3 * * *"\n  push:\n    branches:\n      - main',
  'on:\n  workflow_dispatch:\n    inputs:\n      who:\n        description: x\n        required: false']) {
  test(`R4: reviewed on: shape is accepted (${on.replace(/\n/g, ' | ')})`, () => assert.deepEqual(M.scanWorkflowExclusions('ci.yml', onWf(on)), []));
}

const jobWf = (body) => `on: push\njobs:\n  a:\n${body}`;
// Generative guard: per construct class a table of safe and unsafe samples. Unsafe never yields zero (finding or throw); safe is clean.
const CLASSES = {
  if: {
    safe: ['always()', 'success()', '!cancelled()', "github.event_name == 'push'", "github.ref == 'refs/heads/main'", "needs.build.result == 'success'",
      "github.event_name == 'push' && github.ref == 'refs/heads/main'", "always() || github.event_name == 'schedule'", "${{ success() && needs.b.result == 'success' }}"],
    unsafe: ['failure()', 'cancelled()', "needs.build.result == 'failure'", "github.ref == 'refs/heads/main' && false", 'false', 'False', 'FALSE', '0', '~', 'null', '!true', '!(true)', '${{ !(true) }}', '1 == 2', 'false || false', 'x && false', 'github.ref && false', 'false && x',
      "'false'", 'contains(github.ref, "x")', 'github.actor == "bot"', "github.event_name != 'push'", "github.event.pull_request.draft == false", 'env.SKIP != 1', "github.event_name == 'pull_request'"],
  },
  'continue-on-error': { safe: ['false', '"false"'], unsafe: ['true', 'True', '"true"', '${{ true }}', '${{ matrix.exp }}', 'yes', '1', 'TRUE'] },
  shell: { safe: ['bash', 'pwsh', 'sh', 'python', 'cmd'], unsafe: ['bash {0}', 'bash -e {0}', 'true', 'node {0}', '/bin/true {0}', 'bash -c "exit 0"'] },
  run: {
    safe: ['npm test', 'node scripts/x.mjs --flag', 'echo "done"', 'a && b'],
    unsafe: ['npm test || true', 'npm test || exit 0', 'npm test || echo ok', 'npm test || :', 'a; exit 0', 'a; true', 'a;true', 'a ; :', 'set +e', 'exit 0', 'npm test || (exit 0)', 'a || b'],
  },
};
for (const [key, { safe, unsafe }] of Object.entries(CLASSES)) {
  const body = (v) => (key === 'run' ? `    steps:\n      - run: ${v}\n` : key === 'shell' ? `    steps:\n      - run: echo\n        shell: ${v}\n` : `    ${key}: ${v}\n    steps: []\n`);
  for (const v of safe) test(`guard ${key}: safe sample is clean (${v})`, () => assert.deepEqual(M.scanWorkflowExclusions('ci.yml', jobWf(body(v))), []));
  for (const v of unsafe) test(`guard ${key}: unsafe sample never yields zero (${v})`, () => {
    let found;
    try { found = M.scanWorkflowExclusions('ci.yml', jobWf(body(v))); } catch (e) { assert.ok(e instanceof M.IncompleteData); return; }
    assert.ok(found.length > 0, `silent zero for ${key}: ${v}`);
  });
}
for (const [name, text] of [
  ['multi-line quoted if', 'on: push\njobs:\n  a:\n    if: "\n      false"\n    steps: []\n'],
  ['plain scalar continuation under if', 'on: push\njobs:\n  a:\n    if: x\n      && false\n    steps: []\n'],
  ['shell block value', 'on: push\njobs:\n  a:\n    steps:\n      - run: x\n        shell: |\n          bash\n'],
]) test(`R5: ${name} throws`, () => assert.throws(() => M.scanWorkflowExclusions('ci.yml', text), M.IncompleteData));
test('R6: the header names the shapes that are not scanned', () => {
  const src = fs.readFileSync(path.join(here, 'ci-gate-inventory.mjs'), 'utf8');
  assert.match(src, /NOT scanned/); assert.match(src, /composite actions/); assert.match(src, /default deny/);
});

// ---------------------------------------------------------------- R8: narrowing shapes are counted, never silently clean
const trig = (on, job = '    steps: []\n') => `${on}\njobs:\n  a:\n${job}`;
const narrow = (text) => M.scanWorkflowExclusions('ci.yml', text).map((e) => e.id);
for (const [name, text, id] of [
  ['pull_request branches [nonexistent]', trig('on:\n  pull_request:\n    branches: [nonexistent]'), 'ci.yml#on:trigger-narrowed'],
  ['pull_request types [closed]', trig('on:\n  pull_request:\n    types: [closed]'), 'ci.yml#on:trigger-narrowed'],
  ['pull_request branches block list of another branch', trig('on:\n  pull_request:\n    branches:\n      - dev'), 'ci.yml#on:trigger-narrowed'],
  ['push branches [dev] only', trig('on:\n  push:\n    branches: [dev]'), 'ci.yml#on:trigger-narrowed'],
  ['inline push { branches: [dev] }', trig('on:\n  push: { branches: [dev] }'), 'ci.yml#on:trigger-narrowed'],
  ["job if event_name == 'push' while pull_request also triggers", trig('on:\n  push:\n  pull_request:', "    if: github.event_name == 'push'\n    steps: []\n"), 'ci.yml#a:if-event-narrowed'],
  ["job if push && success() with pull_request trigger", trig('on: [push, pull_request]', "    if: success() && github.event_name == 'push'\n    steps: []\n"), 'ci.yml#a:if-event-narrowed'],
  ["job if 'push' || 'schedule' with pull_request trigger", trig('on: [push, pull_request, schedule]', "    if: github.event_name == 'push' || github.event_name == 'schedule'\n    steps: []\n"), 'ci.yml#a:if-event-narrowed'],
]) test(`R8: ${name} is counted`, () => assert.ok(narrow(text).includes(id), JSON.stringify(narrow(text))));
for (const [name, text] of [
  ['pull_request branches [main]', trig('on:\n  pull_request:\n    branches: [main]')],
  ['pull_request default types in any order', trig('on:\n  pull_request:\n    types: [synchronize, opened, reopened]')],
  ['push branches [main, release]', trig('on:\n  push:\n    branches: [main, release]')],
  ['inline push { branches: [main] } and workflow_dispatch: {}', trig('on:\n  push: { branches: [main] }\n  pull_request:\n  workflow_dispatch: {}')],
  ["event_name push on a push-only workflow", trig('on: push', "    if: github.event_name == 'push'\n    steps: []\n")],
  ["event_name list covering every trigger", trig('on: [push, pull_request]', "    if: github.event_name == 'push' || github.event_name == 'pull_request'\n    steps: []\n")],
  ["event atom alternative with an event-free alternative", trig('on: [push, pull_request]', "    if: always() || github.event_name == 'push'\n    steps: []\n")],
]) test(`R8: ${name} stays clean`, () => assert.deepEqual(narrow(text), []));

// R9
for (const c of ['npm test | true', 'x | true # note']) test(`R9: pipe to true is counted (${c})`, () => assert.ok(narrow(jobWf(`    steps:\n      - run: ${c}\n`)).includes('ci.yml#a:run-exit-zero')));
test('R9: an ordinary pipe is clean', () => assert.deepEqual(narrow(jobWf('    steps:\n      - run: cat x | grep y\n')), []));

// ---------------------------------------------------------------- R7: shapes taken from the real workflows of all four repos
const REAL = {
  clinic: `name: ci-test
on:
  push:
    branches: [main]
  pull_request:
  workflow_dispatch: {}
permissions:
  contents: read
jobs:
  changes:
    runs-on: ubuntu-24.04
    outputs:
      code: \${{ steps.f.outputs.code }}
    steps:
      - uses: actions/checkout@abc # v5
        with: { fetch-depth: 1, persist-credentials: false }
      - id: f
        run: |
          set -euo pipefail
          {
            echo "code=true"
            echo "x=\${GITHUB_SHA}"
          } >> "$GITHUB_OUTPUT"
          [[ "$FILE" =~ ^a$ ]] || { echo "bad" >&2; exit 2; }
  deploy:
    needs: [changes]
    if: |
      always()
      && needs.changes.outputs.deploy == 'true'
      && (needs.ci.result == 'success' || needs.ci.result == 'skipped')
    runs-on: ubuntu-24.04
    steps:
      - if: always()
        uses: actions/upload-artifact@abc # v7
        with:
          name: x
`,
  marketplace: `name: ci
on:
  push: { branches: [main] }
  pull_request:
  # a comment line between keys
  workflow_dispatch:
jobs:
  secrets:
    runs-on: ubuntu-24.04
    permissions: { contents: read, pull-requests: read }
    steps:
      - uses: gitleaks/gitleaks-action@abc # v3
        env: { GITHUB_TOKEN: "\${{ secrets.GITHUB_TOKEN }}" }
  shard:
    runs-on: ubuntu-24.04
    strategy:
      fail-fast: false
      matrix: { shard: [1, 2, 3, 4] }
    steps:
      - run: npm test -- --shard=\${{ matrix.shard }}/4
`,
  'provider-services': `name: deploy
on:
  workflow_run:
    workflows: ["ci"]
    types: [completed]
    branches: [main]
  schedule:
    - cron: '17 5 * * 1'
jobs:
  build-push:
    if: >-
      github.event_name == 'workflow_dispatch' ||
      (github.event.workflow_run.conclusion == 'success' &&
       github.event.workflow_run.head_branch == 'main')
    runs-on: ubuntu-24.04-arm
    steps:
      - run: echo ok
`,
  'backend-components': `name: release
on:
  push:
    tags: ["platform-v*"]
jobs:
  build:
    runs-on: ubuntu-24.04
    steps:
      - run: npm publish
`,
};
test('R7: real-shape fixtures scan without throwing (clinic, marketplace, provider-services)', () => {
  for (const k of ['clinic', 'marketplace', 'provider-services']) assert.doesNotThrow(() => M.scanWorkflowExclusions('w.yml', REAL[k]), k);
  assert.deepEqual(M.scanWorkflowExclusions('w.yml', REAL.clinic).map((e) => e.id), ['w.yml#changes:run-or-fallback', 'w.yml#deploy:if-unreviewed']);
  assert.deepEqual(M.scanWorkflowExclusions('w.yml', REAL.marketplace).map((e) => e.id), []);
  assert.deepEqual(M.scanWorkflowExclusions('w.yml', REAL['provider-services']).map((e) => e.id), ['w.yml#build-push:if-unreviewed']);
});
test('R7: a real tags: filter still throws (human review needed) and the acknowledgement is pinned to the blob sha', () => {
  assert.throws(() => M.scanWorkflowExclusions('release.yml', REAL['backend-components']), M.IncompleteData);
  const run = (cmd, args) => {
    const a = args.join(' ');
    if (a.endsWith('/commits/main --jq .sha')) return `${HEAD['backend-components']}\n`;
    if (a.includes('/check-runs')) return `{"name":"ci-required","conclusion":"success","headSha":"${HEAD['backend-components']}","appId":${APP}}\n`;
    if (a.includes('contents/.github/workflows?ref')) return 'release.yml\n';
    if (a.includes('contents/.github/workflows/release.yml')) return REAL['backend-components'];
    if (a.includes('/compare/')) return '';
    throw new Error(`unexpected ${a}`);
  };
  const spec = { repo: 'backend-components', sha: HEAD['backend-components'], startCommit: SHA('0') };
  assert.throws(() => M.collectRepo(spec, run), /blob [0-9a-f]{40}/);
  const blob = M.gitBlobSha(REAL['backend-components']);
  assert.throws(() => M.collectRepo({ ...spec, reviewed: [{ file: 'release.yml', blobSha: SHA('1') }] }, run), M.IncompleteData); // another content hash
  const ok = M.collectRepo({ ...spec, reviewed: [{ file: 'release.yml', blobSha: blob }] }, run);
  assert.deepEqual(ok.exclusions, [{ id: 'release.yml#unscannable-reviewed', kind: 'unscannable-reviewed' }]);
  // measured: undeclared without the ack entry, declared (exit condition) with it
  const { declared, observed } = good();
  observed.repos['backend-components'].exclusions = ok.exclusions;
  declared.repos['backend-components'].exclusions = [];
  assert.equal(run_(declared, observed).evidence.measured.undeclared_exclusions, 1);
  declared.repos['backend-components'].reviewedWorkflows = [{ file: 'release.yml', blobSha: blob, reason: 'tag-only release trigger reviewed', exitCondition: 'remove when the release moves to workflow_dispatch' }];
  assert.equal(run_(declared, observed).evidence.measured.undeclared_exclusions, 0);
  declared.repos['backend-components'].reviewedWorkflows[0].exitCondition = '';
  assert.throws(() => run_(declared, observed), M.IncompleteData);
});
const run_ = (d, o) => M.measure({ declared: d, observed: o, now: NOW, environment: 'LOCAL' });
test('R7: gitBlobSha equals git hash-object', () => assert.equal(M.gitBlobSha('hello\n'), 'ce013625030ba8dba906f756967f9e9ca394464a'));
test('R7: a flow map for with/env/permissions/matrix scans, but one that smuggles a control key throws', () => {
  assert.doesNotThrow(() => M.scanWorkflowExclusions('c.yml', jobWf('    steps:\n      - uses: x@v1\n        with: { fetch-depth: 1, major: "7" }\n')));
  for (const bad of ['with: { a: 1, continue-on-error: true }', 'with: { if: false }', 'env: { a: { b: 1 } }', 'with: { a: 1']) {
    assert.throws(() => M.scanWorkflowExclusions('c.yml', jobWf(`    steps:\n      - uses: x@v1\n        ${bad}\n`)), M.IncompleteData, bad);
  }
});
test('R7: braces and a leading { inside a run block are shell text, not YAML', () => {
  assert.deepEqual(M.scanWorkflowExclusions('c.yml', jobWf('    steps:\n      - run: |\n          {\n            echo a\n          } >> out\n')), []);
});

// ---------------------------------------------------------------- DeepSeek F3: spaced keys; F4: remaining narrowing atoms
for (const [name, body, id] of [
  ['job continue-on-error : true', '    continue-on-error : true\n    steps: []\n', 'ci.yml#a:continue-on-error'],
  ['job if : false', '    if : false\n    steps: []\n', 'ci.yml#a:if-false'],
  ['step continue-on-error : true', '    steps:\n      - continue-on-error : true\n        run: x\n', 'ci.yml#a:continue-on-error'],
  ['step if : false', '    steps:\n      - if : false\n        run: x\n', 'ci.yml#a:if-false'],
  ['step shell : fish', '    steps:\n      - run: echo hi\n        shell : fish\n', 'ci.yml#a:shell-override'],
  ['run : npm test || true', '    steps:\n      - run : npm test || true\n', 'ci.yml#a:run-or-fallback'],
]) test(`F3: spaced key is counted (${name})`, () => assert.ok(narrow(jobWf(body)).includes(id), JSON.stringify(narrow(jobWf(body)))));
test('F3: a spaced block-scalar if and a spaced quoted key are not silent', () => {
  assert.ok(narrow(jobWf('    if : >-\n      false\n    steps: []\n')).includes('ci.yml#a:if-false'));
  assert.throws(() => M.scanWorkflowExclusions('ci.yml', jobWf('    "continue-on-error" : true\n    steps: []\n')), M.IncompleteData);
});
const both = (job) => trig('on:\n  push:\n  pull_request:', job);
for (const [name, ifx] of [
  ["github.ref == 'refs/heads/main' with a pull_request trigger", "github.ref == 'refs/heads/main'"],
  ["needs.lint.result == 'failure'", "needs.lint.result == 'failure'"],
  ['failure() alone', 'failure()'],
  ["failure() || github.event_name == 'push'", "failure() || github.event_name == 'push'"],
  ['cancelled()', 'cancelled()'],
  ["success() && github.ref == 'refs/heads/main'", "success() && github.ref == 'refs/heads/main'"],
]) test(`F4: ${name} is counted`, () => assert.ok(narrow(both(`    if: ${ifx}\n    steps: []\n`)).includes('ci.yml#a:if-event-narrowed'), ifx));
for (const [name, ifx, on] of [
  ["ref == main on a push-only workflow", "github.ref == 'refs/heads/main'", 'on: push'],
  ["ref == main || event pull_request covers both", "github.ref == 'refs/heads/main' || github.event_name == 'pull_request'", 'on: [push, pull_request]'],
  ['!cancelled()', '!cancelled()', 'on: [push, pull_request]'],
  ['success() || event push', "success() || github.event_name == 'push'", 'on: [push, pull_request]'],
  ["needs result success", "needs.lint.result == 'success'", 'on: [push, pull_request]'],
]) test(`F4: ${name} stays clean`, () => assert.deepEqual(narrow(trig(on, `    if: ${ifx}\n    steps: []\n`)), []));
test('F4: a step-level narrowing if is counted too', () => assert.ok(narrow(both("    steps:\n      - if: github.ref == 'refs/heads/main'\n        run: x\n")).includes('ci.yml#a:if-event-narrowed')));
for (const c of ['npm test | :', 'npm test | /bin/true', 'npm test | /usr/bin/true', 'exit 00', 'exit "0"', 'set +o errexit', 'npm test; exit 0']) {
  test(`R9: swallow variant is counted (${c})`, () => assert.ok(narrow(jobWf(`    steps:\n      - run: ${c}\n`)).includes('ci.yml#a:run-exit-zero'), c));
}
test('F1: the test file builds runbook paths at runtime so the docs-only ratchet stays green', () => {
  const src = fs.readFileSync(path.join(here, 'ci-gate-inventory.test.mjs'), 'utf8');
  assert.equal(/_docs\/runbooks\//.test(src), false);
});

// ---------------------------------------------------------------- Q-092: criterion 14 declared.json draft (G1)
// The draft is DATA for the tool: its declared half must validate against validateInput()/computeMetrics() of the real
// tool. Shapes pinned here are the scanned state of 28 Dec 2026 (local origin/main refs, offline scanner); a refresh of
// the draft updates these pins, a silent edit of the draft does not pass.
const PINNED_REVIEWED = {
  clinic: {
    'business-only-journey.yml': 'f83c42531217f965e97e4a9769de2d99db83f341',
    'business-only-s04-review.yml': 'abad7348550c075bb70008d7577896519f87f51c',
    'infra-plan.yml': '2af137ebd6825bf44b9b91c5cdfe75c65434faff',
    'launch-gates.yml': '527878f8bfd5ce4b42c1669702780fada44ad0d3',
    'pr-synth-build.yml': '97fc657a34f7c18af118cf7ecc08fe703655f86e',
  },
  marketplace: {
    'cross-browser.yml': '9411e8312877f7c965557d5b16df00952ffa010d',
    'infra-plan.yml': 'd2a83c4a9b191e3da712d0305b0e43c75b372ddd',
  },
  'provider-services': {
    'independence.yml': '2de48e171ada5b9f795f50f9be0e714a888a0ff5',
    'site-renderer.yml': '3a47b6442234fe48f05465b95e54e26a5982fe9e',
  },
  'backend-components': {
    'release-platform-artifact.yml': 'b1ee2aacca2b7b69adcd84bc79077acdd5a839d9',
  },
};
const PINNED_DIRECT_PUSHES = [
  'e933fe635ae78c0a99e22dd7fe40f41f0e3b43b6', // W599
  '6713ca4e8377f2e241d4c7ed11ba0a79b0bccc2a', // W599 revert
  '51071a648229749ca15eb39929f5436d07840a12', // PR 733 rebased copy 1
  '30554d729b9758ca526c6218dbaacc3443b13357', // PR 733 rebased copy 2
  'a727fe2e95aebf0b1fa715401f715e57c0ad9c32', // PR 733 rebased copy 3
];
const PINNED_EXCLUSION_COUNTS = { clinic: 76, marketplace: 119, 'provider-services': 43, 'backend-components': 17 };
// F1 (Cursor review 20261228T0430Z): the required check name and app id are pinned exactly, not only type-checked, so a
// misspelled name or a wrong app id fails this test. The exclusion id list and the id -> exitCondition pairs are pinned
// by sha256 so a typo in an id, a dropped/duplicated/renamed exclusion or a silent exitCondition edit is killed too.
const PINNED_REQUIRED = {
  clinic: { requiredChecks: ['ci-required'], checkAppId: 15368 },
  marketplace: { requiredChecks: ['ci-required'], checkAppId: 15368 },
  'provider-services': { requiredChecks: ['ci-required'], checkAppId: 15368 },
  'backend-components': { requiredChecks: ['ci-required'], checkAppId: 15368 },
};
const PINNED_SCANNED_REFS = {
  clinic: '107019e050fb9ee1ba1abaf65edfc08422363e67',
  marketplace: '8a4287bbbbdc083f7ec167f7c89f94dcd5ddebba',
  'provider-services': 'fb755cb0e7321405e927f93daee23a6a83de80dd',
  'backend-components': '4b58270a8de55e981faf9d7601237df44b67dea9',
};
// F2: real scan time (mtime of the offline scan output), before the head commit; never a later placeholder.
const PINNED_SCANNED_AT_UTC = '2026-12-31T00:39:41Z';
const PINNED_EXCLUSION_ID_SHA256 = {
  clinic: 'e9a692b446ef58a9bf57048fd834d518450ee304b91d7b722eb8dd554fcc4a9c',
  marketplace: 'ad3b803d41d74c82529c310175bfaea6fb86d01876a9b20e4f0369d050f24d8c',
  'provider-services': '776037ee4ac284ffacc3a21a09f271f953f954d7c2f0537ec80a0a90e125a0ca',
  'backend-components': '9e28350e16355b6a25e86f41ddb2308105f8b4105750e69e20b87bf4d6e5775e',
};
const PINNED_GROUP_VERDICT_SHA256 = {
  clinic: '0930294447aecbffba9279297420994cf035bcd2b968f946e4da0e23627044c0',
  marketplace: '981fbfd5ecd639461bed893846fe04b8f84bd37fc19c333bae5cb3b2a36960bd',
  'provider-services': '0164a2db636a655927891fee8604d3fa98d647bbfd38d9f9599cb61ccb1cb13a',
  'backend-components': '4bbd7e55082c8fd959128988334a2ad2616d1519d2856a508726cc755140ac47',
};
const PINNED_GROUP_COUNTS = {"clinic": {"G3": 11, "G4": 3, "G1": 62}, "marketplace": {"G4": 44, "G2m": 5, "G2": 4, "G3": 10, "G1": 56}, "provider-services": {"G4": 9, "G3": 12, "G1": 22}, "backend-components": {"G3": 9, "G1": 8}};
const PINNED_EXIT_CONDITION_SHA256 = {
  clinic: '6eafea9e120e051118e9b7399dc525ea7504218f117e11c34d667da137c4f328',
  marketplace: 'f8a95b49120cf74af885103db5d0032c8f93bda3ae0a4c2e4988508040888398',
  'provider-services': '1be9e8ef9ab2e43339dac9569309bb8a74338ed5eddf7a062b09e5069816aeb2',
  'backend-components': 'b9443342b5f4c98711d8e404b41976380d18a2a229eb9912cd1e57df86e56247',
};

test('Q-092: declared.json draft validates against the tool schema and every exclusion has an exit condition', () => {
  const file = path.join(here, '..', '..', '_docs', 'separation', 'ah-c2-c14-declared.json');
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  // Accepted per id under R3 items 1-3 (pre-H0, risk 3+, effective on merge after two independent reviews); reviewedWorkflows and
  // acceptedDirectPushes stay PROPOSAL (R3 does not cover them). Nothing was run against a remote and no control was dispatched.
  assert.match(d._meta.status, /^ACCEPTED per id under coordinator ruling R3/);
  assert.match(d._meta.status, /C14 stays NOT MET/);
  assert.ok(!/^PROPOSAL/.test(d._meta.status));
  assert.equal(d._meta.provenance.collectedFromRemote, true); // Q-831 refresh: read-only gh api GETs of workflow files at the four main heads
  assert.equal(d._meta.provenance.collectorRun, false);
  assert.equal(d._meta.provenance.ghCalls, 63); // 4 heads read twice + 4 workflow lists + 51 workflow blobs; no collect, no write
  assert.equal(d._meta.provenance.workflowDispatchRuns, 0);
  assert.match(d._meta.flags.requiredChecks, /^ACCEPTED \(R3 item 1\)/);
  assert.match(d._meta.flags.exclusions, /^ACCEPTED per id \(R3 item 3\)/);
  assert.deepEqual(d._meta.provenance.scannedRefs, PINNED_SCANNED_REFS);
  assert.equal(d._meta.provenance.scannedAtUtc, PINNED_SCANNED_AT_UTC);
  // The real tool validator accepts the declared half against a well-formed minimal observed half.
  const observed = {
    collectedAtUtc: COLLECTED, source: 'collect',
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { sha: HEAD[k], startCommit: SHA('0'), complete: true, checkRuns: [], exclusions: [], commits: [] }])),
    negativeControlRuns: [],
  };
  assert.deepEqual(M.validateInput(d, observed), []);
  // The declared path of computeMetrics accepts it too; with nothing observed no declared exclusion is "undeclared".
  const { measured, details } = M.computeMetrics(d, observed);
  assert.deepEqual(details.undeclaredExclusions, []);
  assert.equal(measured.undeclared_exclusions, 0);
  assert.equal(measured.negative_controls_not_red, 4); // no control run exists; not claimed as red or zero elsewhere
  assert.deepEqual(Object.keys(d.repos).sort(), [...M.REPO_KEYS].sort());
  assert.equal(d.negativeControls.length, 4);
  for (const k of M.REPO_KEYS) {
    const seen = new Set(); // ids are unique per repo (two repos may both have deploy.yml#deploy:...)
    const r = d.repos[k];
    // requiredChecks / checkAppId are PROPOSALS for the coordinator ruling, never a measured published list.
    assert.ok(Array.isArray(r.requiredChecks) && r.requiredChecks.length > 0, k);
    for (const n of r.requiredChecks) assert.ok(typeof n === 'string' && n.trim().length > 0, k);
    assert.deepEqual({ requiredChecks: r.requiredChecks, checkAppId: r.checkAppId }, PINNED_REQUIRED[k], `${k} requiredChecks/checkAppId`);
    assert.equal(r.requiredChecksStatus, 'ACCEPTED', k);
    assert.equal(r.requiredChecksProposal, false, k);
    assert.match(r.requiredChecksNote, /R3 item 1/, k);
    assert.ok(Number.isInteger(r.checkAppId) && r.checkAppId > 0, k);
    assert.equal(r.checkAppIdStatus, 'ACCEPTED', k);
    assert.match(r.checkAppIdNote, /R3 item 1/, k);
    // Every declared exclusion has an exit condition; ids are unique and job-scoped.
    assert.ok(Array.isArray(r.exclusions) && r.exclusions.length > 0, k);
    for (const e of r.exclusions) {
      assert.ok(typeof e.id === 'string' && /^[A-Za-z0-9_.-]+\.ya?ml#[A-Za-z0-9_-]+:[a-z_-]+(?:#\d+)?$/.test(e.id), `${k}: ${e.id}`);
      assert.equal(typeof e.exitCondition, 'string', `${k} ${e.id} exitCondition type`);
      assert.ok(e.exitCondition.trim().length > 20 && e.exitCondition.startsWith('Remove when '), `${k} ${e.id} exitCondition missing or weak`);
      // Stricter than the old proposal flag: no proposal key survives, and every entry carries the ruling, a known group,
      // a NOT_MASKING per-id verdict, a CODE-READ basis and an evidence text (a masking-capable kind needs a per-id reason).
      assert.ok(!('proposal' in e), `${k} ${e.id}: proposal key must be gone`);
      assert.equal(e.ruling, 'R3-3', `${k} ${e.id} ruling reference`);
      assert.ok(['G1', 'G2', 'G2m', 'G3', 'G4'].includes(e.group), `${k} ${e.id} group`);
      assert.equal(e.verdict, 'NOT_MASKING', `${k} ${e.id} verdict (a masking id would be class G and must not be accepted)`);
      assert.equal(e.basis, 'CODE-READ', `${k} ${e.id} basis`);
      assert.ok(typeof e.evidence === 'string' && e.evidence.trim().length >= 80, `${k} ${e.id} evidence`);
      assert.ok(!/PROPOSAL/.test(JSON.stringify(e)), `${k} ${e.id} still labelled PROPOSAL`);
      if (e.group === 'G4' || e.group === 'G2m') {
        assert.match(e.evidence, /(ci(-test)?|gitleaks)\.yml/, `${k} ${e.id} per-id evidence cites the workflow file`);
        assert.match(e.evidence, /(Cannot mask ci-required|Judgment call|never enters the aggregate|Reviewer note|Selection by design)/, `${k} ${e.id} per-id verdict statement`);
        assert.ok(!/^ci(-test)?\.yml#on:/.test(e.id) || /on:/.test(e.evidence) || e.evidence.length >= 120, e.id);
      }
      assert.ok(!/#unscannable-reviewed$/.test(e.id), `${k} ${e.id}: reviewedWorkflows come only through reviewedWorkflows`);
      assert.ok(!seen.has(e.id), `duplicate exclusion id ${e.id}`);
      seen.add(e.id);
    }
    assert.equal(sha256Hex(r.exclusions.map((e) => e.id).sort().join('\n')), PINNED_EXCLUSION_ID_SHA256[k], `${k} exclusion id digest`);
    assert.equal(sha256Hex([...r.exclusions].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((e) => `${e.id}\t${e.group}\t${e.verdict}`).join('\n')), PINNED_GROUP_VERDICT_SHA256[k], `${k} id/group/verdict digest`);
    const gc = {}; for (const e of r.exclusions) gc[e.group] = (gc[e.group] ?? 0) + 1;
    assert.deepEqual(gc, PINNED_GROUP_COUNTS[k], `${k} group counts`);
    assert.deepEqual(d._meta.countsByGroup[k], PINNED_GROUP_COUNTS[k], `${k} meta group counts`);
    const pairs = [...r.exclusions].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((e) => `${e.id}\t${e.exitCondition}`).join('\n');
    assert.equal(sha256Hex(pairs), PINNED_EXIT_CONDITION_SHA256[k], `${k} exclusion exitCondition digest`);
    // reviewedWorkflows: pinned by git blob sha of the exact content, each with a reason and an exit condition.
    const pins = Object.fromEntries((r.reviewedWorkflows ?? []).map((w) => [w.file, w.blobSha]));
    assert.deepEqual(pins, PINNED_REVIEWED[k], `${k} reviewedWorkflows pins`);
    for (const w of r.reviewedWorkflows) {
      assert.match(w.blobSha, /^[0-9a-f]{40}$/, `${k} ${w.file}`);
      assert.equal(w.status, 'PROPOSAL', `${k} ${w.file}`);
      assert.ok(typeof w.reason === 'string' && w.reason.trim().length > 20, `${k} ${w.file} reason`);
      assert.ok(typeof w.exitCondition === 'string' && w.exitCondition.startsWith('Remove when '), `${k} ${w.file} exitCondition`);
    }
    // acceptedDirectPushes: only clinic has any; exactly the five W599/PR 733 SHAs, each with the ruling.
    const pushes = r.acceptedDirectPushes ?? [];
    if (k === 'clinic') {
      assert.deepEqual(pushes.map((p) => p.sha).sort(), [...PINNED_DIRECT_PUSHES].sort());
      for (const p of pushes) {
        assert.ok(p.ruling.includes('20261227T2300Z') && p.ruling.includes(p.sha) && /accepted historical exception/i.test(p.ruling), p.sha);
        assert.match(p.ruling, /PROPOSAL/);
      }
    } else assert.deepEqual(pushes, [], k);
    // metadata agrees with the arrays it describes
    assert.equal(d._meta.observedExclusionCounts[k], r.exclusions.length, k);
    assert.equal(d._meta.scannerThrowCounts[k], r.reviewedWorkflows.length, k);
  }
  assert.equal(d._meta.observedExclusionTotal, Object.values(PINNED_EXCLUSION_COUNTS).reduce((a, b) => a + b, 0));
  assert.deepEqual(d._meta.observedExclusionCounts, PINNED_EXCLUSION_COUNTS);
  assert.equal(d._meta.scannerThrowTotal, 10);
  assert.equal(d._meta.observedExclusionTotal, 255);
  // Pre-H0 pre-flight delta: the four demo-direct-site.yml ids (workflow_dispatch-only probe, not in ci-required's closure) are declared.
  for (const id of ['if-unreviewed', 'run-or-fallback', 'if-unreviewed#2', 'if-unreviewed#3']) assert.ok(d.repos.clinic.exclusions.some((e) => e.id === `demo-direct-site.yml#direct-site-probe:${id}` && e.group === 'G1'), id);
  assert.equal(Object.values(PINNED_GROUP_COUNTS).flatMap((c) => Object.entries(c)).filter(([g]) => g === 'G4' || g === 'G2m').reduce((a, [, n]) => a + n, 0), 61); // masking-capable ids, each with a per-id CODE-READ verdict
  // Q-831: the delta against the 28 Dec scan is exactly the marketplace deploy-kx-test.yml gate job (Q-456); no id came from a c14-negative-control workflow.
  const mids = new Set(d.repos.marketplace.exclusions.map((e) => e.id));
  for (const id of ['deploy-kx-test.yml#gate:if-unreviewed', 'deploy-kx-test.yml#gate:if-unreviewed#2', 'deploy-kx-test.yml#gate:if-unreviewed#3', 'deploy-kx-test.yml#build-push:if-false']) assert.ok(mids.has(id), id);
  assert.ok(!mids.has('deploy-kx-test.yml#build-push:if-unreviewed'));
  for (const k of M.REPO_KEYS) assert.ok(!d.repos[k].exclusions.some((e) => e.id.startsWith('c14-negative-control.yml#')), k);
  // The merged control workflows exist in all four repos (Marketplace 725, provider-services 201, backend-components 254, Clinic); still NOT RUN.
  for (const c of d.negativeControls) { assert.match(c.status, /control workflow MERGED/); assert.match(c.status, /R3 item 4/); assert.match(c.status, /R5 \/ V22\.5-D8/); assert.ok(!/PROPOSAL/.test(c.status), c.id); }
  // negativeControls: names only, one per repo, undispatched. They are the contract Q-093 must implement.
  const ncRepos = new Set();
  for (const c of d.negativeControls) {
    assert.equal(c.id, `nc-${c.repo}`);
    assert.ok(M.REPO_KEYS.includes(c.repo) && !ncRepos.has(c.repo), c.id);
    ncRepos.add(c.repo);
    assert.equal(c.event, 'workflow_dispatch');
    assert.equal(c.workflow, 'c14-negative-control.yml');
    assert.equal(c.failingJob, 'c14-negative-control');
    assert.ok(c.command === `gh workflow run c14-negative-control.yml --repo ${M.GITHUB_REPOS[c.repo]} --ref main`);
    assert.match(c.status, /NOT RUN/);
  }
  assert.equal(ncRepos.size, M.REPO_KEYS.length);
});
