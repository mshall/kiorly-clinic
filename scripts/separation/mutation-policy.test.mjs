/**
 * Q-938 unit tests for the section-17 mutation policy runner (`mutation-policy.mjs`), rev 3. FIXTURE_TESTED: offline,
 * fake harness (no real mutation run here; the real-suite measurements are in the Q-938 evidence note), temp evidence
 * dirs, no writes to the checkout, no network, no database.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { MUTANTS, TEST_FILES } from './ah-c2-q522-mutation-check.mjs';
import {
  ROOT, EXIT, POLICY_TOOL, THRESHOLD, acquireOneClaim, canonicalJson, changedSuiteFiles, claimIsActive, computeKey, computeMutantSpans, loadEvidence,
  measureResources, mutantFile, parseArgs, partitionIds, reclaimStaleLock, runPolicy, scopeFor, sortIds, validateRunRecord, withClaimLock,
} from './mutation-policy.mjs';

const FIXED_NOW = new Date('2026-12-31T08:10:00.000Z');
const OK_RESOURCES = { load1: 1.5, freeGiB: 220, memFreeGiB: 12, ncpu: 8, gate: { ok: true, reasons: [] } };
const ALL = sortIds(MUTANTS.map((m) => m.id));
const mkTmp = (prefix = 'q938-policy-') => mkdtempSync(join(tmpdir(), prefix));
const close = (d) => rmSync(d, { recursive: true, force: true });
/** A string that the mutant's real requiredNamedTest regex accepts (so fake evidence passes the same validation as real evidence). */
function requiredName(id) {
  const m = MUTANTS.find((x) => x.id === id);
  for (const alt of String(m.requiredNamedTest.source).split('|')) {
    const lit = alt.replace(/\\(.)/g, '$1');
    if (m.requiredNamedTest.test(lit)) return lit;
  }
  return 'x';
}

function fakeHarness(opts = {}) {
  const calls = [];
  const fn = ({ root, ids }) => {
    calls.push([...ids]);
    if (opts.noJson) return { status: opts.status ?? 2, wallMs: 5, stdout: '', stderr: 'setup', evidence: null };
    if (opts.mutate) opts.mutate(root);
    const baseline = opts.baseline ?? { status: 0, tests: 293, pass: 293, fail: 0, wallMs: 1000 };
    const baselineFailure = opts.baselineFailure ?? null;
    const setupError = opts.setupError ?? null;
    const summary = { ok: opts.ok ?? true, allScratchRestored: opts.allScratchRestored ?? true, rootFilesUnchanged: opts.rootFilesUnchanged ?? true, manifestUnchangedInScratch: opts.manifestUnchangedInScratch ?? true };
    const mutants = baselineFailure || setupError ? [] : ids.map((id) => {
      if (opts.incompleteId === id) return { id, killed: false, expectedNamedTestFailed: false, namedTests: [], failedTests: [], failCount: 0, passCount: null, tests: null, status: null, wallMs: 10 };
      const killed = opts.killed ? opts.killed(id) : true;
      const named = opts.named ? opts.named(id) : killed;
      return { id, killed, expectedNamedTestFailed: named, namedTests: named ? [requiredName(id)] : [], failedTests: killed ? [requiredName(id)] : [], failCount: killed ? 1 : 0, passCount: 293, tests: 293, status: 0, wallMs: 10 };
    });
    const anyNotKilled = mutants.some((m) => !(m.killed === true && m.expectedNamedTestFailed === true && m.namedTests.length > 0));
    return { status: opts.status ?? (baselineFailure ? 1 : anyNotKilled ? 1 : 0), wallMs: 100, evidence: { mutants, baseline, setupError, baselineFailure, summary } };
  };
  return { fn, calls };
}
function changedReturn(files) { return () => ({ mergeBase: 'test-merge-base', changedSuiteFiles: files, selfChanged: [] }); }
function baseDeps(overrides = {}) {
  let n = 0;
  return { root: ROOT, resources: () => OK_RESOURCES, findMailboxClaim: () => [], skipMailboxCheck: true, now: () => FIXED_NOW, runId: () => `test-run-${++n}`, ...overrides };
}
const optsFor = (evidenceDir, extra = {}) => ({ mode: 'free' in extra ? extra.mode : 'changed', base: 'origin/main', evidenceDir, ...extra });
const VERIFY = 'scripts/separation/ah-c2-verify.mjs';
const CHANGED_VERIFY = changedReturn([VERIFY]);

// ---------------------------------------------------------------- pure helpers
test('parseArgs: defaults and valid forms; bad shards/values/unknown flags refused', () => {
  assert.deepEqual(parseArgs([]), { ok: true, mode: 'changed', base: 'origin/main', shard: null, evidenceDir: null, out: null, json: false, list: false, selfCheck: false, help: false, requireFresh: false });
  assert.deepEqual(parseArgs(['--full', '--base', 'HEAD~2', '--shard', '2/3', '--json', '--list', '--evidence-dir', '/tmp/e', '--out', '/tmp/o.json']), { ok: true, mode: 'full', base: 'HEAD~2', shard: { index: 1, count: 3 }, evidenceDir: '/tmp/e', out: '/tmp/o.json', json: true, list: true, selfCheck: false, help: false, requireFresh: false });
  assert.equal(parseArgs(['--full', '--require-fresh']).requireFresh, true);
  for (const bad of [['--shard', '0/2'], ['--shard', '3/2'], ['--shard', '1'], ['--shard', 'a/b'], ['--base'], ['--base', '--json'], ['--evidence-dir'], ['--unknown'], ['x']]) {
    const p = parseArgs(bad);
    assert.equal(p.ok, false, JSON.stringify(bad));
    assert.match(p.message, /missing value|unknown argument|--shard/, JSON.stringify(bad));
  }
});

