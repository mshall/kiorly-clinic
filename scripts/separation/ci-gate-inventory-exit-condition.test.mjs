// Q-114 (criterion 14 gap G1 follow-up): a declared exclusion without a usable exit condition is refused.
// "Refused" is the tool's documented contract: a declared `exclusions[]` entry whose exitCondition is missing, empty,
// whitespace-only or not a string is counted in undeclared_exclusions (threshold == 0), so the evidence is never ok and the
// CLI never exits 0; a `reviewedWorkflows[]` acknowledgement without one is invalid input (IncompleteData, exit 3).
// FIXTURE_TESTED only: no remote, no collector run.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from './ci-gate-inventory.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const NOW = new Date('2026-12-27T20:00:00Z');
const SHA = (c) => c.repeat(40);
const HEAD = { clinic: SHA('a'), marketplace: SHA('b'), 'provider-services': SHA('c'), 'backend-components': SHA('d') };
const APP = 15368;
const EX = 'ci.yml#two-service:continue-on-error';
const WHY = 'declared without an exit condition';

function good() {
  const declared = {
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, {
      requiredChecks: ['ci-required'], checkAppId: APP,
      exclusions: [{ id: EX, exitCondition: 'Remove when two-service is stable' }],
    }])),
    negativeControls: M.REPO_KEYS.map((k) => ({ id: `nc-${k}`, repo: k, command: `dispatch nc-${k}`, workflow: 'nc.yml', event: 'workflow_dispatch', failingJob: 'ci-required' })),
  };
  const observed = {
    collectedAtUtc: '2026-12-27T19:00:00Z', source: 'collect',
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, {
      sha: HEAD[k], startCommit: SHA('0'), complete: true,
      checkRuns: [{ name: 'ci-required', conclusion: 'success', headSha: HEAD[k], appId: APP }],
      exclusions: [{ id: EX, kind: 'continue-on-error' }],
      commits: [],
    }])),
    negativeControlRuns: M.REPO_KEYS.map((k, i) => ({ id: `nc-${k}`, repo: k, runId: 100 + i, headSha: HEAD[k], conclusion: 'failure', workflow: 'nc.yml', event: 'workflow_dispatch', failedJobs: ['ci-required'] })),
  };
  return { declared, observed };
}
const measure = (d, o) => M.measure({ declared: d, observed: o, now: NOW, environment: 'LOCAL' });

// Every shape that is not a non-blank string. `delete` is the only variant the Q-092 suite pins.
const MISSING = Symbol('missing');
const BAD = [
  ['missing key', MISSING], ['undefined', undefined], ['null', null],
  ['empty string', ''], ['single space', ' '], ['tabs and newlines', '\t\n \r\n'], ['unicode whitespace (nbsp, em space)', '\u00a0\u2003'],
  ['number', 42], ['zero', 0], ['true', true], ['false', false],
  ['array of a string', ['Remove when two-service is stable']], ['empty array', []],
  ['object', { text: 'Remove when two-service is stable' }], ['empty object', {}],
];
const setExit = (entry, v) => { if (v === MISSING) delete entry.exitCondition; else entry.exitCondition = v; };

test('control: a declared exclusion with a real exit condition measures zero (the refusal below is not vacuous)', () => {
  const { declared, observed } = good();
  const r = measure(declared, observed);
  assert.equal(r.ok, true);
  assert.equal(r.evidence.measured.undeclared_exclusions, 0);
  assert.deepEqual(r.evidence.findings.undeclaredExclusions, []);
});

for (const [name, v] of BAD) {
  test(`refused: declared exclusion with exitCondition ${name} counts in undeclared_exclusions and is never ok`, () => {
    const { declared, observed } = good();
    setExit(declared.repos.clinic.exclusions[0], v);
    const r = measure(declared, observed);
    assert.equal(r.ok, false);
    assert.equal(r.evidence.measured.undeclared_exclusions, 1);
    assert.deepEqual(r.evidence.findings.undeclaredExclusions, [{ repo: 'clinic', id: EX, why: WHY }]);
    assert.notEqual(r.evidence.actual, r.evidence.expected);
  });
}

test('refused in every repo, one finding per repo', () => {
  const { declared, observed } = good();
  M.REPO_KEYS.forEach((k, i) => setExit(declared.repos[k].exclusions[0], BAD[i * 3][1]));
  const r = measure(declared, observed);
  assert.equal(r.evidence.measured.undeclared_exclusions, M.REPO_KEYS.length);
  assert.deepEqual(r.evidence.findings.undeclaredExclusions.map((f) => f.repo), M.REPO_KEYS);
});

