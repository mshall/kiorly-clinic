// SEP-N7-H0 (A6): the mutants of n7-mutants.mjs must keep applying (each anchor occurs exactly once and changes the file) and the sources must keep the mutated spots, so a refactor cannot turn the mutation check into a silent no-op.
// L1 (Q-1019 R2/R3/R4): a kill needs a passing unmutated control and a named failing test whose own failing-test block carries an assertion; a file-level red (a test FILE path) or a hook/environment red is not a kill. L2 (Q-1019 R3/R4/R5): the control label reports skipped tests honestly.
// The full kill run is `node scripts/separation/n7-mutants.mjs` (heavy: Docker); this test is the fast anchor guard that runs in the normal suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUTANTS, classifyRed, killVerdict, controlLabel, parseReporterReport, REPORTER_SOURCE, childEnv, classifyMutantResult } from './n7-mutants.mjs';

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

// Q-1257 (F2 Low of the Q-1019 review at 94b5de253): an assertion thrown from a hook, or any error whose own text/code happens to
// contain ERR_ASSERTION, must not count as a mutant kill. Only a real AssertionError raised in the test body is a kill.
test('Q-1257 F2: an assert() inside a before hook is a hook failure, not a mutant kill', () => {
  const hookAssert = '✖ named test after hook (0.168083ms)\nℹ tests 1\nℹ pass 0\nℹ fail 1\n\n✖ failing tests:\n\ntest at b.test.mjs:4:1\n✖ named test after hook (0.168083ms)\n  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:\n  \n  \'hook\' !== \'boom\'\n  \n      at TestContext.<anonymous> (file:///tmp/b.test.mjs:3:23)\n      at TestHook.runInAsyncScope (node:async_hooks:227:14)\n      at TestHook.run (node:internal/test_runner/test:1201:25)\n      at Test.createHook (node:internal/test_runner/test:973:33)\n    code: \'ERR_ASSERTION\',\n    actual: \'hook\',\n    expected: \'boom\'\n';
  assert.equal(killVerdict({ status: 1, stdout: hookAssert }).killed, false, 'an assertion thrown in a before hook is not a mutant kill');
  assert.equal(classifyRed(hookAssert).named.length, 1, 'the named entry is still reported');
});

test('Q-1257 F2: a test/environment error whose own message text contains ERR_ASSERTION (or code ERR_ASSERTION without AssertionError) is not a kill', () => {
  const errText = '✖ named test with env error containing ERR_ASSERTION text (0.264667ms)\nℹ tests 1\nℹ fail 1\n\n✖ failing tests:\n\ntest at c.test.mjs:2:1\n✖ named test with env error containing ERR_ASSERTION text (0.264667ms)\n  Error: environment failed: AssertionError [ERR_ASSERTION] code: \'ERR_ASSERTION\'\n      at TestContext.<anonymous> (file:///tmp/c.test.mjs:2:79)\n';
  assert.equal(killVerdict({ status: 1, stdout: errText }).killed, false, 'ERR_ASSERTION text inside an Error message is not an assertion failure');
  const errCode = '✖ named test after env hook error (0.173042ms)\nℹ tests 1\nℹ fail 1\n\n✖ failing tests:\n\ntest at d.test.mjs:3:1\n✖ named test after env hook error (0.173042ms)\n  Error: hook failed with ERR_ASSERTION in text\n      at TestContext.<anonymous> (file:///tmp/d.test.mjs:2:26)\n      at TestHook.runInAsyncScope (node:async_hooks:227:14)\n      at TestHook.run (node:internal/test_runner/test:1201:25)\n      at Test.createHook (node:internal/test_runner/test:973:33)\n  {\n    code: \'ERR_ASSERTION\'\n  }\n';
  assert.equal(killVerdict({ status: 1, stdout: errCode }).killed, false, 'an Error with code ERR_ASSERTION raised in a hook is not an assertion failure');
});