test('canonicalJson order-independent; computeKey v3 covers mutated files, tests, whole suite input tree, tool and runtime (platform/arch/Node/NODE_OPTIONS)', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: 2, c: 3 } }), canonicalJson({ a: { c: 3, d: 2 }, b: 1 }));
  assert.notEqual(canonicalJson({ a: 1 }), canonicalJson({ a: 2 }));
  const a = computeKey(ROOT); const b = computeKey(ROOT);
  assert.match(a.key, /^[0-9a-f]{64}$/); assert.equal(a.key, b.key);
  assert.equal(a.payload.schema, 'kiorly.mutation-key/4');
  assert.equal(a.payload.mutatedFiles.length, 4); assert.equal(a.payload.testFiles.length, 10);
  assert.ok(a.payload.suiteTrees.scriptsSeparation.files >= 200, 'scripts/separation tree hashed');
  assert.ok(a.payload.suiteTrees.docsSeparation.files >= 300, '_docs/separation tree hashed');
  assert.match(a.payload.suiteTrees.scriptsSeparation.sha256, /^[0-9a-f]{64}$/);
  assert.match(a.payload.suiteTrees.docsSeparation.sha256, /^[0-9a-f]{64}$/);
  assert.equal(a.payload.tool.policy, POLICY_TOOL); assert.match(a.payload.tool.policySha256, /^[0-9a-f]{64}$/);
  assert.equal(a.payload.tool.harness.tool, 'ah-c2-q522-mutation-check/1');
  assert.equal(a.payload.tool.policy, 'kiorly-mutation-policy/3');
  assert.equal(a.payload.configuration.threshold, THRESHOLD); assert.equal(a.payload.configuration.requiredMutants.length, 6);
  assert.equal(a.payload.runtime.platform, process.platform); assert.equal(a.payload.runtime.arch, process.arch); assert.equal(a.payload.runtime.node, process.version);
  const oldNodeOptions = process.env.NODE_OPTIONS;
  try {
    delete process.env.NODE_OPTIONS; const k1 = computeKey(ROOT).key;
    process.env.NODE_OPTIONS = '--max-old-space-size=4096'; const k2 = computeKey(ROOT).key;
    assert.notEqual(k1, k2, 'NODE_OPTIONS must be part of the key');
  } finally { if (oldNodeOptions === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = oldNodeOptions; }
});

test('key changes and restores for harness, mutated file, test file, helper module and suite fixture', () => {
  const tmp = mkTmp('q938-key-');
  try {
    const baseKey = computeKey(ROOT).key;
    mkdirSync(join(tmp, 'scripts'), { recursive: true }); mkdirSync(join(tmp, '_docs'), { recursive: true });
    cpSync(join(ROOT, 'scripts', 'separation'), join(tmp, 'scripts', 'separation'), { recursive: true });
    cpSync(join(ROOT, '_docs', 'separation'), join(tmp, '_docs', 'separation'), { recursive: true });
    assert.equal(computeKey(tmp).key, baseKey, 'identical copies must have the same key');
    const bounce = (relFile, label) => {
      const original = readFileSync(join(tmp, relFile));
      writeFileSync(join(tmp, relFile), Buffer.concat([original, Buffer.from('\n// changed')]));
      assert.notEqual(computeKey(tmp).key, baseKey, `${label} change must change the key`);
      writeFileSync(join(tmp, relFile), original);
      assert.equal(computeKey(tmp).key, baseKey, `${label} restore must restore the key`);
    };
    bounce('scripts/separation/ah-c2-q522-mutation-check.mjs', 'harness');
    bounce(MUTANTS[0].edits[0].file, 'mutated-file');
    bounce(TEST_FILES[0], 'test-file');
    bounce('scripts/separation/ah-c2-evidence-class.mjs', 'helper module');
    bounce('_docs/separation/ah-c2-manifest.json', 'suite fixture');
    bounce('scripts/separation/mutation-policy.mjs', 'policy tool');
  } finally { close(tmp); }
});

test('computeMutantSpans: all 15 edit targets found exactly once; stable sorted order and deterministic partitions', () => {
  const spans = computeMutantSpans(ROOT);
  assert.equal(spans.size, 14); assert.equal([...spans.values()].reduce((n, a) => n + a.length, 0), 15);
  assert.deepEqual(spans.get('M02')[0], { file: VERIFY, start: 23, end: 23 });
  const ordered = sortIds(MUTANTS.map((m) => m.id));
  assert.equal(ordered[0], 'M06'); assert.deepEqual(sortIds([...ordered].reverse()), ordered);
  const files = ordered.map((id) => MUTANTS.find((m) => m.id === id).edits[0].file);
  assert.deepEqual(files, [...files].sort());
  for (const n of [2, 3, 4]) {
    const shards = Array.from({ length: n }, (_, i) => partitionIds(ordered, i, n));
    const union = shards.flat().sort();
    assert.deepEqual(union, [...ordered].sort(), `union of ${n} shards`);
    assert.equal(new Set(union).size, ordered.length, `shards disjoint for ${n}`);
    assert.deepEqual(partitionIds(ordered, 1, n), shards[1], 'same shard reproduced');
  }
});

test('scopeFor: file-level changed-code scope — mutated file → its mutants; test/helper/fixture change → all; none → none', () => {
  assert.deepEqual(scopeFor(MUTANTS, [], 'full'), { selected: ALL, scopeReason: 'full' });
  assert.deepEqual(scopeFor(MUTANTS, [], 'changed'), { selected: [], scopeReason: 'no-suite-input-changed' });
  assert.deepEqual(scopeFor(MUTANTS, [VERIFY], 'changed'), { selected: ['M01', 'M02', 'M04', 'M09'], scopeReason: 'changed-mutated-files' });
  assert.deepEqual(scopeFor(MUTANTS, ['scripts/separation/ah-c2-registration-chain.mjs'], 'changed'), { selected: ['M03', 'M05', 'M07', 'M08', 'M12'], scopeReason: 'changed-mutated-files' });
  assert.deepEqual(scopeFor(MUTANTS, ['scripts/separation/ah-c2-closure-run.mjs'], 'changed'), { selected: ['M06', 'M10', 'M11', 'M05'], scopeReason: 'changed-mutated-files' });
  assert.deepEqual(scopeFor(MUTANTS, [TEST_FILES[0]], 'changed'), { selected: ALL, scopeReason: 'oracle-or-suite-input-changed' });
  assert.deepEqual(scopeFor(MUTANTS, ['scripts/separation/ah-c2-evidence-class.mjs'], 'changed'), { selected: ALL, scopeReason: 'oracle-or-suite-input-changed' });
  assert.deepEqual(scopeFor(MUTANTS, ['_docs/separation/ah-c2-manifest.json'], 'changed'), { selected: ALL, scopeReason: 'oracle-or-suite-input-changed' });
});

