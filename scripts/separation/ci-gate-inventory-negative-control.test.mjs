// Q-093 (AH-C2 criterion 14, gap G3): the Clinic negative-control workflow and the reader that classifies its run.
// Fixture only: a fake `gh` stands in for GitHub, no workflow_dispatch is ever issued, nothing here makes criterion 14 MET.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as M from './ci-gate-inventory.mjs';
import { classifyNegativeControl, readNegativeControl } from './ci-negative-control-reader.mjs';
import { runControl, SEEDED_JOB } from './c14-negative-control.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const declared = JSON.parse(fs.readFileSync(path.join(root, '_docs', 'separation', 'ah-c2-c14-declared.json'), 'utf8'));
const control = declared.negativeControls.find((c) => c.repo === 'clinic');
const APP = declared.repos.clinic.checkAppId;
const HEAD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const SUITE = 9001;
const WORKFLOW_FILE = path.join(root, '.github', 'workflows', control.workflow);

// ------------------------------------------------------------------ fake gh (read-only GETs only)
function fakeGh({ checkRuns = [], workflowRuns = [] } = {}) {
  const calls = [];
  const run = (cmd, args) => {
    calls.push([cmd, ...args]);
    assert.equal(cmd, 'gh');
    assert.equal(args[0], 'api', 'only gh api reads');
    assert.ok(!args.some((a) => ['-X', '--method', '-f', '-F', '--field', '--raw-field', '--input'].includes(a)), `read-only call expected: ${args.join(' ')}`);
    const url = args[1];
    let m;
    if ((m = /^repos\/mshall\/kiorly-clinic\/commits\/([0-9a-f]{40})\/check-runs\?/.exec(url))) {
      const name = new URL(`https://x/${url}`).searchParams.get('check_name');
      return checkRuns.filter((r) => r.queriedSha === m[1] && (name === null || r.name === name))
        .map(({ queriedSha, ...r }) => `${JSON.stringify(r)}\n`).join('');
    }
    if ((m = /^repos\/mshall\/kiorly-clinic\/actions\/runs\?check_suite_id=(\d+)/.exec(url))) {
      return workflowRuns.filter((r) => String(r.checkSuiteId) === m[1]).map((r) => `${JSON.stringify(r)}\n`).join('');
    }
    throw new Error(`unexpected gh call: ${args.join(' ')}`);
  };
  return { run, calls };
}
const checkRun = (o = {}) => ({ queriedSha: HEAD, name: control.failingJob, headSha: HEAD, conclusion: 'failure', appId: APP, checkSuiteId: SUITE, ...o });
const wfRun = (o = {}) => ({ runId: 555, checkSuiteId: SUITE, headSha: HEAD, path: `.github/workflows/${control.workflow}`, event: 'workflow_dispatch', conclusion: 'failure', ...o });
const read = (fixture, sha = HEAD) => readNegativeControl({ control, sha, appId: APP }, fakeGh(fixture).run);

// ------------------------------------------------------------------ reader: red at the exact sha
test('reader: the declared job failed in a dispatch run of the declared workflow at the exact sha => red', () => {
  const { run, calls } = fakeGh({ checkRuns: [checkRun()], workflowRuns: [wfRun()] });
  const r = readNegativeControl({ control, sha: HEAD, appId: APP }, run);
  assert.equal(r.red, true, r.why);
  assert.deepEqual(r.run, { id: 'nc-clinic', repo: 'clinic', runId: 555, headSha: HEAD, conclusion: 'failure', workflow: control.workflow, event: 'workflow_dispatch', failedJobs: [control.failingJob] });
  assert.ok(calls.every((c) => c[1] === 'api'), 'gh api only, no gh workflow run');
  assert.ok(calls[0][2].startsWith(`repos/mshall/kiorly-clinic/commits/${HEAD}/check-runs?`), 'queried at the exact sha');
});

test('reader output is accepted by computeMetrics: nc-clinic counts red, the three undispatched controls stay not red (C14 NOT MET)', () => {
  const r = read({ checkRuns: [checkRun()], workflowRuns: [wfRun()] });
  const shas = { clinic: HEAD, marketplace: 'c'.repeat(40), 'provider-services': 'd'.repeat(40), 'backend-components': 'e'.repeat(40) };
  const observed = {
    collectedAtUtc: '2026-12-28T08:00:00Z',
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { sha: shas[k], checkRuns: [], exclusions: [], commits: [], complete: true }])),
    negativeControlRuns: [r.run],
  };
  const { measured, details } = M.computeMetrics(declared, observed);
  assert.deepEqual(details.negativeControlsNotRed.map((d) => d.id).sort(), ['nc-backend-components', 'nc-marketplace', 'nc-provider-services']);
  assert.equal(measured.negative_controls_not_red, 3);
});

