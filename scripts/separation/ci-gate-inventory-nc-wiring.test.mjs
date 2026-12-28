// Q-121 (criterion 14 G3 follow-up): `--collect` reads every declared negative control through ci-negative-control-reader.mjs at
// the exact candidate head of its repo, so no run id is supplied by hand. Fake gh only: no network, no dispatch, no MET claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as M from './ci-gate-inventory.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SHA = (c) => c.repeat(40);
const APP = 15368;
const HEAD = { clinic: SHA('a'), marketplace: SHA('b'), 'provider-services': SHA('c'), 'backend-components': SHA('d') };
const STARTS = Object.fromEntries(M.REPO_KEYS.map((k) => [k, SHA('0')]));
const JOB = 'c14-negative-control';
const WF = 'c14-negative-control.yml';
const declared = () => ({
  repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { requiredChecks: ['ci-required'], checkAppId: APP }])),
  negativeControls: M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: `gh workflow run ${WF} --repo ${M.GITHUB_REPOS[k]} --ref main`, workflow: WF, event: 'workflow_dispatch', failingJob: JOB })),
});

// one red dispatch run per repo at its head, unless a test overrides that repo's check runs / workflow runs
const suite = (k) => 1000 + M.REPO_KEYS.indexOf(k);
const redCheck = (k, o = {}) => ({ name: JOB, headSha: HEAD[k], conclusion: 'failure', appId: APP, checkSuiteId: suite(k), ...o });
const redRun = (k, o = {}) => ({ runId: 500 + M.REPO_KEYS.indexOf(k), checkSuiteId: suite(k), headSha: HEAD[k], path: `.github/workflows/${WF}`, event: 'workflow_dispatch', conclusion: 'failure', ...o });
const lines = (xs) => xs.map((x) => `${JSON.stringify(x)}\n`).join('');

function fakeGh({ nc = {}, fail } = {}) {
  const calls = [];
  const f = (cmd, args) => {
    calls.push([cmd, ...args]);
    if (cmd !== 'gh') throw new Error(`unexpected command ${cmd}`);
    const a = args.join(' ');
    if (fail && fail(a)) throw new Error('gh: HTTP 502 (fake transient failure)');
    const slug = a.match(/repos\/([^/]+\/[^/?]+)/)?.[1]; const k = Object.keys(M.GITHUB_REPOS).find((x) => M.GITHUB_REPOS[x] === slug);
    if (a.endsWith('/commits/main --jq .sha')) return `${HEAD[k]}\n`;
    if (a.includes('/check-runs?check_name=')) {
      const at = a.match(/commits\/([0-9a-f]{40})\/check-runs/)[1]; const name = decodeURIComponent(a.match(/check_name=([^&\s]+)/)[1]);
      const runs = (nc[k]?.checkRuns ?? [redCheck(k)]).filter((r) => (r.queriedSha ?? r.headSha) === at && r.name === name);
      return lines(runs.map(({ queriedSha, ...r }) => r));
    }
    if (a.includes('/check-runs')) return lines([{ name: 'ci-required', conclusion: 'success', headSha: a.match(/commits\/([0-9a-f]{40})/)[1], appId: APP }]);
    if (a.includes('/actions/runs?check_suite_id=')) {
      const id = Number(a.match(/check_suite_id=(\d+)/)[1]);
      return lines((nc[k]?.workflowRuns ?? [redRun(k)]).filter((r) => r.checkSuiteId === id));
    }
    if (a.includes('contents/.github/workflows?ref')) return 'ci.yml\n';
    if (a.includes('contents/.github/workflows/ci.yml')) return 'on: push\njobs:\n  x:\n    steps:\n      - run: npm test\n';
    if (a.includes('/compare/')) return `${SHA('1')}\n`;
    if (a.includes('graphql')) return JSON.stringify({ data: { repository: { c0: { associatedPullRequests: { nodes: [{ number: 1, state: 'MERGED', baseRefName: 'main', mergeCommit: { oid: SHA('1') } }] } } } } });
    if (a.includes('/jobs')) return `["${JOB}"]`;
    if (/\/actions\/runs\/\d+ /.test(a)) return JSON.stringify({ headSha: HEAD[k], conclusion: 'failure', path: `.github/workflows/${WF}`, event: 'workflow_dispatch' });
    throw new Error(`unexpected call ${a}`);
  };
  f.calls = calls; return f;
}