// ---------------------------------------------------------------- changed-code scope + honest reporting
test('changed scope runs only the changed file\'s mutants (4 of 14); unexecuted are NOT_RUN; partial run cannot satisfy the full gate', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  try {
    const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY }));
    assert.equal(r.exitCode, EXIT.OK); assert.deepEqual(fake.calls, [['M01', 'M02', 'M04', 'M09']]);
    assert.equal(r.summary.outcome, 'KILLED_ALL'); assert.equal(r.summary.requested, 4); assert.equal(r.summary.executed, 4); assert.equal(r.summary.killed, 4);
    assert.equal(r.scopeReason, 'changed-mutated-files'); assert.equal(r.summary.fullScope, false); assert.equal(r.summary.partialScope, true); assert.equal(r.summary.fullSuiteGateSatisfied, false);
    assert.equal(r.summary.notRun.length, 10);
    assert.ok(r.mutants.filter((m) => m.status === 'NOT_RUN').every((m) => m.reason === 'outside-changed-scope' && m.killed === false));
    const files = readdirSync(evidenceDir).filter((n) => n.endsWith('.json'));
    assert.equal(files.length, 1); assert.match(files[0], /^[0-9a-f]{64}\.run-test-run-1\.json$/);
    const rec = JSON.parse(readFileSync(join(evidenceDir, files[0]), 'utf8'));
    assert.equal(rec.schema, 'kiorly.mutation-evidence/2'); assert.deepEqual(rec.run.executed, ['M01', 'M02', 'M04', 'M09']);
    assert.equal(validateRunRecord(rec, r.key).valid, true);
    assert.ok(!existsSync(join(evidenceDir, `${r.key}.json`)), 'no legacy aggregate evidence written');
  } finally { close(evidenceDir); }
});

test('a test-file change selects all 14 (the suite oracle changed) and can satisfy the full gate only with all 14 killed', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  try {
    const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: changedReturn([TEST_FILES[0]]) }));
    assert.equal(r.exitCode, EXIT.OK); assert.equal(fake.calls[0].length, 14); assert.equal(r.summary.requested, 14);
    assert.equal(r.scopeReason, 'oracle-or-suite-input-changed'); assert.equal(r.summary.fullScope, true);
    assert.equal(r.summary.killed, 14); assert.equal(r.summary.fullSuiteGateSatisfied, true);
  } finally { close(evidenceDir); }
});

test('a diff that touches no suite input selects nothing: NOT_RUN, exit 5 (never a pass), nothing executed', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  try {
    const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: changedReturn([]) }));
    assert.equal(r.exitCode, EXIT.NOT_RUN); assert.equal(r.summary.outcome, 'NOT_RUN'); assert.equal(fake.calls.length, 0);
    assert.equal(r.summary.fullSuiteGateSatisfied, false); assert.equal(r.summary.executed, 0);
    assert.equal(r.mutants.filter((m) => m.status === 'NOT_RUN').length, 14);
  } finally { close(evidenceDir); }
});

// ---------------------------------------------------------------- reuse + shards
test('reuse: same key reuses per mutant and records the run id; full runs only execute the missing mutants; a validated full coverage unlocks the gate', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  const deps = baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY });
  try {
    const first = runPolicy(optsFor(evidenceDir), deps);
    assert.equal(fake.calls.length, 1); assert.equal(first.summary.executed, 4);
    const second = runPolicy(optsFor(evidenceDir), deps);
    assert.equal(fake.calls.length, 1, 'second run must execute nothing');
    assert.equal(second.summary.executed, 0); assert.equal(second.summary.reused, 4); assert.equal(second.summary.killed, 4);
    assert.equal(second.mutants.find((m) => m.id === 'M02').reusedFromRunId, first.runId);
    assert.deepEqual(second.evidence.reusedRunIds, [first.runId]);
    const full1 = runPolicy(optsFor(evidenceDir, { mode: 'full' }), deps);
    assert.equal(full1.summary.requested, 14); assert.equal(full1.summary.reused, 4); assert.equal(full1.summary.executed, 10);
    assert.equal(fake.calls.length, 2); assert.equal(fake.calls[1].length, 10);
    assert.equal(full1.summary.killed, 14); assert.equal(full1.summary.fullSuiteGateSatisfied, true); assert.equal(full1.exitCode, EXIT.OK);
    assert.deepEqual(full1.evidence.executedCoverage, [...ALL].sort());
    const full2 = runPolicy(optsFor(evidenceDir, { mode: 'full' }), deps);
    assert.equal(fake.calls.length, 2, 'full re-run must reuse all 14');
    assert.equal(full2.summary.reused, 14); assert.equal(full2.summary.executed, 0); assert.equal(full2.summary.fullSuiteGateSatisfied, true);
    assert.equal(full2.evidence.reusedRunIds.length, 2);
  } finally { close(evidenceDir); }
});

test('deterministic shards run disjoint mutants under the same key and merge; full coverage then unlocks the full gate', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  const deps = baseDeps({ runHarness: fake.fn });
  try {
    const s1 = runPolicy(optsFor(evidenceDir, { mode: 'full', shard: { index: 0, count: 2 } }), deps);
    const s2 = runPolicy(optsFor(evidenceDir, { mode: 'full', shard: { index: 1, count: 2 } }), deps);
    assert.equal(s1.summary.requested, 7); assert.equal(s2.summary.requested, 7);
    assert.equal(s1.key, s2.key); assert.equal(s1.summary.killed, 7); assert.equal(s2.summary.killed, 7);
    assert.equal(s1.summary.fullSuiteGateSatisfied, false); assert.equal(s2.summary.fullSuiteGateSatisfied, false);
    assert.deepEqual([...s1.summary.scope.selected, ...s2.summary.scope.selected].sort(), [...ALL].sort());
    assert.equal(fake.calls.length, 2);
    const ev = loadEvidence(evidenceDir, s1.key);
    assert.equal(ev.validRuns.length, 2); assert.equal(ev.executedCoverage.length, 14); assert.deepEqual(ev.executedCoverage, [...ALL].sort());
    const full = runPolicy(optsFor(evidenceDir, { mode: 'full' }), deps);
    assert.equal(full.summary.executed, 0); assert.equal(full.summary.reused, 14);
    assert.equal(full.summary.fullSuiteGateSatisfied, true); assert.equal(fake.calls.length, 2);
  } finally { close(evidenceDir); }
});