test('refused even when the exclusion is declared but not observed (a stale declaration is not silent)', () => {
  const { declared, observed } = good();
  declared.repos.marketplace.exclusions.push({ id: 'ci.yml#lint:continue-on-error', exitCondition: '   ' });
  const r = measure(declared, observed);
  assert.equal(r.ok, false);
  assert.deepEqual(r.evidence.findings.undeclaredExclusions, [{ repo: 'marketplace', id: 'ci.yml#lint:continue-on-error', why: WHY }]);
});

test('CLI: --input with a blank or missing exit condition exits 1 (never 0) and records the finding', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'q114-'));
  const w = (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const cli = async (declared, observed) => {
    const out = path.join(dir, 'e.json');
    const code = await M.main(['--declared', w('d.json', declared), '--input', w('o.json', observed), '--now', NOW.toISOString(), '--out', out], { out: () => {} });
    return { code, ev: JSON.parse(fs.readFileSync(out, 'utf8')) };
  };
  const ok = good();
  assert.equal((await cli(ok.declared, ok.observed)).code, 0);
  for (const v of [MISSING, '', '  \t', 7, null]) {
    const { declared, observed } = good();
    setExit(declared.repos['provider-services'].exclusions[0], v);
    const { code, ev } = await cli(declared, observed);
    assert.equal(code, 1, `exit code for ${String(v === MISSING ? 'missing' : JSON.stringify(v))}`);
    assert.equal(ev.measured.undeclared_exclusions, 1);
    assert.equal(ev.findings.undeclaredExclusions[0].why, WHY);
  }
});

test('reviewedWorkflows acknowledgement without a usable exit condition is invalid input (IncompleteData, exit 3)', async () => {
  const ack = { file: 'release.yml', blobSha: SHA('f'), reason: 'tag-only release trigger reviewed', exitCondition: 'Remove when the release moves to workflow_dispatch' };
  const KEEP = Symbol('keep');
  const withAck = (v) => {
    const g = good(); const a = { ...ack }; if (v !== KEEP) setExit(a, v);
    g.declared.repos['backend-components'].reviewedWorkflows = [a];
    g.observed.repos['backend-components'].exclusions.push({ id: 'release.yml#unscannable-reviewed', kind: 'unscannable-reviewed' });
    return g;
  };
  const okCase = withAck(KEEP);
  assert.equal(measure(okCase.declared, okCase.observed).ok, true);
  for (const [name, v] of BAD) {
    const { declared, observed } = withAck(v);
    assert.ok(M.validateInput(declared, observed).some((p) => /backend-components: declared\.reviewedWorkflows entries need .*exitCondition/.test(p)), name);
    assert.throws(() => measure(declared, observed), M.IncompleteData, name);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'q114-'));
  const w = (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const { declared, observed } = withAck('');
  const err = console.error; console.error = () => {};
  try {
    assert.equal(await M.main(['--declared', w('d.json', declared), '--input', w('o.json', observed), '--now', NOW.toISOString()], { out: () => {} }), 3);
  } finally { console.error = err; }
});

test('the committed declared file has a usable exit condition on every exclusion and acknowledgement', () => {
  const declared = JSON.parse(fs.readFileSync(path.join(here, '..', '..', '_docs', 'separation', 'ah-c2-c14-declared.json'), 'utf8'));
  const observed = {
    collectedAtUtc: '2026-12-27T19:00:00Z', source: 'collect',
    repos: Object.fromEntries(M.REPO_KEYS.map((k) => {
      const d = declared.repos[k];
      const ids = [...d.exclusions.map((e) => e.id), ...(d.reviewedWorkflows ?? []).map((e) => `${e.file}#unscannable-reviewed`)];
      return [k, { sha: HEAD[k], startCommit: SHA('0'), complete: true, commits: [],
        checkRuns: d.requiredChecks.map((name) => ({ name, conclusion: 'success', headSha: HEAD[k], appId: d.checkAppId })),
        exclusions: ids.map((id) => ({ id, kind: 'declared' })) }];
    })),
    negativeControlRuns: [],
  };
  const r = measure(declared, observed);
  assert.equal(r.evidence.measured.undeclared_exclusions, 0);
  assert.deepEqual(r.evidence.findings.undeclaredExclusions, []);
  // the same file with one exit condition blanked is refused
  const blanked = JSON.parse(JSON.stringify(declared));
  blanked.repos.clinic.exclusions[0].exitCondition = ' ';
  assert.deepEqual(measure(blanked, observed).evidence.findings.undeclaredExclusions, [{ repo: 'clinic', id: declared.repos.clinic.exclusions[0].id, why: WHY }]);
});
