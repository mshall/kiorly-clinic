// Tests for the SHADOW G+11 expected-check manifest evaluator (scripts/ci/expected-check-verdict.mjs).
// Runs the WS-M doc fixtures NF-18..NF-25 (8 fixtures: 3 via real exact-head-gate functions on main, 5 via the new evaluator),
// explicitly accounts for NF-26..NF-29 as NOT RUN (B+4 kiorly.evidence-reuse.v1 verifier absent on main), and never touches network or GitHub.
// Self-contained for ci-test.yml `ci-required` sparse checkout (scripts/ci, .githooks, scripts/install-git-hooks.sh only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateManifest, evaluateProtectedPaths, evaluateExpectedChecks } from './expected-check-verdict.mjs';
import { evaluateCandidateBinding, evaluateBaseFreshness } from './exact-head-gate.mjs';

const FIXTURES = JSON.parse(readFileSync(new URL('./fixtures/v223-manifest-nf-fixtures.json', import.meta.url), 'utf8'));
const REAL_MANIFEST = JSON.parse(readFileSync(new URL('./expected-checks.json', import.meta.url), 'utf8'));
const SCRIPT = fileURLToPath(new URL('./expected-check-verdict.mjs', import.meta.url));
const B = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

const applyMap = (obj, mapping = {}) => {
  const out = structuredClone(obj);
  for (const [path, rawVal] of Object.entries(mapping)) {
    const parts = path.split('.');
    let cur = out;
    for (let i = 0; i < parts.length - 1; i++) {
      if (cur === null || typeof cur !== 'object') throw new Error(`bad fixture path ${path}`);
      if (cur[parts[i]] === undefined) cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = rawVal === null ? undefined : structuredClone(rawVal);
  }
  return out;
};

const callTarget = (fnName, input) => {
  if (fnName === 'evaluateCandidateBinding') return evaluateCandidateBinding(input);
  if (fnName === 'evaluateBaseFreshness') return evaluateBaseFreshness(input);
  return evaluateExpectedChecks(input);
};

const assertExpectation = (got, exp, label) => {
  assert.equal(got.ok, exp.ok, `${label}: expected ok=${exp.ok}, got problems=${JSON.stringify(got.problems)} codes=${JSON.stringify(got.codes)}`);
  if (exp.problemMustMatch) assert.ok(got.problems.join(' | ').includes(exp.problemMustMatch), `${label}: problems "${got.problems.join(' | ')}" must match "${exp.problemMustMatch}"`);
  if (exp.reasonCode) {
    assert.equal(got.reasonCode, exp.reasonCode, `${label}: reasonCode`);
    assert.ok(got.codes.includes(exp.reasonCode), `${label}: codes include reasonCode`);
  }
  if (exp.mustNameJob) assert.ok(got.missing.includes(exp.mustNameJob) && got.problems.some((p) => p.includes(exp.mustNameJob)), `${label}: missing job ${exp.mustNameJob} named`);
};

test('real Clinic scripts/ci/expected-checks.json is schema-valid and evaluates ci-test.yml needs shape correctly', () => {
  assert.deepEqual(validateManifest(REAL_MANIFEST), { ok: true, errors: [] });
  const base = { manifest: REAL_MANIFEST, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, fileList: [] };
  // code=false (docs-only): ci_test skipped allowed, changes success required
  const docs = evaluateExpectedChecks({ ...base, needs: { changes: { result: 'success' }, ci_test: { result: 'skipped' } }, recomputedSelectors: { code: false } });
  assert.equal(docs.ok, true, JSON.stringify(docs));
  // code=true: ci_test skipped fails; missing ci_test fails; changes failure fails
  const skipped = evaluateExpectedChecks({ ...base, needs: { changes: { result: 'success' }, ci_test: { result: 'skipped' } }, recomputedSelectors: { code: true } });
  assert.equal(skipped.ok, false);
  assert.equal(skipped.reasonCode, 'SELECTED_AND_SKIPPED');
  const missing = evaluateExpectedChecks({ ...base, needs: { changes: { result: 'success' } }, recomputedSelectors: { code: true } });
  assert.equal(missing.ok, false);
  assert.equal(missing.reasonCode, 'MISSING_REQUIRED_CHECK');
  assert.ok(missing.missing.includes('ci_test'));
  const changesFail = evaluateExpectedChecks({ ...base, needs: { changes: { result: 'failure' }, ci_test: { result: 'skipped' } }, recomputedSelectors: { code: false } });
  assert.equal(changesFail.ok, false);
});

test('WS-M fixtures executed now (NF-18..NF-25): negative, positive control and variants all match expected', (t) => {
  const runnable = FIXTURES.filter((f) => f.targetFunction || f.input.manifest);
  assert.deepEqual(runnable.map((f) => f.id), ['NF-18', 'NF-19', 'NF-20', 'NF-21', 'NF-22', 'NF-23', 'NF-24', 'NF-25']);
  for (const f of runnable) {
    t.test(`${f.id}: ${f.scenario.slice(0, 70)}`, () => {
      const fnName = f.targetFunction || 'evaluateExpectedChecks';
      assertExpectation(callTarget(fnName, f.input), f.expected, `${f.id} negative`);
      const pos = callTarget(fnName, applyMap(f.input, f.positiveControl.mutate));
      assertExpectation(pos, f.positiveControl.expected, `${f.id} positive control`);
      for (const v of f.variants || []) {
        assertExpectation(callTarget(fnName, applyMap(f.input, v.override)), v.expected, `${f.id} variant ${v.name}`);
      }
    });
  }
});

test('non-vacuity: the two fixture positive controls as originally drafted (without consistency repair) are refused', () => {
  const byId = Object.fromEntries(FIXTURES.map((f) => [f.id, f]));
  // NF-23 original mutate omitted needs.changes.outputs.code: leaves spoofed "false" while recomputed code=true
  const m23 = structuredClone(byId['NF-23'].positiveControl.mutate);
  delete m23['needs.changes.outputs.code'];
  const r23 = evaluateExpectedChecks(applyMap(byId['NF-23'].input, m23));
  assert.equal(r23.ok, false);
  // NF-24 original mutate omitted needs.api-integration: leaves selected api-integration absent
  const m24 = structuredClone(byId['NF-24'].positiveControl.mutate);
  delete m24['needs.api-integration'];
  const r24 = evaluateExpectedChecks(applyMap(byId['NF-24'].input, m24));
  assert.equal(r24.ok, false);
  assert.ok(r24.missing.includes('api-integration'));
});

test('fixture accounting: 8 run and pass above, 4 NF-26..NF-29 CANNOT run yet and are never silently passed or skipped', () => {
  const cannotIds = FIXTURES.filter((f) => f.input.reuseRecord).map((f) => f.id);
  assert.deepEqual(cannotIds, ['NF-26', 'NF-27', 'NF-28', 'NF-29']);
  const reasons = {
    'NF-26': 'B+4 kiorly.evidence-reuse.v1 verifier is not built on origin/main (no script in scripts/ implements or verifies kiorly.evidence-reuse.v1; scripts/ci/V223_WS_A_reuse.mjs is schema kiorly.merge-candidate/2, a different contract).',
    'NF-27': 'B+4 kiorly.evidence-reuse.v1 verifier is not built on origin/main, AND fixture uses proposed schema fields (selection_snapshot_digest / consumerPolicy.allowedScopes) not in any committed schema.',
    'NF-28': 'B+4 kiorly.evidence-reuse.v1 verifier is not built on origin/main, AND fixture uses proposed schema fields (service_profile_digest / expectedServiceProfileDigest) not in any committed schema.',
    'NF-29': 'B+4 kiorly.evidence-reuse.v1 verifier is not built on origin/main (workflow.event / app_id / completed_at vs merged_at cut-off evaluation belongs to that unbuilt verifier).',
  };
  assert.deepEqual(Object.keys(reasons).sort(), cannotIds.slice().sort());
  for (const f of FIXTURES.filter((x) => cannotIds.includes(x.id))) {
    assert.equal(f.input.reuseRecord.schema, 'kiorly.evidence-reuse.v1');
    assert.equal(f.input.manifest, undefined);
    // passing a foreign reuse schema to the G+11 evaluator must fail closed, never pass
    const r = evaluateExpectedChecks(f.input);
    assert.equal(r.ok, false, `${f.id} foreign schema must not pass manifest evaluator`);
  }
  const allIds = FIXTURES.map((f) => f.id);
  const covered = [...runnableIds(), ...cannotIds].sort();
  assert.deepEqual(covered, allIds.slice().sort());
  console.log('NF_FIXTURE_ACCOUNTING ' + JSON.stringify({ executedAndPassing: runnableIds(), cannotRunYet: reasons }));

  function runnableIds() { return FIXTURES.filter((f) => f.targetFunction || f.input.manifest).map((f) => f.id); }
});

test('design NF-01 and NF-12: protected paths require risk-3 two-distinct-reviewer record bound to exact head', () => {
  const head = '1'.repeat(40);
  const fileList = ['scripts/ci/changed-zones.mjs'];
  const unreviewed = evaluateExpectedChecks({
    manifest: REAL_MANIFEST, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, headSha: head,
    fileList, needs: { changes: { result: 'success' }, ci_test: { result: 'success' } }, recomputedSelectors: { code: true },
  });
  assert.equal(unreviewed.ok, false);
  assert.ok(unreviewed.codes.includes('PROTECTED_PATH_REVIEW_REQUIRED'));
  const goodReview = { risk: 3, reviewers: ['deepseek', 'claude-independent'], headSha: head };
  const reviewed = evaluateExpectedChecks({
    manifest: REAL_MANIFEST, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, headSha: head, author: 'kimi', fileList,
    reviewRecord: goodReview, needs: { changes: { result: 'success' }, ci_test: { result: 'success' } }, recomputedSelectors: { code: true },
  });
  assert.equal(reviewed.ok, true, JSON.stringify(reviewed));
  for (const badReview of [
    { risk: 3, reviewers: ['deepseek', 'deepseek'], headSha: head }, // not distinct
    { risk: 3, reviewers: ['deepseek', 'kimi'], headSha: head, author: 'kimi' }, // self-review field below handled via author arg
    { risk: 2, reviewers: ['deepseek', 'claude-independent'], headSha: head }, // wrong risk
    { risk: 3, reviewers: ['deepseek', 'claude-independent'], headSha: '2'.repeat(40) }, // wrong head
  ]) {
    const r = evaluateProtectedPaths({ fileList, manifest: REAL_MANIFEST, reviewRecord: badReview, headSha: head, author: badReview.author });
    assert.equal(r.ok, false, JSON.stringify(badReview));
  }
  assert.equal(evaluateProtectedPaths({ fileList: ['apps/web/src/a.ts'], manifest: REAL_MANIFEST, headSha: head }).ok, true);
});

test('design NF-02, NF-03, NF-04, NF-13: missing, renamed, hidden subordinate failure and unknown conclusions fail', () => {
  const base = { manifest: REAL_MANIFEST, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, fileList: [], recomputedSelectors: { code: true } };
  // NF-03 rename ci_test -> ci_test-x: both missing old name and unexpected new name
  const renamed = evaluateExpectedChecks({ ...base, needs: { changes: { result: 'success' }, 'ci_test-x': { result: 'success' } } });
  assert.equal(renamed.ok, false);
  assert.ok(renamed.codes.includes('MISSING_REQUIRED_CHECK'));
  assert.ok(renamed.codes.includes('UNEXPECTED_CHECK'));
  // NF-04 ci-required success while a manifest-always subordinate failed: build manifest including subordinate in always
  const m = structuredClone(REAL_MANIFEST);
  m.always.push('two-service');
  const hid = evaluateExpectedChecks({ ...base, manifest: m, needs: { changes: { result: 'success' }, ci_test: { result: 'success' }, 'two-service': { result: 'failure' } } });
  assert.equal(hid.ok, false);
  // NF-13 unknown/non-success conclusions on required job
  for (const res of ['neutral', 'stale', 'action_required', 'weird', '', undefined, null, 'cancelled', 'timed_out']) {
    const r = evaluateExpectedChecks({ ...base, needs: { changes: { result: 'success' }, ci_test: { result: res } }, recomputedSelectors: { code: true } });
    assert.equal(r.ok, false, `result ${String(res)} must fail`);
  }
});

test('unselected selectable job with skipped or success passes, but any non-success run result fails closed', () => {
  const base = { manifest: REAL_MANIFEST, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, fileList: [], recomputedSelectors: { code: false } };
  for (const okRes of ['skipped', 'success']) {
    const r = evaluateExpectedChecks({ ...base, needs: { changes: { result: 'success' }, ci_test: { result: okRes } } });
    assert.equal(r.ok, true, `${okRes} unselected should pass`);
  }
  for (const badRes of ['failure', 'neutral', 'cancelled', 'timed_out', 'weird', '', undefined]) {
    const r = evaluateExpectedChecks({ ...base, needs: { changes: { result: 'success' }, ci_test: { result: badRes } } });
    assert.equal(r.ok, false, `unselected result ${String(badRes)} must fail`);
    assert.ok(r.codes.includes('UNKNOWN_CONCLUSION'));
  }
});

test('design NF-15, NF-16 and malformed inputs: manifest schema validation, stale policy version and total fail-closed', () => {
  const m = structuredClone(REAL_MANIFEST);
  m.exclusions.push({ check: 'ci_test', when: 'scope=docs-only', approvedBy: 'rec-1' }); // missing reason
  assert.equal(validateManifest(m).ok, false);
  const r15 = evaluateExpectedChecks({ manifest: m, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, fileList: [], needs: {}, recomputedSelectors: { code: false } });
  assert.equal(r15.ok, false);
  assert.equal(r15.reasonCode, 'MANIFEST_SCHEMA_INVALID');
  const m2 = structuredClone(REAL_MANIFEST);
  m2.exclusions.push({ check: 'ci_test', when: 'scope=docs-only', reason: '', approvedBy: 'rec-1' }); // empty reason
  assert.equal(validateManifest(m2).ok, false);
  // NF-16 policyVersion mismatch
  const stalePolicy = evaluateExpectedChecks({
    manifest: REAL_MANIFEST, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, policyVersion: 99,
    fileList: [], needs: { changes: { result: 'success' } }, recomputedSelectors: { code: false },
  });
  assert.equal(stalePolicy.ok, false);
  assert.ok(stalePolicy.codes.includes('STALE_POLICY'));
  // selector value non-boolean / missing fails closed, never treated as false
  const badSel = evaluateExpectedChecks({ manifest: REAL_MANIFEST, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, fileList: [], needs: { changes: { result: 'success' }, ci_test: { result: 'skipped' } }, recomputedSelectors: {} });
  assert.equal(badSel.ok, false);
  assert.ok(badSel.codes.includes('SELECTOR_NOT_RECOMPUTED'));
  // untrusted manifest source fails even when needs all pass
  const prSrc = evaluateExpectedChecks({ manifest: REAL_MANIFEST, manifestSource: 'pr', manifestFromBaseSha: B, baseSha: B, fileList: [], needs: { changes: { result: 'success' }, ci_test: { result: 'success' } }, recomputedSelectors: { code: true } });
  assert.equal(prSrc.ok, false);
  assert.equal(prSrc.reasonCode, 'UNTRUSTED_MANIFEST_SOURCE');
  // garbage never throws, always returns ok:false
  for (const bad of [null, undefined, {}, 42, 'x', { manifest: null }]) {
    let r; assert.doesNotThrow(() => { r = evaluateExpectedChecks(bad); });
    assert.equal(r.ok, false);
  }
});

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' }, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

test('CLI: --base-ref reads committed base manifest via git show (not PR working-tree file); unreadable/malformed inputs exit non-zero', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'v223-manifest-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'repo');
  mkdirSync(join(repo, 'scripts/ci'), { recursive: true });
  const emptyHooks = join(dir, 'empty-hooks');
  mkdirSync(emptyHooks, { recursive: true });
  git(repo, ['init', '-q']);
  writeFileSync(join(repo, 'scripts/ci/expected-checks.json'), JSON.stringify(REAL_MANIFEST, null, 2) + '\n');
  git(repo, ['add', 'scripts/ci/expected-checks.json']);
  git(repo, ['-c', `core.hooksPath=${emptyHooks}`, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'base']);
  const baseSha = git(repo, ['rev-parse', 'HEAD']);
  const inputGood = { baseSha, fileList: [], needs: { changes: { result: 'success' } }, recomputedSelectors: { code: false } };
  const goodPath = join(dir, 'in-good.json');
  writeFileSync(goodPath, JSON.stringify(inputGood));
  const runCli = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: repo, encoding: 'utf8' });
  const r0 = runCli(['--base-ref', 'HEAD', '--input', goodPath]);
  assert.equal(r0.status, 0, `expected exit 0, got ${r0.status}: ${r0.stderr}`);

  // Untrusted working-tree manifest edit must NOT affect --base-ref evaluation: loosen working tree to empty always/selectable, then run code=true missing ci_test
  const loose = { ...REAL_MANIFEST, always: [], selectable: {} };
  writeFileSync(join(repo, 'scripts/ci/expected-checks.json'), JSON.stringify(loose));
  const badIn = join(dir, 'in-bad.json');
  writeFileSync(badIn, JSON.stringify({ baseSha, fileList: [], needs: { changes: { result: 'success' } }, recomputedSelectors: { code: true } }));
  const rLooseTree = runCli(['--base-ref', 'HEAD', '--input', badIn]);
  assert.equal(rLooseTree.status, 1, `base manifest must still refuse missing ci_test: ${rLooseTree.stdout} ${rLooseTree.stderr}`);

  // Unreadable / malformed manifest and input files all fail non-zero (never exit 0)
  const badJson = join(dir, 'bad.json');
  writeFileSync(badJson, '{ not json');
  const nonZeroCases = [
    ['--manifest', join(dir, 'does-not-exist.json'), '--input', goodPath],
    ['--manifest', badJson, '--input', goodPath],
    ['--manifest', join(repo, 'scripts/ci/expected-checks.json'), '--input', join(dir, 'missing-input.json')],
    ['--manifest', join(repo, 'scripts/ci/expected-checks.json'), '--input', badJson],
    ['--base-ref', 'does-not-exist-ref', '--input', goodPath],
    [],
  ];
  for (const args of nonZeroCases) {
    const r = runCli(args);
    assert.ok(r.status !== 0, `args ${JSON.stringify(args)} must exit non-zero, got 0 (stdout ${r.stdout})`);
  }
});