// ---------------------------------------------------------------- forged/invalid evidence (H2), integrity (H3)
test('forged or minimal evidence is rejected: no full gate, no reuse, mutants execute; legacy aggregate file is ignored', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  try {
    const key = computeKey(ROOT).key;
    const forgedMutants = Object.fromEntries(ALL.map((id) => [id, { id, status: 'KILLED', killed: true, runId: 'forged-run-1' }]));
    // minimal old-style aggregate file
    writeFileSync(join(evidenceDir, `${key}.json`), JSON.stringify({ schema: 'kiorly.mutation-evidence/1', key, mutants: forgedMutants, runs: [] }));
    // forged per-run file without baseline/integrity/named-test fields
    writeFileSync(join(evidenceDir, `${key}.run-forged-run-1.json`), JSON.stringify({
      schema: 'kiorly.mutation-evidence/2', key, runId: 'forged-run-1',
      run: { runId: 'forged-run-1', mode: 'full', selected: ALL, executed: ALL, baseline: { tests: 1, pass: 1, fail: 0 }, harnessExit: 0, integrity: { allScratchRestored: true, rootFilesUnchanged: true, manifestUnchangedInScratch: true, setupError: null, baselineFailure: null } },
      mutants: forgedMutants,
    }));
    const r = runPolicy(optsFor(evidenceDir, { mode: 'full' }), baseDeps({ runHarness: fake.fn }));
    assert.equal(fake.calls.length, 1, 'forged evidence must not be reused');
    assert.equal(r.summary.executed, 14); assert.equal(r.summary.reused, 0); assert.equal(r.summary.killed, 14);
    assert.equal(r.evidence.keyMatchFound, false); assert.equal(r.evidence.invalidRuns.length, 1);
    assert.match(r.evidence.invalidRuns[0].reason, /shape|named-test|verdict|run-id|integrity|mutant-keys|harness-exit/);
    assert.equal(r.evidence.validRuns.length, 1, 'only the fresh run is valid');
    assert.equal(r.summary.fullSuiteGateSatisfied, true, 'gate comes from this real run, not the forged file');
  } finally { close(evidenceDir); }
});

test('harness integrity signals, exit status and baseline are enforced: no KILLED when scratch/root/manifest flags fail, baseline is red, or exit is 2', () => {
  const cases = [
    { label: 'scratch not restored', fake: fakeHarness({ allScratchRestored: false }), outcome: 'SETUP_ERROR', exit: EXIT.USAGE },
    { label: 'root files changed', fake: fakeHarness({ rootFilesUnchanged: false }), outcome: 'SETUP_ERROR', exit: EXIT.USAGE },
    { label: 'manifest changed', fake: fakeHarness({ manifestUnchangedInScratch: false }), outcome: 'SETUP_ERROR', exit: EXIT.USAGE },
    { label: 'bad exit status', fake: fakeHarness({ status: 2 }), outcome: 'SETUP_ERROR', exit: EXIT.USAGE },
    { label: 'summary.ok false with all-killed rows (exit 0)', fake: fakeHarness({ ok: false }), outcome: 'SETUP_ERROR', exit: EXIT.USAGE },
    { label: 'exit 1 with all-killed rows', fake: fakeHarness({ status: 1 }), outcome: 'SETUP_ERROR', exit: EXIT.USAGE },
    { label: 'baseline failure flag', fake: fakeHarness({ baselineFailure: 'baseline red' }), outcome: 'FAILED', exit: EXIT.FAIL },
    { label: 'baseline object not green', fake: fakeHarness({ baseline: { status: 0, tests: 293, pass: 290, fail: 3 } }), outcome: 'FAILED', exit: EXIT.FAIL },
  ];
  for (const sc of cases) {
    const evidenceDir = mkTmp();
    try {
      const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: sc.fake.fn, changedSuiteFiles: CHANGED_VERIFY }));
      assert.equal(r.summary.outcome, sc.outcome, sc.label);
      assert.equal(r.exitCode, sc.exit, sc.label);
      assert.equal(r.summary.killed, 0, sc.label);
      assert.equal(r.summary.fullSuiteGateSatisfied, false, sc.label);
      assert.ok(r.mutants.filter((m) => ['M01', 'M02', 'M04', 'M09'].includes(m.id)).every((m) => m.status === 'NOT_RUN' && m.killed === false), sc.label);
      assert.equal(readdirSync(evidenceDir).filter((n) => n.includes('.run-')).length, 0, `${sc.label}: no evidence stored`);
    } finally { close(evidenceDir); }
  }
});

test('survivor and unexpected kill never count as killed/passed; baseline/setup never count as killed', () => {
  const cases = [
    { label: 'survivor', fake: fakeHarness({ killed: () => false }), outcome: 'FAILED', exit: EXIT.FAIL, status: 'SURVIVED' },
    { label: 'unexpected kill without required named-test failure', fake: fakeHarness({ killed: () => true, named: () => false }), outcome: 'FAILED', exit: EXIT.FAIL, status: 'NOT_KILLED' },
    { label: 'no harness JSON (setup)', fake: fakeHarness({ noJson: true }), outcome: 'SETUP_ERROR', exit: EXIT.USAGE, status: 'NOT_RUN' },
    { label: 'incomplete per-mutant result (timeout/crash shape) is NOT_RUN, not SURVIVED', fake: fakeHarness({ incompleteId: 'M02' }), outcome: 'SETUP_ERROR', exit: EXIT.USAGE, status: 'NOT_RUN' },
  ];
  for (const sc of cases) {
    const evidenceDir = mkTmp();
    try {
      const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: sc.fake.fn, changedSuiteFiles: CHANGED_VERIFY }));
      assert.equal(r.summary.outcome, sc.outcome, sc.label); assert.equal(r.exitCode, sc.exit, sc.label);
      assert.equal(r.summary.killed, 0, sc.label); assert.equal(r.summary.fullSuiteGateSatisfied, false, sc.label);
      const m = r.mutants.find((x) => x.id === 'M02');
      assert.equal(m.status, sc.status, sc.label); assert.equal(m.killed, false, sc.label);
    } finally { close(evidenceDir); }
  }
});

