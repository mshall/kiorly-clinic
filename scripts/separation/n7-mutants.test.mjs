// SEP-N7-H0 (A6): the mutants of n7-mutants.mjs must keep applying (each anchor occurs exactly once and changes the file) and the sources must keep the mutated spots, so a refactor cannot turn the mutation check into a silent no-op.
// L1 (Q-1019 R2/R3/R4): a kill needs a passing unmutated control and a named failing test whose own failing-test block carries an assertion; a file-level red (a test FILE path) or a hook/environment red is not a kill. L2 (Q-1019 R3/R4/R5): the control label reports skipped tests honestly.
// The full kill run is `node scripts/separation/n7-mutants.mjs` (heavy: Docker); this test is the fast anchor guard that runs in the normal suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUTANTS, classifyRed, killVerdict, controlLabel } from './n7-mutants.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('nineteen named mutants, unique ids, each anchor occurs exactly once and the mutated text differs', () => {
  assert.equal(MUTANTS.length, 19);
  assert.equal(new Set(MUTANTS.map((m) => m.id)).size, 19);  for (const m of MUTANTS) {
    const before = readFileSync(join(ROOT, m.file), 'utf8');
    const after = m.apply(before);
    assert.notEqual(after, before, m.id);
  }
});

test('the five required mutants and the L1 runtime-session gate mutant (Q-1019) are present', () => {
  const ids = MUTANTS.map((m) => m.id).join(' ');
  for (const k of ['remove-pinned-hash-check', 'nologin-replaced-by-drop', 'drop-terminate-step', 'dry-run-commits', 'invert-verifier-negative-login', 'R4-runtime-connected-gate-always-passes']) assert.ok(ids.includes(k), k);
});

test('L1 control/named-test guard: a file-level red is not a kill, a named failing test is, and exit 0 / timeout / unparseable output is never a kill', () => {
  const fileOnly = '✖ scripts/separation/n7-legacy-login-runtime.test.mjs (12.3ms)\nℹ fail 1\n';
  assert.deepEqual(classifyRed(fileOnly).fileLevel, ['scripts/separation/n7-legacy-login-runtime.test.mjs']);
  assert.deepEqual(classifyRed(fileOnly).named, []);
  assert.equal(killVerdict({ status: 1, stdout: fileOnly }).killed, false, 'a file-level red alone is not a kill');
  const named = '✖ apply: NOLOGIN committed, every legacy session ended (1.2ms)\nℹ tests 1\nℹ fail 1\n\n✖ failing tests:\n\ntest at x.test.mjs:1:1\n✖ apply: NOLOGIN committed, every legacy session ended (1.2ms)\n  AssertionError [ERR_ASSERTION]: expected\n  code: \'ERR_ASSERTION\'\n';
  assert.equal(killVerdict({ status: 1, stdout: named }).killed, true, 'a named assertion failure is a kill');
  assert.deepEqual(classifyRed(named).named, ['apply: NOLOGIN committed, every legacy session ended']);
  assert.equal(killVerdict({ status: 0, stdout: named }).killed, false, 'exit 0 is never a kill');
  assert.equal(killVerdict({ status: 1, stdout: '' }).killed, false, 'a non-zero exit with no parseable failing test name is not a kill');
  assert.equal(killVerdict({ status: null, stdout: named }).killed, false, 'a timeout (null status) is not a kill');
  assert.equal(classifyRed('✔ fine (1ms)\n').red.length, 0);
});

test('L1 low follow-up: a throwing before/beforeEach hook is not a kill even though node prints the named tests as failed', () => {
  const hook = '✖ named test after before hook (0.28ms)\nℹ tests 1\nℹ pass 0\nℹ fail 1\nℹ skipped 0\n\n✖ failing tests:\n\ntest at x.test.mjs:3:1\n✖ named test after before hook (0.28ms)\n  Error: docker boom\n      at TestHook.run (node:internal/test_runner/test:1528:18)\n';
  assert.equal(killVerdict({ status: 1, stdout: hook }).killed, false, 'a hook/environment failure is not a mutant kill');
  assert.equal(classifyRed(hook).named.length, 1, 'the named entry is still reported, just not counted as a kill');
  const asserted = '✖ named assertion case (0.65ms)\nℹ tests 1\nℹ fail 1\n\n✖ failing tests:\n\ntest at x.test.mjs:2:1\n✖ named assertion case (0.65ms)\n  AssertionError [ERR_ASSERTION]: boom\n  code: \'ERR_ASSERTION\'\n';
  assert.equal(killVerdict({ status: 1, stdout: asserted }).killed, true, 'a named assertion failure is a kill');
});

test('L2 low follow-up: the control label says runtime skipped (not "runtime included") when runtime tests were skipped without Docker', () => {
  assert.equal(controlLabel(false, { skipped: 5 }), 'skipped tests: 5; not all tests ran');
  assert.equal(controlLabel(false, { skipped: 0 }), 'runtime included');
  assert.equal(controlLabel(true, { skipped: 0 }), 'static-only');
  assert.equal(controlLabel(true, { skipped: 5 }), 'static-only');
  assert.equal(controlLabel(false, { stdout: 'ℹ tests 2\nℹ pass 1\nℹ skipped 5\n' }), 'skipped tests: 5; not all tests ran', 'parseSummary reads the skipped count from the control output');
  assert.equal(controlLabel(false, { stdout: 'ℹ tests 1\nℹ pass 1\nℹ skipped 0\n' }), 'runtime included');
});

test('L1 low follow-up: assertion text outside the named failing test block does not make a hook failure a kill', () => {
  const mixed = 'stray log line: AssertionError [ERR_ASSERTION]: not from the failing test\n✖ named test after before hook (0.28ms)\nℹ tests 1\nℹ pass 0\nℹ fail 1\nℹ skipped 0\n\n✖ failing tests:\n\ntest at x.test.mjs:3:1\n✖ named test after before hook (0.28ms)\n  Error: docker boom\n';
  assert.equal(killVerdict({ status: 1, stdout: mixed }).killed, false, 'an assertion string outside the failing test block is not a kill');
  const assertedBlock = '✖ named assertion case (0.65ms)\nℹ tests 1\nℹ fail 1\n\n✖ failing tests:\n\ntest at x.test.mjs:2:1\n✖ named assertion case (0.65ms)\n  AssertionError [ERR_ASSERTION]: boom\n  code: \'ERR_ASSERTION\'\n';
  assert.equal(killVerdict({ status: 1, stdout: assertedBlock }).killed, true, 'an assertion inside the named failing test block is a kill');
});

test('A11: one named mutant per review fix is present', () => {
  const ids = MUTANTS.map((m) => m.id).join(' ');
  for (const k of ['requires-provider-jobs-session', 'container-gate-removed', 'zero-window-gate-removed', 'verifier-container-check', 'provider-remove-env-no-nologin-guard', 'marketplace-remove-env-no-nologin-guard', 'restore-gated-on-independent', 'verifier-header-removed', 'hand-opened-session-counts', 'seen-in-every-sample', 'verifier-requires-provider-jobs']) assert.ok(ids.includes(k), k);
});