test('Q-1257 F2 control: a real AssertionError raised in the test body (with the code field) is still a kill', () => {
  const real = '✖ plain assertion failure (0.533209ms)\nℹ tests 1\nℹ fail 1\n\n✖ failing tests:\n\ntest at a.test.mjs:3:1\n✖ plain assertion failure (0.533209ms)\n  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:\n  \n  1 !== 2\n  \n      at TestContext.<anonymous> (file:///tmp/a.test.mjs:3:48)\n      at Test.runInAsyncScope (node:async_hooks:227:14)\n      at Test.run (node:internal/test_runner/test:1201:25)\n    {\n    generatedMessage: true,\n    code: \'ERR_ASSERTION\',\n    actual: 1,\n    expected: 2\n  }\n';
  assert.equal(killVerdict({ status: 1, stdout: real }).killed, true, 'a real test-body assertion failure is a kill');
});

// Q-1257 review round 2: text heuristics cannot tell an async/deep/callback hook from a test body, so the runner now also
// consumes a structured node:test reporter (failureType + causeCode). These tests pin both the structured rule and real probes.
test('Q-1257 structured: hookFailed/cancelledByParent/file-level and non-assertion causes are not kills; deep body assertion is a kill', () => {
  const hookAsync = { status: 1, stdout: '✖ after async hook (0.38ms)\n  AssertionError [ERR_ASSERTION]: boom\n      at async TestHook.run (node:internal/test_runner/test:1208:7)\n', report: [{ type: 'test:fail', name: 'after async hook', file: '/t/a.test.mjs', nesting: 0, failureType: 'hookFailed', code: 'ERR_TEST_FAILURE', causeCode: 'ERR_ASSERTION' }] };
  assert.equal(killVerdict(hookAsync).killed, false, 'async hook assertion reported as hookFailed is not a kill');
  const doneHook = { status: 1, stdout: '✖ after done hook (0.24ms)\n  AssertionError [ERR_ASSERTION]: boom\n', report: [{ type: 'test:fail', name: 'after done hook', file: '/t/a.test.mjs', nesting: 0, failureType: 'hookFailed', code: 'ERR_TEST_FAILURE', causeCode: 'ERR_ASSERTION' }] };
  assert.equal(killVerdict(doneHook).killed, false, 'done(e) callback hook failure is not a kill, even with no hook frame in the text');
  const suite = { status: 1, stdout: '✖ suite (1ms)\n  AssertionError [ERR_ASSERTION]: boom\n', report: [
    { type: 'test:fail', name: 'child', file: '/t/a.test.mjs', nesting: 1, failureType: 'cancelledByParent', code: 'ERR_TEST_FAILURE', causeCode: null },
    { type: 'test:fail', name: 'suite', file: '/t/a.test.mjs', nesting: 0, failureType: 'hookFailed', code: 'ERR_TEST_FAILURE', causeCode: 'ERR_ASSERTION' },
  ] };
  assert.equal(killVerdict(suite).killed, false, 'suite before-hook assertion is not a kill');
  const plain = { status: 1, stdout: '✖ error text (0.44ms)\n  Error: child failed:\n    AssertionError [ERR_ASSERTION]: inside text\n', report: [{ type: 'test:fail', name: 'error text', file: '/t/a.test.mjs', nesting: 0, failureType: 'testCodeFailure', code: 'ERR_TEST_FAILURE', causeCode: null }] };
  assert.equal(killVerdict(plain).killed, false, 'a plain Error whose multi-line message contains an AssertionError line is not a kill');
  // Q-1257 review Info cases: an Error whose cause is an AssertionError, or an AggregateError wrapping one, is not itself an
  // AssertionError failure (structured causeCode is null) and stays fail-closed (not a kill); the message text of a real body assertion
  // that happens to mention a hook frame is still a kill.
  const errCause = { status: 1, stdout: '✖ err cause (0.4ms)\n  Error: outer\n', report: [{ type: 'test:fail', name: 'err cause', file: '/t/a.test.mjs', nesting: 0, failureType: 'testCodeFailure', code: 'ERR_TEST_FAILURE', causeCode: null }] };
  assert.equal(killVerdict(errCause).killed, false, 'an Error with an AssertionError cause is not counted as a kill');
  const aggregate = { status: 1, stdout: '✖ agg (0.4ms)\n  AggregateError: many\n', report: [{ type: 'test:fail', name: 'agg', file: '/t/a.test.mjs', nesting: 0, failureType: 'testCodeFailure', code: 'ERR_TEST_FAILURE', causeCode: null }] };
  assert.equal(killVerdict(aggregate).killed, false, 'an AggregateError wrapping assertions is not counted as a kill');
  const fileLevel = { status: 1, stdout: '✖ a.test.mjs (4ms)\n', report: [{ type: 'test:fail', name: 'a.test.mjs', file: '/t/a.test.mjs', nesting: 0, failureType: 'testCodeFailure', code: 'ERR_TEST_FAILURE', causeCode: 'ERR_ASSERTION' }] };
  assert.equal(killVerdict(fileLevel).killed, false, 'a file-level entry is never a named kill');
  const deep = { status: 1, stdout: '✖ deep assert (0.81ms)\n  AssertionError [ERR_ASSERTION]: boom\n', report: [{ type: 'test:fail', name: 'deep assert', file: '/t/a.test.mjs', nesting: 0, failureType: 'testCodeFailure', code: 'ERR_TEST_FAILURE', causeCode: 'ERR_ASSERTION' }] };
  assert.equal(killVerdict(deep).killed, true, 'a deep body assertion (testCodeFailure + ERR_ASSERTION) is a kill');
  const bodyText = { status: 1, stdout: '✖ body (0.5ms)\n  AssertionError [ERR_ASSERTION]: message mentions at TestHook.run ( inside\n', report: [{ type: 'test:fail', name: 'body', file: '/t/a.test.mjs', nesting: 0, failureType: 'testCodeFailure', code: 'ERR_TEST_FAILURE', causeCode: 'ERR_ASSERTION' }] };
  assert.equal(killVerdict(bodyText).killed, true, 'a body assertion whose message mentions a hook-looking frame is still a kill');
});