// ---------------------------------------------------------------- resource gate, claims (M4/M7), mailbox, mid-run edit (M5)
test('resource gate: below load or disk floor nothing runs, selected mutants are NOT_RUN, exit 3, no claim/evidence', () => {
  for (const res of [
    { ...OK_RESOURCES, load1: 40, gate: { ok: false, reasons: ['load1 40.00 >= 40'] } },
    { ...OK_RESOURCES, freeGiB: 149.9, gate: { ok: false, reasons: ['free disk 149.90 GiB < 150 GiB'] } },
  ]) {
    const evidenceDir = mkTmp(); const fake = fakeHarness();
    try {
      const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY, resources: () => res }));
      assert.equal(r.exitCode, EXIT.RESOURCE); assert.equal(fake.calls.length, 0);
      assert.equal(r.summary.outcome, 'NOT_RUN'); assert.equal(r.summary.killed, 0);
      assert.match(r.mutants.find((m) => m.id === 'M02').reason, /resource gate/);
      assert.equal(readdirSync(evidenceDir).filter((n) => n.endsWith('.json')).length, 0);
    } finally { close(evidenceDir); }
  }
  const real = measureResources(ROOT);
  assert.equal(typeof real.load1, 'number'); assert.ok(real.load1 >= 0); assert.equal(typeof real.freeGiB, 'number'); assert.ok(real.freeGiB > 0);
});

test('one run per mutant: active claim blocks overlapping runs (and releases partial claims), disjoint claims do not block; corrupt and stale claims are taken over', () => {
  const evidenceDir = mkTmp(); const key = computeKey(ROOT).key; const nowMs = FIXED_NOW.getTime();
  const claimPath = (id) => join(evidenceDir, `${key}.claim.${id}.json`);
  try {
    // active claim on M02 blocks a verify-scope run; previously acquired M01 claim must be released
    writeFileSync(claimPath('M02'), JSON.stringify({ runId: 'other-run', pid: process.pid, host: hostname(), startedAtMs: nowMs - 1000 }));
    let fake = fakeHarness();
    let r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY }));
    assert.equal(r.exitCode, EXIT.CLAIMED); assert.equal(r.summary.outcome, 'IN_FLIGHT'); assert.equal(fake.calls.length, 0);
    assert.equal(existsSync(claimPath('M01')), false, 'partial M01 claim released');
    assert.equal(existsSync(claimPath('M02')), true, 'other run claim untouched');
    assert.equal(claimIsActive(JSON.parse(readFileSync(claimPath('M02'), 'utf8')), nowMs + 1000), true);
    assert.equal(claimIsActive(JSON.parse(readFileSync(claimPath('M02'), 'utf8')), nowMs + 3 * 60 * 60 * 1000), false, 'stale after 2 h');
    // disjoint claim (M03, outside the verify scope) does not block; remove the M02 claim first
    rmSync(claimPath('M02'), { force: true });
    writeFileSync(claimPath('M03'), JSON.stringify({ runId: 'other-run-3', pid: process.pid, host: hostname(), startedAtMs: nowMs - 1000 }));
    fake = fakeHarness();
    r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY }));
    assert.equal(r.exitCode, EXIT.OK, 'disjoint shard/claim must not block parallel shards'); assert.equal(fake.calls.length, 1);
    assert.equal(existsSync(claimPath('M03')), true, 'M03 claim kept');
    rmSync(claimPath('M03'), { force: true }); for (const n of readdirSync(evidenceDir)) rmSync(join(evidenceDir, n), { force: true });
    // corrupt claim is taken over
    writeFileSync(claimPath('M02'), '{not json');
    fake = fakeHarness();
    r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY }));
    assert.equal(r.exitCode, EXIT.OK); assert.equal(fake.calls.length, 1); assert.equal(existsSync(claimPath('M02')), false, 'own claim removed after run');
    for (const n of readdirSync(evidenceDir)) rmSync(join(evidenceDir, n), { force: true });
    // stale claim (3 h old, same pid/host) is taken over
    writeFileSync(claimPath('M02'), JSON.stringify({ runId: 'old-run', pid: process.pid, host: hostname(), startedAtMs: nowMs - 3 * 60 * 60 * 1000 }));
    fake = fakeHarness();
    r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY }));
    assert.equal(r.exitCode, EXIT.OK); assert.equal(fake.calls.length, 1);
  } finally { close(evidenceDir); }
});

test('mailbox mention of the same key refuses a duplicate run when there is no local evidence for the selected scope', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  try {
    const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY, skipMailboxCheck: false, findMailboxClaim: () => ['_docs/agent-mailbox/example.md'] }));
    assert.equal(r.exitCode, EXIT.CLAIMED); assert.equal(r.summary.outcome, 'CLAIMED_IN_MAILBOX'); assert.equal(fake.calls.length, 0);
    assert.deepEqual(r.evidence.mailboxMatches, ['_docs/agent-mailbox/example.md']);
  } finally { close(evidenceDir); }
});

test('suite inputs edited mid-run invalidate the run: no evidence stored, no KILLED, exit 2', () => {
  const tmp = mkTmp('q938-midrun-'); const evidenceDir = mkTmp();
  try {
    mkdirSync(join(tmp, 'scripts'), { recursive: true }); mkdirSync(join(tmp, '_docs'), { recursive: true });
    cpSync(join(ROOT, 'scripts', 'separation'), join(tmp, 'scripts', 'separation'), { recursive: true });
    cpSync(join(ROOT, '_docs', 'separation'), join(tmp, '_docs', 'separation'), { recursive: true });
    const fake = fakeHarness({ mutate: (root) => { const p = join(root, '_docs', 'separation', 'ah-c2-manifest.json'); writeFileSync(p, readFileSync(p, 'utf8') + '\n'); } });
    const r = runPolicy(optsFor(evidenceDir), baseDeps({ root: tmp, runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY }));
    assert.equal(r.exitCode, EXIT.USAGE); assert.equal(r.summary.outcome, 'SETUP_ERROR');
    assert.match(r.summary.setupError, /changed during the run/);
    assert.equal(r.summary.killed, 0); assert.equal(r.summary.fullSuiteGateSatisfied, false);
    assert.equal(readdirSync(evidenceDir).filter((n) => n.includes('.run-')).length, 0, 'no evidence written for a mid-run changed tree');
  } finally { close(tmp); close(evidenceDir); }
});

test('evidence under a different key is ignored; missing evidence dir is fine', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  try {
    writeFileSync(join(evidenceDir, 'f'.repeat(64) + '.run-x.json'), JSON.stringify({ schema: 'kiorly.mutation-evidence/2', key: 'f'.repeat(64), runId: 'x12345678', run: {}, mutants: {} }));
    const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY }));
    assert.equal(fake.calls.length, 1); assert.equal(r.summary.executed, 4); assert.equal(r.summary.reused, 0);
    assert.equal(r.evidence.keyMatchFound, false);
    const r2 = runPolicy(optsFor(join(evidenceDir, 'does-not-exist')), baseDeps({ runHarness: fake.fn, changedSuiteFiles: changedReturn([]) }));
    assert.equal(r2.exitCode, EXIT.NOT_RUN);
  } finally { close(evidenceDir); }
});