const writer = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'q121-')); return (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(v)); return p; }; };
async function cli(run, extra = () => []) {
  const w = writer(); const out = []; const err = []; const errs = console.error; const logged = []; console.error = (m) => logged.push(String(m));
  try {
    const code = await M.main(['--collect', '--declared', w('d.json', declared()), '--heads', w('h.json', HEAD), '--starts', w('s.json', STARTS), ...extra(w)],
      { run, out: (s) => out.push(s), err: (s) => err.push(s) });
    const text = out.join('');
    return { code, text, evidence: text ? JSON.parse(text) : null, err: err.join('') + logged.join('\n') };
  } finally { console.error = errs; }
}

// ---------------------------------------------------------------- default source: the declared controls, read at the heads
test('collect() without controls reads each declared control at its repo head (no hand-supplied run id)', () => {
  const run = fakeGh();
  const o = M.collect({ heads: HEAD, starts: STARTS, declared: declared(), now: new Date() }, run);
  assert.deepEqual(o.negativeControlRuns.map((r) => [r.id, r.repo, r.headSha, r.conclusion, r.workflow, r.event, r.failedJobs]),
    M.REPO_KEYS.map((k) => [`nc-${k}`, k, HEAD[k], 'failure', WF, 'workflow_dispatch', [JOB]]));
  for (const k of M.REPO_KEYS) {
    const q = run.calls.map((c) => c.slice(1).join(' ')).filter((a) => a.includes('check_name='));
    assert.ok(q.some((a) => a.startsWith(`api repos/${M.GITHUB_REPOS[k]}/commits/${HEAD[k]}/check-runs?check_name=${JOB}&`)), `${k} read at its exact head`);
  }
  assert.ok(!run.calls.some((c) => /\/actions\/runs\/\d+/.test(c.join(' '))), 'no run id lookup');
});

test('--collect without --controls: four red controls give an all-zero evidence file (exit 0)', async () => {
  const r = await cli(fakeGh());
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.evidence.measured, { required_checks_failing: 0, undeclared_exclusions: 0, new_direct_code_pushes: 0, negative_controls_not_red: 0 });
  assert.equal(r.evidence.environment, 'LOCAL');
  assert.deepEqual(r.evidence.inputs.negativeControlRuns.map((x) => x.runId), [500, 501, 502, 503]);
});

// ---------------------------------------------------------------- not red stays not red (existing metric rule)
test('a missing control run is NOT red: evidence is still written, exit 1, one not-red finding', async () => {
  const r = await cli(fakeGh({ nc: { marketplace: { checkRuns: [], workflowRuns: [] } } }));
  assert.equal(r.code, 1, r.err);
  assert.equal(r.evidence.measured.negative_controls_not_red, 1);
  assert.deepEqual(r.evidence.findings.negativeControlsNotRed.map((x) => [x.id, x.why]), [['nc-marketplace', 'no run recorded']]);
  assert.match(r.err, /negative control nc-marketplace at bbbbbbbbb: NOT RED \(no check run named c14-negative-control/);
});

for (const [name, nc] of [
  ['the declared job concluded success', { clinic: { checkRuns: [redCheck('clinic', { conclusion: 'success' })], workflowRuns: [redRun('clinic', { conclusion: 'success' })] } }],
  ['the only failed run is at another sha', { clinic: { checkRuns: [redCheck('clinic', { headSha: SHA('e'), queriedSha: SHA('e') })], workflowRuns: [redRun('clinic', { headSha: SHA('e') })] } }],
  ['another job failed', { clinic: { checkRuns: [redCheck('clinic', { name: 'other-job' })] } }],
  ['the check run comes from another app', { clinic: { checkRuns: [redCheck('clinic', { appId: APP + 1 })] } }],
  ['the run is a pull_request run, not the declared dispatch', { clinic: { workflowRuns: [redRun('clinic', { event: 'pull_request' })] } }],
]) {
  test(`not red when ${name}: metric 1, evidence written`, async () => {
    const r = await cli(fakeGh({ nc }));
    assert.equal(r.code, 1, r.err);
    assert.equal(r.evidence.measured.negative_controls_not_red, 1);
    assert.deepEqual(r.evidence.findings.negativeControlsNotRed.map((x) => x.id), ['nc-clinic']);
  });
}

// ---------------------------------------------------------------- reader failure: incomplete data (a metric input), no evidence
for (const [name, fail] of [
  ['gh fails on the check-runs read', (a) => a.includes('check_name=')],
  ['gh fails on the workflow-run read', (a) => a.includes('check_suite_id=')],
]) {
  test(`reader failure is incomplete data: ${name} => exit 3, no evidence, the control is named`, async () => {
    const r = await cli(fakeGh({ fail }));
    assert.equal(r.code, 3);
    assert.equal(r.text, '', 'no evidence emitted');
    assert.match(r.err, /collection failed, no evidence emitted: .*negative control nc-clinic: reader failed: gh: HTTP 502/);
  });
}

test('a repo without an integer declared checkAppId cannot be read (the reader must check the app): incomplete data', () => {
  const d = declared(); delete d.repos['provider-services'].checkAppId;
  assert.throws(() => M.collect({ heads: HEAD, starts: STARTS, declared: d, now: new Date() }, fakeGh()), (e) => e instanceof M.IncompleteData && /nc-provider-services/.test(e.message));
});

// ---------------------------------------------------------------- explicit override and unchanged schema
test('--controls (explicit run ids) still works and then the reader is not called; evidence keys are identical', async () => {
  const runFile = fakeGh();
  const viaFile = await cli(runFile, (w) => ['--controls', w('c.json', M.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: 500 + i })))]);
  assert.equal(viaFile.code, 0, viaFile.err);
  assert.ok(!runFile.calls.some((c) => c.join(' ').includes('check_name=')), 'reader not used with --controls');
  const viaReader = await cli(fakeGh());
  const shape = (e) => JSON.stringify(e, (key, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, typeof v[x] === 'object' ? v[x] : typeof v[x]])) : v));
  assert.equal(shape({ ...viaReader.evidence, executedAtUtc: 0, validUntilUtc: 0 }), shape({ ...viaFile.evidence, executedAtUtc: 0, validUntilUtc: 0 }));
  assert.deepEqual(viaReader.evidence.inputs.negativeControlRuns, viaFile.evidence.inputs.negativeControlRuns);
});