test('DeepSeek F1/F2: no-needs mode requires valid record+current binding and still enforces policyVersion and protected paths', () => {
  const H = '1'.repeat(40);
  const B2 = '2'.repeat(40);
  const T1 = '3'.repeat(40);
  const rec = { headSha: H, baseSha: B, mergeTreeHash: T1 };
  const cur = { headSha: H, baseSha: B, mergeTreeHash: T1 };
  // F1: empty / needs-less input without record+current must NEVER return ok:true
  const bare = { manifest: REAL_MANIFEST, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, headSha: H };
  assert.equal(evaluateExpectedChecks(bare).ok, false);
  assert.equal(evaluateExpectedChecks({ manifest: REAL_MANIFEST, manifestSource: 'base' }).ok, false);
  // speculative enabled without record/current must fail
  const mSpec = structuredClone(REAL_MANIFEST);
  mSpec.speculativePolicy = { enabled: true };
  const spNoBind = evaluateExpectedChecks({ manifest: mSpec, manifestSource: 'base', manifestFromBaseSha: B, candidateKind: 'speculative', attemptedEffect: 'qualify-candidate-only' });
  assert.equal(spNoBind.ok, false);
  // valid binding without needs -> passes (explicit binding-only mode)
  const bindOk = evaluateExpectedChecks({ ...bare, record: rec, current: cur });
  assert.equal(bindOk.ok, true, JSON.stringify(bindOk));
  // F2: policyVersion mismatch and protected paths still evaluated in no-needs mode
  assert.equal(evaluateExpectedChecks({ ...bare, record: rec, current: cur, policyVersion: 99 }).ok, false);
  assert.equal(evaluateExpectedChecks({ ...bare, record: { ...rec, policyVersion: 99 }, current: cur }).ok, false);
  const protNoNeeds = evaluateExpectedChecks({ ...bare, record: rec, current: cur, fileList: ['scripts/ci/x.mjs'], headSha: H, author: 'kimi' });
  assert.equal(protNoNeeds.ok, false);
  assert.ok(protNoNeeds.codes.includes('PROTECTED_PATH_REVIEW_REQUIRED'));
});