// ---------------------------------------------------------------- rev 3 fixes: keys-vs-executed (H), required named test (M1), require-fresh
const FULL_SELECTED = [...ALL];
function fullHeader(key, runId, overrides = {}) {
  return {
    schema: 'kiorly.mutation-evidence/2', key, runId,
    run: {
      runId, mode: 'full', selected: FULL_SELECTED, executed: FULL_SELECTED,
      baseline: { tests: 293, pass: 293, fail: 0 }, harnessExit: 0,
      integrity: { allScratchRestored: true, rootFilesUnchanged: true, manifestUnchangedInScratch: true, harnessOk: true, setupError: null, baselineFailure: null },
      ...(overrides.run ?? {}),
    },
    mutants: overrides.mutants ?? forgedKilled(runId, (id) => [requiredName(id)]),
  };
}
function forgedKilled(runId, namedFor) {
  return Object.fromEntries(ALL.map((id) => {
    const named = namedFor(id);
    return [id, { id, status: 'KILLED', killed: true, expectedNamedTestFailed: true, namedTests: named, failedTests: named, failCount: 1, tests: 293, runId }];
  }));
}

test('a record whose mutant keys are not the executed ids is rejected; a forged all-killed record never grants the gate (H)', () => {
  const key = computeKey(ROOT).key;
  // valid header, nothing executed, but every mutant entry present: rejected on keys-vs-executed
  const header = fullHeader(key, 'forged-h-run', { run: { selected: [], executed: [] } });
  const v = validateRunRecord(header, key);
  assert.equal(v.valid, false); assert.equal(v.reason, 'mutant-keys-not-executed');
  // extra mutant key outside executed: rejected too
  const extra = fullHeader(key, 'forged-extra-run');
  extra.mutants.M99 = { ...extra.mutants.M01, id: 'M99' };
  assert.equal(validateRunRecord(extra, key).reason, 'mutant-keys-not-executed');

  // changed mode must ignore the forged record: the four verify-scope mutants execute, no reuse, no full gate
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  try {
    writeFileSync(join(evidenceDir, `${key}.run-forged-h-run.json`), JSON.stringify(header));
    const r1 = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY }));
    assert.equal(fake.calls.length, 1); assert.equal(r1.summary.executed, 4); assert.equal(r1.summary.reused, 0);
    assert.equal(r1.summary.killed, 4); assert.equal(r1.summary.fullSuiteGateSatisfied, false, 'changed scope never grants the full gate');
    const r2 = runPolicy(optsFor(evidenceDir, { mode: 'full' }), baseDeps({ runHarness: fake.fn }));
    assert.equal(fake.calls.length, 2); assert.equal(r2.summary.executed, 10, 'only the fresh execution covers the rest');
    assert.equal(r2.summary.fullSuiteGateSatisfied, true, 'gate comes from real runs, not the forged file');
  } finally { close(evidenceDir); }

  // full mode on a clean evidence dir: forged record ignored, all 14 execute, exit 0 only because they really ran
  const evidenceDir2 = mkTmp(); const fake2 = fakeHarness();
  try {
    writeFileSync(join(evidenceDir2, `${key}.run-forged-h-run.json`), JSON.stringify(header));
    const r = runPolicy(optsFor(evidenceDir2, { mode: 'full' }), baseDeps({ runHarness: fake2.fn }));
    assert.equal(fake2.calls.length, 1); assert.equal(r.summary.executed, 14); assert.equal(r.summary.reused, 0);
    assert.equal(r.summary.killed, 14); assert.equal(r.exitCode, EXIT.OK);
    assert.equal(r.evidence.invalidRuns.length, 1); assert.match(r.evidence.invalidRuns[0].reason, /mutant-keys-not-executed/);
  } finally { close(evidenceDir2); }
});

test('a complete-shaped record that fails a mutant\'s required named-test check is rejected and never reused (M1)', () => {
  const key = computeKey(ROOT).key;
  const bad = fullHeader(key, 'forged-m1-run', { mutants: forgedKilled('forged-m1-run', () => ['x']) });
  const v = validateRunRecord(bad, key);
  assert.equal(v.valid, false); assert.match(v.reason, /^required-named-test:/);
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  try {
    writeFileSync(join(evidenceDir, `${key}.run-forged-m1-run.json`), JSON.stringify(bad));
    const r = runPolicy(optsFor(evidenceDir, { mode: 'full' }), baseDeps({ runHarness: fake.fn }));
    assert.equal(fake.calls.length, 1, 'a hand-written record with non-matching named tests must not be reused');
    assert.equal(r.summary.executed, 14); assert.equal(r.summary.reused, 0);
    assert.equal(r.summary.fullSuiteGateSatisfied, true, 'the real run satisfies the gate');
  } finally { close(evidenceDir); }
});

test('Q-938 L-a: --require-fresh over cached full evidence EXECUTES all 14 (never exits 0 with executed 0); the fresh run satisfies the gate', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  const deps = baseDeps({ runHarness: fake.fn });
  try {
    const first = runPolicy(optsFor(evidenceDir, { mode: 'full' }), deps);
    assert.equal(first.summary.executed, 14); assert.equal(first.summary.fullSuiteGateSatisfied, true);
    assert.equal(first.summary.freshExecution, true); assert.equal(first.exitCode, EXIT.OK);
    const fresh = runPolicy(optsFor(evidenceDir, { mode: 'full', requireFresh: true }), deps);
    assert.equal(fake.calls.length, 2, 'require-fresh must re-run the selected mutants, not reuse cached evidence');
    assert.deepEqual([...fake.calls[1]].sort(), [...ALL].sort(), 'the fresh run executes all 14');
    assert.equal(fresh.summary.executed, 14); assert.equal(fresh.summary.reused, 0);
    assert.equal(fresh.summary.requireFresh, true); assert.equal(fresh.summary.freshExecution, true);
    assert.equal(fresh.summary.fullSuiteGateSatisfied, true); assert.equal(fresh.summary.outcome, 'KILLED_ALL'); assert.equal(fresh.exitCode, EXIT.OK);
    assert.ok(fresh.mutants.every((m) => m.reusedFromRunId === null), 'no cached verdict is reported as reused in a require-fresh run');
    // the cached evidence remains usable for a non-fresh run
    const again = runPolicy(optsFor(evidenceDir, { mode: 'full' }), deps);
    assert.equal(fake.calls.length, 2, 'a non-fresh full run still reuses the fresh evidence');
    assert.equal(again.summary.executed, 0); assert.equal(again.summary.reused, 14);
    assert.equal(again.summary.fullSuiteGateSatisfied, true); assert.equal(again.exitCode, EXIT.OK);
  } finally { close(evidenceDir); }
});