// ------------------------------------------------------------------ reader: rejections
test('reader rejects: declared job concluded success', () => {
  const r = read({ checkRuns: [checkRun({ conclusion: 'success' })], workflowRuns: [wfRun({ conclusion: 'success' })] });
  assert.equal(r.red, false); assert.match(r.why, /success/);
});

test('reader rejects: the failed run is at a different sha (nothing at the candidate head)', () => {
  const r = read({ checkRuns: [checkRun({ queriedSha: OTHER, headSha: OTHER })], workflowRuns: [wfRun({ headSha: OTHER })] });
  assert.equal(r.red, false); assert.match(r.why, /no check run/);
});

test('reader rejects: a check run returned for the head query but carrying another head_sha', () => {
  const r = read({ checkRuns: [checkRun({ headSha: OTHER })], workflowRuns: [wfRun({ headSha: OTHER })] });
  assert.equal(r.red, false); assert.match(r.why, /candidate head/);
});

test('reader rejects: the workflow run behind the check run is at a different sha', () => {
  const r = read({ checkRuns: [checkRun()], workflowRuns: [wfRun({ headSha: OTHER })] });
  assert.equal(r.red, false); assert.match(r.why, /declared workflow/);
});

test('reader rejects: a different job name failed', () => {
  const r = read({ checkRuns: [checkRun({ name: 'some-other-job' })], workflowRuns: [wfRun()] });
  assert.equal(r.red, false); assert.match(r.why, /no check run/);
  // the pure classifier does not trust the API's check_name filter
  const { queriedSha, ...other } = checkRun({ name: 'some-other-job' });
  assert.equal(classifyNegativeControl({ control, sha: HEAD, appId: APP, checkRuns: [other], workflowRuns: [wfRun()] }).red, false);
});

test('reader rejects: the job failed but the workflow run did not conclude failure (cancelled)', () => {
  const r = read({ checkRuns: [checkRun()], workflowRuns: [wfRun({ conclusion: 'cancelled' })] });
  assert.equal(r.red, false); assert.match(r.why, /cancelled/);
});

test('reader rejects: missing run', () => {
  const r = read({});
  assert.equal(r.red, false); assert.match(r.why, /no check run/);
  assert.equal(r.run, null);
});

test('reader rejects: same job name from another workflow, another event or another app', () => {
  assert.equal(read({ checkRuns: [checkRun()], workflowRuns: [wfRun({ path: '.github/workflows/ci-test.yml' })] }).red, false);
  assert.equal(read({ checkRuns: [checkRun()], workflowRuns: [wfRun({ event: 'pull_request' })] }).red, false);
  assert.equal(read({ checkRuns: [checkRun({ appId: APP + 1 })], workflowRuns: [wfRun()] }).red, false);
  assert.equal(read({ checkRuns: [checkRun()], workflowRuns: [] }).red, false, 'check run without a linked workflow run');
});

test('reader: the latest dispatch run at the sha decides (a later green rerun is not red)', () => {
  const r = read({
    checkRuns: [checkRun(), checkRun({ conclusion: 'success', checkSuiteId: SUITE + 1 })],
    workflowRuns: [wfRun(), wfRun({ runId: 556, checkSuiteId: SUITE + 1, conclusion: 'success' })],
  });
  assert.equal(r.red, false); assert.equal(r.run.runId, 556);
});

test('classifyNegativeControl is pure and fails closed on bad input', () => {
  assert.throws(() => classifyNegativeControl({ control, sha: 'abc', checkRuns: [], workflowRuns: [] }), M.IncompleteData);
  assert.throws(() => classifyNegativeControl({ control: { ...control, failingJob: '' }, sha: HEAD, checkRuns: [], workflowRuns: [] }), M.IncompleteData);
});