test('--controls given without a path is bad input (exit 2), never a silent switch to another source', async () => {
  const r = await cli(fakeGh(), () => ['--controls']);
  assert.equal(r.code, 2);
});

// ---------------------------------------------------------------- F1 (DeepSeek review of 33258d260): only an ABSENT --controls uses the reader
// A present --controls file is the explicit source whatever it parses to. Expected results are the merge-base da2196221 behaviour
// (MEASURED with the same fake gh): every non-array payload is refused with exit 3 and no evidence; [] is the explicit empty source.
const rawWriter = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'q121-f1-')); return (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, v); return p; }; };
for (const [raw, code] of [['null', 3], ['false', 3], ['0', 3], ['""', 3], ['{}', 3], ['"abc"', 3], ['[null]', 3], ['[]', 1], ['', 2]]) {
  test(`F1: --controls file ${raw === '' ? '(empty)' : raw} => exit ${code} as on the merge-base, never the reader`, async () => {
    const run = fakeGh(); const rw = rawWriter();
    const r = await cli(run, () => ['--controls', rw('c.json', raw)]);
    assert.equal(r.code, code, r.err);
    assert.ok(!run.calls.some((c) => /check_name=|check_suite_id=/.test(c.join(' '))), 'no reader call');
    if (code === 1) assert.equal(r.evidence.measured.negative_controls_not_red, 4, 'explicit empty source: every control not red');
    else assert.equal(r.text, '', 'no evidence emitted');
    if (code === 3) assert.match(r.err, /collection failed, no evidence emitted: /);
  });
}

test('F1: collect() uses the reader only when controls is undefined; null or any non-array is refused as incomplete data', () => {
  for (const controls of [null, false, 0, '', {}, 'abc']) {
    const run = fakeGh();
    assert.throws(() => M.collect({ heads: HEAD, starts: STARTS, controls, declared: declared(), now: new Date() }, run), (e) => e instanceof M.IncompleteData && /controls must be a JSON array/.test(e.message), JSON.stringify(controls));
    assert.ok(!run.calls.some((c) => /check_name=/.test(c.join(' '))), `no reader call for ${JSON.stringify(controls)}`);
  }
  const run = fakeGh();
  assert.equal(M.collect({ heads: HEAD, starts: STARTS, controls: undefined, declared: declared(), now: new Date() }, run).negativeControlRuns.length, 4);
});

// ---------------------------------------------------------------- read-only proof
test('read-only: every call is a gh api GET, or the graphql query; no dispatch, rerun or write', async () => {
  const run = fakeGh();
  await cli(run);
  assert.ok(run.calls.length > 0);
  for (const c of run.calls) {
    const a = c.slice(1);
    assert.equal(a[0], 'api', c.join(' '));
    assert.ok(!a.some((x) => ['-X', '--method', '-F', '--field', '--raw-field', '--input'].includes(x)), c.join(' '));
    if (a.includes('-f')) { assert.equal(a[1], 'graphql'); assert.match(a[a.indexOf('-f') + 1], /^query=query \{/); }
    assert.ok(!/dispatches|\/rerun|workflow run/.test(c.join(' ')), c.join(' '));
  }
});

test('the CLI still loads as an entry point (inventory and reader import each other)', () => {
  const r = spawnSync(process.execPath, [path.join(here, 'ci-gate-inventory.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /--declared is required/);
});