test('Q-938 L-a: --require-fresh with a shard executes the shard instead of reusing 7 and exiting 0 with executed 0; the partial gate stays false', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  const deps = baseDeps({ runHarness: fake.fn });
  try {
    runPolicy(optsFor(evidenceDir, { mode: 'full' }), deps);
    assert.equal(fake.calls.length, 1);
    const s = runPolicy(optsFor(evidenceDir, { mode: 'full', shard: { index: 0, count: 2 }, requireFresh: true }), deps);
    assert.equal(fake.calls.length, 2, 'the shard must actually execute under --require-fresh');
    assert.equal(s.summary.executed, 7); assert.equal(s.summary.reused, 0); assert.equal(s.summary.killed, 7);
    assert.equal(s.summary.freshExecution, false); assert.equal(s.summary.fullSuiteGateSatisfied, false);
    assert.equal(s.exitCode, EXIT.OK, 'a shard may exit 0 as a partial run, but never as the full gate');
    assert.ok(s.mutants.filter((m) => s.summary.scope.selected.includes(m.id)).every((m) => m.reusedFromRunId === null));
  } finally { close(evidenceDir); }
});

test('Q-938 L-a: --require-fresh in changed mode executes the changed scope instead of reusing 4 and exiting 0 with executed 0', () => {
  const evidenceDir = mkTmp(); const fake = fakeHarness();
  const deps = baseDeps({ runHarness: fake.fn, changedSuiteFiles: CHANGED_VERIFY });
  try {
    const first = runPolicy(optsFor(evidenceDir), deps);
    assert.equal(first.summary.executed, 4);
    const fresh = runPolicy(optsFor(evidenceDir, { requireFresh: true }), deps);
    assert.equal(fake.calls.length, 2, 'changed scope must re-execute under --require-fresh');
    assert.equal(fresh.summary.executed, 4); assert.equal(fresh.summary.reused, 0); assert.equal(fresh.summary.killed, 4);
    assert.equal(fresh.summary.freshExecution, false); assert.equal(fresh.summary.fullSuiteGateSatisfied, false);
    assert.equal(fresh.exitCode, EXIT.OK);
  } finally { close(evidenceDir); }
});

test('Q-938 L-a: a failed --require-fresh run does not report prior cached verdicts as reused or killed', () => {
  const evidenceDir = mkTmp();
  try {
    const first = runPolicy(optsFor(evidenceDir, { mode: 'full' }), baseDeps({ runHarness: fakeHarness().fn }));
    assert.equal(first.summary.executed, 14);
    const broken = fakeHarness({ baselineFailure: 'baseline test suite failed' });
    const fresh = runPolicy(optsFor(evidenceDir, { mode: 'full', requireFresh: true }), baseDeps({ runHarness: broken.fn }));
    assert.equal(broken.calls.length, 1);
    assert.equal(fresh.summary.executed, 0); assert.equal(fresh.summary.reused, 0); assert.equal(fresh.summary.killed, 0);
    assert.equal(fresh.summary.freshExecution, false); assert.equal(fresh.summary.fullSuiteGateSatisfied, false);
    assert.equal(fresh.summary.outcome, 'FAILED'); assert.equal(fresh.exitCode, EXIT.FAIL);
    for (const id of ALL) {
      const row = fresh.mutants.find((m) => m.id === id);
      assert.equal(row.status, 'NOT_RUN', `${id} must not be reported KILLED from cached evidence in a failed fresh run`);
      assert.equal(row.reusedFromRunId, undefined);
      assert.match(row.reason, /baseline failed/);
    }
  } finally { close(evidenceDir); }
});

// ---------------------------------------------------------------- rev 3 fixes: untracked scope (L2), atomic claim lock (L3)
test('changed scope includes untracked new suite files and selfChanged excludes them (L2)', () => {
  const tmp = mkTmp('q938-git-');
  try {
    const git = (...args) => execFileSync('git', args, { cwd: tmp, encoding: 'utf8' });
    git('init', '-q'); git('config', 'user.email', 'test@kiorly.local'); git('config', 'user.name', 'test');
    mkdirSync(join(tmp, 'scripts', 'separation'), { recursive: true }); mkdirSync(join(tmp, '_docs', 'separation'), { recursive: true });
    writeFileSync(join(tmp, 'scripts', 'separation', 'base.mjs'), 'export const x = 1;\n');
    writeFileSync(join(tmp, '_docs', 'separation', 'base.json'), '{}\n');
    git('add', '-A'); git('commit', '-q', '-m', 'base');
    writeFileSync(join(tmp, 'scripts', 'separation', 'new-helper.mjs'), 'export const y = 2;\n');
    writeFileSync(join(tmp, '_docs', 'separation', 'new.json'), '{}\n');
    writeFileSync(join(tmp, 'scripts', 'separation', 'mutation-policy.mjs'), 'export const z = 3;\n');
    writeFileSync(join(tmp, 'scripts', 'separation', 'mutation-policy.test.mjs'), 'export const w = 4;\n');
    const c = changedSuiteFiles(tmp, 'HEAD');
    assert.ok(c.changedSuiteFiles.includes('scripts/separation/new-helper.mjs'), 'new untracked helper is in suite scope');
    assert.ok(c.changedSuiteFiles.includes('_docs/separation/new.json'), 'new untracked fixture is in suite scope');
    assert.ok(!c.changedSuiteFiles.includes('scripts/separation/mutation-policy.mjs'), 'policy tool stays out of suite scope');
    assert.deepEqual(c.selfChanged, ['scripts/separation/mutation-policy.mjs', 'scripts/separation/mutation-policy.test.mjs']);
    assert.deepEqual(c.untracked, ['_docs/separation/new.json', 'scripts/separation/new-helper.mjs']);
    assert.match(c.mergeBase, /^[0-9a-f]{40}$/);
  } finally { close(tmp); }
});

