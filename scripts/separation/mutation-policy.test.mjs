/**
 * Q-938 unit tests for the section-17 mutation policy runner (`mutation-policy.mjs`). FIXTURE_TESTED: offline, synthetic
 * mutants + a FAKE harness (no real mutation run in this file; the real-suite before/after run is recorded in the Q-938
 * evidence note), temp evidence dirs only, no writes to the checkout, no network, no database.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { MUTANTS, TEST_FILES } from './ah-c2-q522-mutation-check.mjs';
import {
  ROOT, EXIT, POLICY_TOOL, THRESHOLD, canonicalJson, claimIsActive, computeKey, computeMutantSpans, diffSelection,
  measureResources, parseArgs, partitionIds, runPolicy, sha256File, sortIds,
} from './mutation-policy.mjs';

const FIXED_NOW = new Date('2026-12-31T07:40:00.000Z');
const OK_RESOURCES = { load1: 1.5, freeGiB: 220, memFreeGiB: 12, ncpu: 8, gate: { ok: true, reasons: [] } };
const mkTmp = (prefix = 'q938-policy-') => mkdtempSync(join(tmpdir(), prefix));

function fakeHarness(opts = {}) {
  const calls = [];
  const fn = ({ root, ids }) => {
    calls.push([...ids]);
    if (opts.noJson) return { status: 2, wallMs: 5, stdout: '', stderr: 'setup', evidence: null };
    const baselineFailure = opts.baselineFailure ?? null;
    const setupError = opts.setupError ?? null;
    const mutants = baselineFailure ? [] : ids.map((id) => {
      const killed = opts.killed ? opts.killed(id) : true;
      const named = opts.named ? opts.named(id) : killed;
      return { id, killed, expectedNamedTestFailed: named, namedTests: named ? [`named-${id}`] : [], failedTests: killed ? [`named-${id}`] : [], failCount: killed ? 1 : 0, passCount: 293, tests: 293, wallMs: 10 };
    });
    return { status: baselineFailure ? 1 : 0, wallMs: 100, evidence: { mutants, baseline: { tests: 293, pass: 293, fail: baselineFailure ? 2 : 0 }, setupError, baselineFailure } };
  };
  return { fn, calls };
}

function baseDeps(overrides = {}) {
  let n = 0;
  return {
    root: ROOT, resources: () => OK_RESOURCES, findMailboxClaim: () => [], skipMailboxCheck: true,
    now: () => FIXED_NOW, runId: () => `test-run-${++n}`, ...overrides,
  };
}
const spanOf = (spans, id) => spans.get(id)[0];
function changedOver(spans, ids) {
  const map = new Map(MUTANTS.flatMap((m) => m.edits.map((e) => [e.file, new Set()])));
  for (const id of ids) for (const s of spans.get(id)) map.get(s.file).add(s.start);
  return { mergeBase: 'test-merge-base', changedByFile: map };
}
const optsFor = (evidenceDir, extra = {}) => ({ mode: 'changed', base: 'origin/main', evidenceDir, ...extra });

test('parseArgs: defaults and valid forms; bad shards/values/unknown flags refused', () => {
  assert.deepEqual(parseArgs([]), { ok: true, mode: 'changed', base: 'origin/main', shard: null, evidenceDir: null, out: null, json: false, list: false, selfCheck: false, help: false });
  assert.deepEqual(parseArgs(['--full', '--base', 'HEAD~2', '--shard', '2/3', '--json', '--list', '--evidence-dir', '/tmp/e', '--out', '/tmp/o.json']), { ok: true, mode: 'full', base: 'HEAD~2', shard: { index: 1, count: 3 }, evidenceDir: '/tmp/e', out: '/tmp/o.json', json: true, list: true, selfCheck: false, help: false });
  for (const bad of [['--shard', '0/2'], ['--shard', '3/2'], ['--shard', '1'], ['--shard', 'a/b'], ['--base'], ['--base', '--json'], ['--evidence-dir'], ['--unknown'], ['x']]) {
    const p = parseArgs(bad);
    assert.equal(p.ok, false, JSON.stringify(bad));
    assert.match(p.message, /missing value|unknown argument|--shard/, JSON.stringify(bad));
  }
});

test('canonicalJson is order-independent; computeKey is a 64-hex sha256 over mutated files + tests + tool + config + threshold', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: 2, c: 3 } }), canonicalJson({ a: { c: 3, d: 2 }, b: 1 }));
  assert.notEqual(canonicalJson({ a: 1 }), canonicalJson({ a: 2 }));
  const a = computeKey(ROOT); const b = computeKey(ROOT);
  assert.match(a.key, /^[0-9a-f]{64}$/); assert.equal(a.key, b.key);
  assert.equal(a.payload.mutatedFiles.length, 4); assert.equal(a.payload.testFiles.length, 10);
  assert.equal(a.payload.configuration.suite, 'q522'); assert.equal(a.payload.configuration.policyTool, POLICY_TOOL);
  assert.equal(a.payload.threshold, THRESHOLD); assert.equal(a.payload.configuration.requiredMutants.length, 6);
  assert.equal(a.payload.configuration.harness.tool, 'ah-c2-q522-mutation-check/1');
});

test('key changes when a mutated file, a test file or the harness changes (exact-match reuse requires all to match)', () => {
  const tmp = mkTmp('q938-key-');
  try {
    const files = [...new Set([...MUTANTS.flatMap((m) => m.edits.map((e) => e.file)), ...TEST_FILES, 'scripts/separation/ah-c2-q522-mutation-check.mjs'])].sort();
    for (const f of files) { const dest = join(tmp, f); cpSync(join(ROOT, f), dest, { recursive: true }); }
    // copySync needs the parent dirs; on a fresh tmp the dirname may not exist — retry with mkdir
  } catch {
    // handled below in a second attempt
  }
  try {
    const baseKey = computeKey(ROOT).key;
    // fresh temp copy with directories created
    const tmp2 = mkTmp('q938-key2-');
    const harness = 'scripts/separation/ah-c2-q522-mutation-check.mjs';
    const files = [...new Set([...MUTANTS.flatMap((m) => m.edits.map((e) => e.file)), ...TEST_FILES, harness])];
    for (const f of files) { const dest = join(tmp2, f); cpSync(join(ROOT, f), dest, { recursive: true }); }
    // cpSync creates missing parent directories in Node 22+; if not, the test fails with a clear error. Copy directory tree as a fallback.
    const copyWithParents = (root) => { for (const f of files) { const dest = join(root, f); cpSync(join(ROOT, f), dest, { recursive: true }); } };
    void copyWithParents;
    assert.equal(computeKey(tmp2).key, baseKey, 'identical copies must have the same key');
    writeFileSync(join(tmp2, harness), readFileSync(join(tmp2, harness), 'utf8') + '\n');
    assert.notEqual(computeKey(tmp2).key, baseKey, 'harness change must change the key');
    // restore harness, change one mutated file, then one test file
    cpSync(join(ROOT, harness), join(tmp2, harness));
    assert.equal(computeKey(tmp2).key, baseKey);
    const mutatedFile = MUTANTS[0].edits[0].file;
    writeFileSync(join(tmp2, mutatedFile), readFileSync(join(tmp2, mutatedFile), 'utf8') + '\n// changed');
    assert.notEqual(computeKey(tmp2).key, baseKey, 'mutated-file change must change the key');
    cpSync(join(ROOT, mutatedFile), join(tmp2, mutatedFile));
    writeFileSync(join(tmp2, TEST_FILES[0]), readFileSync(join(tmp2, TEST_FILES[0]), 'utf8') + '\n// changed');
    assert.notEqual(computeKey(tmp2).key, baseKey, 'test-file change must change the key');
    rmSync(tmp2, { recursive: true, force: true });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('computeMutantSpans: all 15 edit targets found exactly once in the current tree', () => {
  const spans = computeMutantSpans(ROOT);
  assert.equal(spans.size, 14);
  assert.equal([...spans.values()].reduce((n, a) => n + a.length, 0), 15);
  assert.deepEqual(spanOf(spans, 'M02'), { file: 'scripts/separation/ah-c2-verify.mjs', start: 23, end: 23 });
  for (const [id, arr] of spans) for (const s of arr) assert.ok(s.start >= 1 && s.end >= s.start, `${id} span ${JSON.stringify(s)}`);
});

test('diffSelection: only mutants whose target lines intersect changed lines are selected', () => {
  const spans = computeMutantSpans(ROOT);
  const { changedByFile } = changedOver(spans, ['M02']);
  assert.deepEqual(diffSelection(MUTANTS, spans, changedByFile), ['M02']);
  assert.deepEqual(diffSelection(MUTANTS, spans, changedOver(spans, ['M05']).changedByFile), ['M05']);
  assert.deepEqual(diffSelection(MUTANTS, spans, new Map([['scripts/separation/ah-c2-verify.mjs', new Set([1, 2, 9999])]])), []);
});

test('stable order and deterministic partitions: sorted by target file then mutant id; shards disjoint and reproducible', () => {
  const ordered = sortIds(MUTANTS.map((m) => m.id));
  assert.equal(ordered.length, 14);
  assert.equal(ordered[0], 'M06'); // closure-run.mjs sorts before registration-chain/reviews/verify
  assert.deepEqual(sortIds([...ordered].reverse()), ordered);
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

test('changed-code scope executes only selected mutants; unexecuted mutants are NOT_RUN and a partial run cannot satisfy the full-suite gate', () => {
  const evidenceDir = mkTmp(); const spans = computeMutantSpans(ROOT);
  const fake = fakeHarness();
  const deps = baseDeps({ runHarness: fake.fn, changedByFile: () => changedOver(spans, ['M02']) });
  try {
    const r = runPolicy(optsFor(evidenceDir), deps);
    assert.equal(r.exitCode, EXIT.OK);
    assert.deepEqual(fake.calls, [['M02']]);
    assert.equal(r.summary.outcome, 'KILLED_ALL');
    assert.equal(r.summary.killed, 1); assert.equal(r.summary.requested, 1); assert.equal(r.summary.executed, 1);
    assert.equal(r.summary.fullScope, false); assert.equal(r.summary.partialScope, true); assert.equal(r.summary.fullSuiteGateSatisfied, false);
    assert.equal(r.summary.thresholdsUnchanged, true);
    const notRun = r.mutants.filter((m) => m.status === 'NOT_RUN');
    assert.equal(notRun.length, 13);
    assert.ok(notRun.every((m) => m.killed === false));
    const m02 = r.mutants.find((m) => m.id === 'M02');
    assert.equal(m02.status, 'KILLED'); assert.equal(m02.killed, true);
    assert.deepEqual(r.summary.scope.selected, ['M02']);
    assert.deepEqual(r.summary.scope.notRun.length, 13);
    const ev = JSON.parse(readFileSync(join(evidenceDir, `${r.key}.json`), 'utf8'));
    assert.equal(ev.key, r.key); assert.deepEqual(Object.keys(ev.mutants), ['M02']);
  } finally { rmSync(evidenceDir, { recursive: true, force: true }); }
});

test('reuse: a second run with the same key executes nothing and records the reused run id; a full run reuses prior verdicts and only runs the rest', () => {
  const evidenceDir = mkTmp(); const spans = computeMutantSpans(ROOT);
  const fake = fakeHarness();
  const deps = baseDeps({ runHarness: fake.fn, changedByFile: () => changedOver(spans, ['M02']) });
  try {
    const first = runPolicy(optsFor(evidenceDir), deps);
    assert.equal(fake.calls.length, 1);
    const second = runPolicy(optsFor(evidenceDir), deps);
    assert.equal(fake.calls.length, 1, 'second run must not execute a mutant');
    assert.equal(second.summary.executed, 0); assert.equal(second.summary.reused, 1); assert.equal(second.summary.killed, 1);
    assert.equal(second.mutants.find((m) => m.id === 'M02').reusedFromRunId, first.runId);
    assert.deepEqual(second.evidence.reusedRunIds, [first.runId]);
    assert.deepEqual(second.summary.scope.executed, []);
    // full scope: all 14 selected, M02 reused, the other 13 executed and killed -> full-suite gate now satisfied
    const full1 = runPolicy(optsFor(evidenceDir, { mode: 'full' }), deps);
    assert.equal(full1.summary.requested, 14); assert.equal(full1.summary.reused, 1); assert.equal(full1.summary.executed, 13);
    assert.equal(fake.calls.length, 2); assert.equal(fake.calls[1].length, 13); assert.ok(!fake.calls[1].includes('M02'));
    assert.equal(full1.summary.killed, 14); assert.equal(full1.summary.fullScope, true); assert.equal(full1.summary.fullSuiteGateSatisfied, true);
    assert.equal(full1.exitCode, EXIT.OK);
    const full2 = runPolicy(optsFor(evidenceDir, { mode: 'full' }), deps);
    assert.equal(fake.calls.length, 2, 'full re-run must reuse all 14 and execute nothing');
    assert.equal(full2.summary.reused, 14); assert.equal(full2.summary.executed, 0); assert.equal(full2.summary.fullSuiteGateSatisfied, true);
    assert.equal(full2.evidence.reusedRunIds.length, 2); // the M02 shard run and the 13-mutant run
  } finally { rmSync(evidenceDir, { recursive: true, force: true }); }
});

test('deterministic shards merge into one evidence file under the same key; a full shard set then satisfies the full-suite gate', () => {
  const evidenceDir = mkTmp();
  const fake = fakeHarness();
  const deps = baseDeps({ runHarness: fake.fn });
  try {
    const s1 = runPolicy(optsFor(evidenceDir, { mode: 'full', shard: { index: 0, count: 2 } }), deps);
    assert.equal(s1.summary.requested, 7); assert.equal(s1.summary.fullSuiteGateSatisfied, false);
    const s2 = runPolicy(optsFor(evidenceDir, { mode: 'full', shard: { index: 1, count: 2 } }), deps);
    assert.equal(s2.summary.requested, 7);
    assert.deepEqual([...s1.summary.scope.selected, ...s2.summary.scope.selected].sort(), sortIds(MUTANTS.map((m) => m.id)).sort());
    assert.equal(s1.key, s2.key);
    assert.equal(s1.summary.killed, 7); assert.equal(s2.summary.killed, 7);
    const ev = JSON.parse(readFileSync(join(evidenceDir, `${s1.key}.json`), 'utf8'));
    assert.equal(Object.keys(ev.mutants).length, 14);
    const full = runPolicy(optsFor(evidenceDir, { mode: 'full' }), deps);
    assert.equal(full.summary.executed, 0); assert.equal(full.summary.reused, 14); assert.equal(full.summary.fullSuiteGateSatisfied, true);
  } finally { rmSync(evidenceDir, { recursive: true, force: true }); }
});

test('survivor, unexpected kill, baseline failure and setup error never count as killed/passed', () => {
  const spans = computeMutantSpans(ROOT);
  const changedByFile = () => changedOver(spans, ['M02']);
  const scenarios = [
    { label: 'survivor', fake: fakeHarness({ killed: () => false }), outcome: 'FAILED', exit: EXIT.FAIL, status: 'SURVIVED' },
    { label: 'unexpected kill without the required named-test failure', fake: fakeHarness({ killed: () => true, named: () => false }), outcome: 'FAILED', exit: EXIT.FAIL, status: 'NOT_KILLED' },
    { label: 'baseline failure', fake: fakeHarness({ baselineFailure: 'baseline is not green' }), outcome: 'FAILED', exit: EXIT.FAIL, status: 'NOT_RUN' },
    { label: 'no harness JSON (setup)', fake: fakeHarness({ noJson: true }), outcome: 'SETUP_ERROR', exit: EXIT.USAGE, status: 'NOT_RUN' },
  ];
  for (const sc of scenarios) {
    const evidenceDir = mkTmp();
    try {
      const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: sc.fake.fn, changedByFile }));
      assert.equal(r.summary.outcome, sc.outcome, sc.label);
      assert.equal(r.exitCode, sc.exit, sc.label);
      assert.equal(r.summary.killed, 0, sc.label);
      assert.equal(r.summary.fullSuiteGateSatisfied, false, sc.label);
      const m02 = r.mutants.find((m) => m.id === 'M02');
      assert.equal(m02.status, sc.status, sc.label);
      assert.equal(m02.killed, false, sc.label);
    } finally { rmSync(evidenceDir, { recursive: true, force: true }); }
  }
});

test('resource gate: below the load or disk gate nothing runs, every selected mutant is NOT_RUN, exit 3', () => {
  const spans = computeMutantSpans(ROOT);
  for (const res of [
    { ...OK_RESOURCES, load1: 40, gate: { ok: false, reasons: ['load1 40.00 >= 40'] } },
    { ...OK_RESOURCES, freeGiB: 149.9, gate: { ok: false, reasons: ['free disk 149.90 GiB < 150 GiB'] } },
  ]) {
    const evidenceDir = mkTmp(); const fake = fakeHarness();
    try {
      const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedByFile: () => changedOver(spans, ['M02']), resources: () => res }));
      assert.equal(r.exitCode, EXIT.RESOURCE); assert.equal(fake.calls.length, 0);
      assert.equal(r.summary.outcome, 'NOT_RUN'); assert.equal(r.summary.killed, 0);
      assert.equal(r.mutants.find((m) => m.id === 'M02').status, 'NOT_RUN');
      assert.match(r.mutants.find((m) => m.id === 'M02').reason, /resource gate/);
    } finally { rmSync(evidenceDir, { recursive: true, force: true }); }
  }
  const real = measureResources(ROOT);
  assert.equal(typeof real.load1, 'number'); assert.ok(real.load1 >= 0);
  assert.equal(typeof real.freeGiB, 'number'); assert.ok(real.freeGiB > 0);
  assert.equal(typeof real.gate.ok, 'boolean');
});

test('one run per key: an active claim, a stale claim and a mailbox/claim-row mention are handled without a duplicate run', () => {
  const evidenceDir = mkTmp(); const spans = computeMutantSpans(ROOT);
  const key = computeKey(ROOT).key;
  const nowMs = FIXED_NOW.getTime();
  const claimPath = join(evidenceDir, `${key}.claim.json`);
  try {
    // active claim by a live pid on this host -> IN_FLIGHT, no run, claim kept
    writeFileSync(claimPath, JSON.stringify({ runId: 'other-run', pid: process.pid, host: hostname(), startedAtMs: nowMs - 1000 }));
    let fake = fakeHarness();
    let r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedByFile: () => changedOver(spans, ['M02']) }));
    assert.equal(r.exitCode, EXIT.CLAIMED); assert.equal(r.summary.outcome, 'IN_FLIGHT'); assert.equal(fake.calls.length, 0);
    assert.equal(r.mutants.find((m) => m.id === 'M02').status, 'NOT_RUN');
    assert.equal(claimIsActive(JSON.parse(readFileSync(claimPath, 'utf8')), nowMs + 1000), true);
    assert.equal(claimIsActive(JSON.parse(readFileSync(claimPath, 'utf8')), nowMs + 3 * 60 * 60 * 1000), false, 'stale after 2 h');
    // stale claim (3 h old) -> taken over, run proceeds, own claim removed afterwards
    writeFileSync(claimPath, JSON.stringify({ runId: 'old-run', pid: process.pid, host: hostname(), startedAtMs: nowMs - 3 * 60 * 60 * 1000 }));
    fake = fakeHarness();
    r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedByFile: () => changedOver(spans, ['M02']) }));
    assert.equal(r.exitCode, EXIT.OK); assert.equal(fake.calls.length, 1);
    rmSync(claimPath, { force: true });
    rmSync(join(evidenceDir, `${key}.json`), { force: true });
    // mailbox mention of the same key with no local evidence -> claimed elsewhere, no run
    fake = fakeHarness();
    r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedByFile: () => changedOver(spans, ['M02']), skipMailboxCheck: false, findMailboxClaim: () => ['_docs/agent-mailbox/example.md'] }));
    assert.equal(r.exitCode, EXIT.CLAIMED); assert.equal(r.summary.outcome, 'CLAIMED_IN_MAILBOX'); assert.equal(fake.calls.length, 0);
    assert.deepEqual(r.evidence.mailboxMatches, ['_docs/agent-mailbox/example.md']);
  } finally { rmSync(evidenceDir, { recursive: true, force: true }); }
});

test('evidence under a different key is ignored (exact-match only)', () => {
  const evidenceDir = mkTmp(); const spans = computeMutantSpans(ROOT);
  try {
    writeFileSync(join(evidenceDir, 'stale-key.json'), JSON.stringify({ schema: 'kiorly.mutation-evidence/1', key: 'f'.repeat(64), mutants: { M02: { id: 'M02', status: 'KILLED', runId: 'x' } }, runs: [] }));
    const fake = fakeHarness();
    const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedByFile: () => changedOver(spans, ['M02']) }));
    assert.equal(fake.calls.length, 1); assert.equal(r.summary.executed, 1); assert.equal(r.summary.reused, 0);
    assert.equal(r.evidence.keyMatchFound, false);
  } finally { rmSync(evidenceDir, { recursive: true, force: true }); }
});

test('a changed-code diff that touches no mutant target runs nothing, reports NOT_RUN with the scope and exits 0', () => {
  const evidenceDir = mkTmp();
  const fake = fakeHarness();
  try {
    const r = runPolicy(optsFor(evidenceDir), baseDeps({ runHarness: fake.fn, changedByFile: () => ({ mergeBase: 'x', changedByFile: new Map() }) }));
    assert.equal(r.exitCode, EXIT.OK); assert.equal(r.summary.outcome, 'NOT_RUN'); assert.equal(fake.calls.length, 0);
    assert.equal(r.summary.fullSuiteGateSatisfied, false);
    assert.equal(r.mutants.filter((m) => m.status === 'NOT_RUN').length, 14);
    assert.ok(r.mutants.every((m) => m.reason === 'outside-changed-code-scope'));
  } finally { rmSync(evidenceDir, { recursive: true, force: true }); }
});