test('DeepSeek F3: protected review fileList, exact head, dual-author and normalized identity checks fail closed', () => {
  const H = '1'.repeat(40);
  const baseNeeds = { manifest: REAL_MANIFEST, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, needs: { changes: { result: 'success' }, ci_test: { result: 'success' } }, recomputedSelectors: { code: true }, headSha: H, author: 'kimi' };
  // missing or non-array fileList in needs mode fails
  for (const bad of [undefined, null, 'scripts/ci/x.mjs', {}, 42]) {
    const inp = { ...baseNeeds };
    if (bad !== undefined) inp.fileList = bad;
    assert.equal(evaluateExpectedChecks(inp).ok, false, `fileList ${String(bad)} must fail in needs mode`);
  }
  // non-array fileList rejected even in binding-only mode
  assert.equal(evaluateProtectedPaths({ fileList: 'scripts/ci/x.mjs', manifest: REAL_MANIFEST, reviewRecord: null }).ok, false);
  // protected touched: input.headSha omitted fails even with valid reviewRecord headSha
  const rr = { risk: 3, reviewers: ['deepseek', 'claude-independent'], headSha: H };
  const noHead = evaluateProtectedPaths({ fileList: ['scripts/ci/x.mjs'], manifest: REAL_MANIFEST, reviewRecord: rr, headSha: undefined, author: 'kimi' });
  assert.equal(noHead.ok, false);
  // explicit author cannot hide record.author self-review
  const selfHide = evaluateExpectedChecks({ ...baseNeeds, fileList: ['scripts/ci/x.mjs'], author: 'someone-else', reviewRecord: { ...rr, reviewers: ['kimi', 'deepseek'], author: 'kimi' } });
  assert.equal(selfHide.ok, false);
  // case and whitespace normalization on author and distinctness
  assert.equal(evaluateProtectedPaths({ fileList: ['scripts/ci/x.mjs'], manifest: REAL_MANIFEST, reviewRecord: { ...rr, reviewers: ['Kimi', 'deepseek'] }, headSha: H, author: 'kimi' }).ok, false);
  assert.equal(evaluateProtectedPaths({ fileList: ['scripts/ci/x.mjs'], manifest: REAL_MANIFEST, reviewRecord: { ...rr, reviewers: ['kimi ', 'deepseek'] }, headSha: H, author: 'kimi' }).ok, false);
  assert.equal(evaluateProtectedPaths({ fileList: ['scripts/ci/x.mjs'], manifest: REAL_MANIFEST, reviewRecord: { ...rr, reviewers: ['deepseek', 'DeepSeek'] }, headSha: H, author: 'kimi' }).ok, false);
  // unknown author cannot accept a protected-path review
  const noAuthor = evaluateProtectedPaths({ fileList: ['scripts/ci/x.mjs'], manifest: REAL_MANIFEST, reviewRecord: rr, headSha: H });
  assert.equal(noAuthor.ok, false);
  // valid normalized non-author 2-reviewer record passes
  assert.equal(evaluateProtectedPaths({ fileList: ['scripts/ci/x.mjs'], manifest: REAL_MANIFEST, reviewRecord: rr, headSha: H, author: 'Kimi ' }).ok, true);
});

test('DeepSeek F4 (note): boolean false in changes.outputs.code is also flagged as spoof when recomputed code is true', () => {
  const r = evaluateExpectedChecks({
    manifest: REAL_MANIFEST, manifestSource: 'base', manifestFromBaseSha: B, baseSha: B, fileList: [],
    needs: { changes: { result: 'success', outputs: { code: false } }, ci_test: { result: 'success' } }, recomputedSelectors: { code: true },
  });
  assert.equal(r.ok, false);
  assert.ok(r.codes.includes('SELECTOR_SPOOF_OR_SELECTED_AND_SKIPPED'));
});

test('DeepSeek F3 CLI: CLI refuses needs input that omits fileList array with non-zero exit', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'v223-cli-filelist-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const inPath = join(dir, 'in.json');
  writeFileSync(inPath, JSON.stringify({ manifestSource: 'base', needs: { changes: { result: 'success' } }, recomputedSelectors: { code: false } }));
  const r = spawnSync(process.execPath, [SCRIPT, '--manifest', fileURLToPath(new URL('./expected-checks.json', import.meta.url)), '--input', inPath], { encoding: 'utf8' });
  assert.ok(r.status !== 0, `CLI without fileList must exit non-zero, got ${r.status} ${r.stdout}`);
});