test('claim takeover is serialized by an atomic lock directory; a fresh claim is never moved by a second taker (L3)', () => {
  const tmp = mkTmp('q938-claim-');
  const claimPath = join(tmp, 'key.claim.M01.json');
  const claim = { runId: 'run-lock-1', pid: process.pid, host: hostname(), startedAtMs: FIXED_NOW.getTime() };
  try {
    const r1 = acquireOneClaim(claimPath, claim, FIXED_NOW.getTime(), hostname());
    assert.equal(r1.ok, true); assert.equal(existsSync(claimPath), true);
    assert.equal(existsSync(`${claimPath}.lock`), false, 'lock released after taking the claim');
    const r2 = acquireOneClaim(claimPath, { ...claim, runId: 'run-lock-2' }, FIXED_NOW.getTime(), hostname());
    assert.equal(r2.ok, false); assert.equal(r2.active, true);
    assert.equal(JSON.parse(readFileSync(claimPath, 'utf8')).runId, 'run-lock-1', 'fresh claim untouched by the second taker');
    // a lock directory held by someone else makes a taker wait, then report busy — it does not take over
    rmSync(claimPath, { force: true });
    mkdirSync(`${claimPath}.lock`);
    const r3 = acquireOneClaim(claimPath, { ...claim, runId: 'run-lock-3' }, FIXED_NOW.getTime(), hostname(), 80);
    assert.equal(r3.ok, false); assert.equal(r3.active, true);
    assert.equal(existsSync(claimPath), false, 'no claim written while the lock is held');
    assert.equal(existsSync(`${claimPath}.lock`), true, 'a held (non-stale) lock is not removed by the waiter');
    // a stale lock (older than the 10 s guard) is reclaimed after the wait
    const old = new Date(Date.now() - 30000);
    utimesSync(`${claimPath}.lock`, old, old);
    const r4 = acquireOneClaim(claimPath, { ...claim, runId: 'run-lock-4' }, FIXED_NOW.getTime(), hostname(), 500);
    assert.equal(r4.ok, true); assert.equal(JSON.parse(readFileSync(claimPath, 'utf8')).runId, 'run-lock-4');
    assert.equal(existsSync(`${claimPath}.lock`), false, 'lock released after takeover');
    const v = withClaimLock(claimPath, () => 42);
    assert.deepEqual(v, { locked: true, value: 42 });
    assert.equal(existsSync(`${claimPath}.lock`), false, 'withClaimLock releases its lock');
  } finally { close(tmp); }
});

test('Q-938 L-b: stale-lock reclaim removes ONLY the observed stale lock; a fresh lock another taker created is never deleted', () => {
  const tmp = mkTmp('q938-reclaim-');
  const lockDir = join(tmp, 'key.claim.M01.json.lock');
  const old = new Date(Date.now() - 30000);
  try {
    // observed stale, still stale -> reclaimed
    mkdirSync(lockDir); utimesSync(lockDir, old, old);
    const stale = statSync(lockDir);
    assert.equal(reclaimStaleLock(lockDir, stale), true); assert.equal(existsSync(lockDir), false, 'stale lock removed');
    assert.equal(existsSync(`${lockDir}.reclaim`), false, 'reclaim token released');
    // observed stale, then another taker replaced it with a fresh lock before this reclaim -> fresh lock untouched
    mkdirSync(lockDir); utimesSync(lockDir, old, old);
    const stale2 = statSync(lockDir);
    rmSync(lockDir, { recursive: true, force: true }); mkdirSync(lockDir); // fresh lock (new inode/mtime), as another taker would create
    const freshIno = statSync(lockDir).ino;
    assert.equal(reclaimStaleLock(lockDir, stale2), false, 'must not reclaim a lock that changed since it was observed');
    assert.equal(existsSync(lockDir), true, 'the fresh lock survives');
    assert.equal(statSync(lockDir).ino, freshIno, 'the fresh lock is the same directory');
    assert.equal(existsSync(`${lockDir}.reclaim`), false, 'reclaim token released');
    // observed stale, but the same lock has become fresh in the meantime -> not removed
    const stale3 = statSync(lockDir);
    rmSync(lockDir, { recursive: true, force: true }); mkdirSync(lockDir);
    assert.equal(reclaimStaleLock(lockDir, { ...stale3 }), false, 'a lock observed under a stale mtime is not removed once replaced');
    // only the exact observed stale lock (same inode and mtime) is removed
    mkdirSync(`${lockDir}.reclaim`); // another reclaimer holds the token
    assert.equal(reclaimStaleLock(lockDir, stale3), false, 'a held reclaim token blocks a second reclaimer; the lock is not removed');
    assert.equal(existsSync(lockDir), true);
    assert.equal(existsSync(`${lockDir}.reclaim`), true, 'the other reclaimer token is untouched');
  } finally { close(tmp); }
});

test('Q-938 L-b: withClaimLock reclaims a stale lock through the token, recovers from a crashed reclaim token, and leaves a fresh lock to its holder', () => {
  const tmp = mkTmp('q938-reclaim-lock-');
  const claimPath = join(tmp, 'key.claim.M02.json'); const lockDir = `${claimPath}.lock`; const token = `${lockDir}.reclaim`;
  const old = new Date(Date.now() - 30000);
  try {
    mkdirSync(lockDir); utimesSync(lockDir, old, old);
    assert.deepEqual(withClaimLock(claimPath, () => 7, 500), { locked: true, value: 7 });
    assert.equal(existsSync(lockDir), false, 'stale lock is reclaimed and then released');
    assert.equal(existsSync(token), false, 'reclaim token released');
    // a crashed reclaimer leaves a stale reclaim token: it must not block a later taker forever
    mkdirSync(lockDir); utimesSync(lockDir, old, old); mkdirSync(token); utimesSync(token, old, old);
    assert.deepEqual(withClaimLock(claimPath, () => 8, 500), { locked: true, value: 8 });
    assert.equal(existsSync(lockDir), false); assert.equal(existsSync(token), false, 'stale reclaim token cleaned');
    // a fresh lock is not reclaimed by a waiter
    mkdirSync(lockDir);
    assert.deepEqual(withClaimLock(claimPath, () => 9, 60), { locked: false });
    assert.equal(existsSync(lockDir), true, 'fresh lock left to its holder');
  } finally { close(tmp); }
});