// ------------------------------------------------------------------ the workflow file itself (static)
const wfText = fs.readFileSync(WORKFLOW_FILE, 'utf8');
const body = wfText.split('\n').map((l) => l.replace(/(^|\s)#.*$/, '').replace(/\s+$/, '')).filter((l) => l.trim() !== '');
const block = (key) => { const i = body.findIndex((l) => l === `${key}:`); assert.ok(i >= 0, `top-level ${key}: present`); const out = []; for (let n = i + 1; n < body.length && /^\s/.test(body[n]); n++) out.push(body[n]); return out; };

test('workflow: file name, trigger and job name match the declared control', () => {
  assert.equal(control.workflow, 'c14-negative-control.yml');
  assert.equal(control.event, 'workflow_dispatch');
  const on = block('on');
  assert.deepEqual(on.map((l) => l.trim()), ['workflow_dispatch:'], 'workflow_dispatch is the ONLY trigger (never PR or push CI)');
  assert.ok(!/^\s*(push|pull_request|pull_request_target|schedule|workflow_call|workflow_run|merge_group|release):/m.test(wfText));
  const jobIds = block('jobs').filter((l) => /^ {2}[A-Za-z0-9_-]+:$/.test(l)).map((l) => l.trim().slice(0, -1));
  assert.deepEqual(jobIds, [control.failingJob]);
  const jobNames = block('jobs').filter((l) => /^ {4}name:/.test(l)).map((l) => l.trim().replace(/^name:\s*/, ''));
  assert.ok(jobNames.every((n) => n === control.failingJob), 'the check-run name (job display name, if set) equals failingJob');
});

test('workflow: minimal permissions (contents: read only, no job-level permissions, no secrets)', () => {
  assert.deepEqual(block('permissions').map((l) => l.trim()), ['contents: read']);
  assert.equal(body.filter((l) => /^\s+permissions:/.test(l)).length, 0, 'no job-level permissions');
  assert.ok(!/secrets\./.test(wfText), 'no secrets referenced');
  assert.ok(!/continue-on-error/.test(wfText));
});

test('workflow: every action is pinned by a 40 hex commit sha', () => {
  const uses = body.filter((l) => /^\s*(-\s+)?uses:/.test(l)).map((l) => l.replace(/^\s*(-\s+)?uses:\s*/, ''));
  assert.ok(uses.length >= 1);
  for (const u of uses) assert.match(u, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, u);
});

test('workflow: the criterion 14 bypass scanner reads it and finds no exclusion (adds nothing to the declared list)', () => {
  assert.deepEqual(M.scanWorkflowExclusions(control.workflow, wfText), []);
});

// ------------------------------------------------------------------ the control step (runs the real gates on seeded violations)
const gitHead = () => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();

test('control step at this head: both seeded violations turn the gates red => exit 1', () => {
  const r = runControl({ root, env: { GITHUB_SHA: gitHead() } });
  assert.equal(r.code, 1, r.lines.join('\n'));
  assert.equal(r.red, true);
  assert.ok(r.lines.some((l) => /ci-required aggregate: RED/.test(l)));
  assert.ok(r.lines.some((l) => l.includes(`#${SEEDED_JOB}:continue-on-error`)));
});

test('control step is NOT red (exit 0) when it cannot prove anything', () => {
  assert.equal(runControl({ root, env: {} }).code, 0, 'no GITHUB_SHA: not a run at a known head');
  assert.equal(runControl({ root, env: { GITHUB_SHA: OTHER } }).code, 0, 'checked-out tree is not the run head');
  assert.equal(runControl({ root, env: { GITHUB_SHA: gitHead() }, scan: () => [] }).code, 0, 'a scanner that misses the seeded bypass');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'q093-'));
  const alwaysGreen = path.join(tmp, 'agg.mjs');
  fs.writeFileSync(alwaysGreen, "console.log('ok');\n");
  assert.equal(runControl({ root, env: { GITHUB_SHA: gitHead() }, aggregatePath: alwaysGreen }).code, 0, 'an aggregate that cannot go red');
  const alwaysRed = path.join(tmp, 'red.mjs');
  fs.writeFileSync(alwaysRed, 'process.exitCode = 1;\n');
  assert.equal(runControl({ root, env: { GITHUB_SHA: gitHead() }, aggregatePath: alwaysRed }).code, 0, 'an aggregate that is red even on the clean baseline proves nothing');
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('control CLI exits 1 at this head (the workflow step fails, which is the expected red)', () => {
  const r = spawnSync(process.execPath, [path.join(here, 'c14-negative-control.mjs')], { cwd: root, env: { PATH: process.env.PATH, GITHUB_SHA: gitHead() }, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /NEGATIVE CONTROL RED/);
});