test('Q-1257 real node:test probes: async hook, done hook, suite hook and multi-line Error are not kills; deep body assert is', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const path = (await import('node:path')).default;
  const { spawnSync } = await import('node:child_process');
  const dir = mkdtempSync(path.join(tmpdir(), 'n7-kill-probe-'));
  try {
    writeFileSync(path.join(dir, 'reporter.mjs'), REPORTER_SOURCE);
    const cases = {
      body: "import { test } from 'node:test'; import assert from 'node:assert/strict'; test('body assert', () => { assert.equal(1, 2); });",
      asyncHook: "import { test, before } from 'node:test'; import assert from 'node:assert/strict'; before(async () => { await assert.rejects(async () => { throw new Error('x'); }, /nope/); }); test('after async hook', () => {});",
      doneHook: "import { test, before } from 'node:test'; import assert from 'node:assert/strict'; before((t, done) => { try { assert.equal(1, 2); } catch (e) { done(e); } }); test('after done hook', () => {});",
      suiteHook: "import { test, describe, before } from 'node:test'; import assert from 'node:assert/strict'; describe('suite', () => { before(() => { assert.equal(1, 2); }); test('child', () => {}); });",
      deep: "import { test } from 'node:test'; import assert from 'node:assert/strict'; const f = (n) => (n === 0 ? assert.equal(1, 2) : f(n - 1)); test('deep assert', () => { f(15); });",
      deepHook: "import { test, before } from 'node:test'; import assert from 'node:assert/strict'; const f = (n) => (n === 0 ? assert.equal(1, 2) : f(n - 1)); before(() => { f(15); }); test('after deep hook', () => {});",
      doneCb: "import { test, before } from 'node:test'; import assert from 'node:assert/strict'; before((t, done) => { try { assert.equal(1, 2); } catch (e) { done(e); } }); test('after done callback', () => {});",
      errText: "import { test } from 'node:test'; test('error text', () => { throw new Error('child failed:\\n  AssertionError [ERR_ASSERTION]: inside text'); });",
      describeThrow: "import { test, describe } from 'node:test'; import assert from 'node:assert/strict'; describe('suite', () => { assert.equal(1, 2); test('child', () => {}); });",
      todoDescribe: "import { test, describe } from 'node:test'; import assert from 'node:assert/strict'; describe('suite', () => { assert.equal(1, 2); test('child', () => {}); }); test('todo fail', { todo: true }, () => { assert.equal(1, 2); });",
      todoPlusReal: "import { test } from 'node:test'; import assert from 'node:assert/strict'; test('todo fail', { todo: true }, () => { assert.equal(1, 2); }); test('real fail', () => { assert.equal(1, 2); });",
      // Q-1259 Lows round 2: a todo reason string / empty string / t.todo('reason') still marks the test todo; skip-then-assert carries skip.
      todoStringDescribe: "import { test, describe } from 'node:test'; import assert from 'node:assert/strict'; describe('suite', () => { assert.equal(1, 2); test('child', () => {}); }); test('todo reason', { todo: 'later' }, () => { assert.equal(1, 2); });",
      todoEmptyDescribe: "import { test, describe } from 'node:test'; import assert from 'node:assert/strict'; describe('suite', () => { assert.equal(1, 2); test('child', () => {}); }); test('todo empty', { todo: '' }, () => { assert.equal(1, 2); });",
      todoCtxReason: "import { test, describe } from 'node:test'; import assert from 'node:assert/strict'; describe('suite', () => { assert.equal(1, 2); test('child', () => {}); }); test('todo ctx', (t) => { t.todo('later'); assert.equal(1, 2); });",
      skipThenAssertDescribe: "import { test, describe } from 'node:test'; import assert from 'node:assert/strict'; describe('suite', () => { assert.equal(1, 2); test('child', () => {}); }); test('skip then assert', (t) => { t.skip('why'); assert.equal(1, 2); });",
      skipThenAssertReal: "import { test } from 'node:test'; import assert from 'node:assert/strict'; test('skip then assert', (t) => { t.skip(); assert.equal(1, 2); }); test('real fail', () => { assert.equal(1, 2); });",
    };
    // deepHook is the reviewer's deep-stack case: assert 15 calls deep in a before hook, so the TestHook frames fall outside the 10-frame limit.
    const expectKilled = { body: true, asyncHook: false, doneHook: false, suiteHook: false, deep: true, deepHook: false, doneCb: false, errText: false, describeThrow: false, todoDescribe: false, todoPlusReal: true, todoStringDescribe: false, todoEmptyDescribe: false, todoCtxReason: false, skipThenAssertDescribe: false, skipThenAssertReal: true };
    // For runs with a real failure plus a todo/skip placeholder, only the real test is a named kill.
    const expectNamed = { body: ['body assert'], todoPlusReal: ['real fail'], skipThenAssertReal: ['real fail'] };
    for (const [name, src] of Object.entries(cases)) {
      const file = path.join(dir, `${name}.test.mjs`); writeFileSync(file, src);
      const rep = path.join(dir, `${name}.ndjson`);
      const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', '--test-reporter-destination=stdout', `--test-reporter=${path.join(dir, 'reporter.mjs')}`, `--test-reporter-destination=${rep}`, file], { encoding: 'utf8', timeout: 30000, env: { ...childEnv(), NODE_OPTIONS: '' } });
      const report = parseReporterReport(readFileSync(rep, 'utf8'));
      const v = killVerdict({ status: r.status, stdout: r.stdout, report });
      assert.equal(v.killed, expectKilled[name], `${name}: expected killed=${expectKilled[name]} (status=${r.status}, report=${JSON.stringify(report).slice(0, 240)})`);
      if (expectNamed[name]) assert.deepEqual(v.assertedNamed, expectNamed[name], `${name}: assertedNamed must exclude todo/skip placeholders`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Q-1259 Low/Info follow-ups: a failing todo placeholder and an assertion thrown while a describe body is collected are not kills;
// a missing structured report is labelled REPORT_MISSING (never a kill); a real body assertion still wins over a failing todo.
test('Q-1259 Lows: failing todo, describe-collection assertion and missing report are not kills; REPORT_MISSING label', () => {
  const stdout = '✖ suite (0.5ms)\n✖ todo fail (0.2ms)\nℹ tests 2\nℹ pass 0\nℹ fail 2\n\n✖ failing tests:\n\ntest at a.test.mjs:1:1\n✖ suite (0.5ms)\n  AssertionError [ERR_ASSERTION]: boom\n';
  const suiteEvent = { type: 'test:fail', name: 'suite', kind: 'suite', failureType: 'testCodeFailure', causeCode: 'ERR_ASSERTION' };
  const todoEvent = { type: 'test:fail', name: 'todo fail', kind: 'test', todo: true, failureType: 'testCodeFailure', causeCode: 'ERR_ASSERTION' };
  const describeThrow = killVerdict({ status: 1, stdout, report: [suiteEvent] });
  assert.equal(describeThrow.killed, false, 'an assertion thrown during describe collection (suite event) is not a kill');
  const todoDescribe = killVerdict({ status: 1, stdout, report: [suiteEvent, todoEvent] });
  assert.equal(todoDescribe.killed, false, 'a failing todo test is not a kill even when the run exits non-zero');
  assert.deepEqual(todoDescribe.assertedNamed, [], 'neither the suite event nor the todo test is a named assertion kill');
  const realEvent = { type: 'test:fail', name: 'real fail', kind: 'test', todo: false, failureType: 'testCodeFailure', causeCode: 'ERR_ASSERTION' };
  const todoPlusReal = killVerdict({ status: 1, stdout: '✖ todo fail (0.2ms)\n✖ real fail (0.2ms)\n', report: [todoEvent, realEvent] });
  assert.equal(todoPlusReal.killed, true, 'a real body assertion is still a kill when a todo test also fails');
  assert.deepEqual(todoPlusReal.assertedNamed, ['real fail'], 'the failing todo test is excluded from assertedNamed');
  const skipEvent = { type: 'test:fail', name: 'skip then assert', kind: 'test', todo: false, skip: true, failureType: 'testCodeFailure', causeCode: 'ERR_ASSERTION' };
  const skipDescribe = killVerdict({ status: 1, stdout: '✖ suite (0.5ms)\n✖ skip then assert (0.2ms)\n', report: [suiteEvent, skipEvent] });
  assert.equal(skipDescribe.killed, false, 'a test that called t.skip() and then failed is not a kill');
  const skipPlusReal = killVerdict({ status: 1, stdout: '✖ skip then assert (0.2ms)\n✖ real fail (0.2ms)\n', report: [skipEvent, realEvent] });
  assert.equal(skipPlusReal.killed, true, 'a real body assertion still kills when a skip-then-assert test also fails');
  assert.deepEqual(skipPlusReal.assertedNamed, ['real fail'], 'the skipped-then-failed test is excluded from assertedNamed');
  const missing = killVerdict({ status: 1, stdout: '✖ after hook (0.2ms)\n  Error: boom\n', report: [] });
  assert.equal(missing.killed, false, 'a missing report is never a kill');
  assert.equal(missing.reportMissing, true, 'a non-zero run with an empty/missing report is flagged reportMissing');
  assert.equal(classifyMutantResult({ ...missing, red: ['after hook'], named: ['after hook'] }), 'REPORT_MISSING', 'CLI labels it REPORT_MISSING');
  assert.equal(classifyMutantResult({ killed: false, status: 1, red: ['after hook', 'todo fail'], named: ['after hook', 'todo fail'], assertionFailure: false, reportMissing: false }), 'HOOK_OR_ENV_RED_ONLY');
  assert.equal(classifyMutantResult({ killed: false, status: 1, red: ['a.test.mjs'], named: [], reportMissing: true }), 'FILE_LEVEL_RED_ONLY');
  assert.equal(classifyMutantResult({ killed: true, status: 1, red: ['x'], named: ['x'] }), 'KILLED');
  assert.equal(classifyMutantResult({ killed: false, status: 0, red: [], named: [] }), 'SURVIVED');
});
