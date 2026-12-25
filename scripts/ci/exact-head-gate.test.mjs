// G01 lane L18 (S26 "never use skip-ci as acceptance"): the pre-merge evaluator accepts only a COMPLETED, successful `ci-required` check run on the EXACT head sha.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateExactHeadGate, commitsWithSkipToken } from './exact-head-gate.mjs';

const HEAD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const run = (over = {}) => ({ name: 'ci-required', head_sha: HEAD, status: 'completed', conclusion: 'success', completed_at: '2026-12-26T10:00:00Z', ...over });
const gate = (runs, extra = {}) => evaluateExactHeadGate({ headSha: HEAD, checkRuns: runs, ...extra });

test('a completed success on the exact head passes', () => assert.deepEqual(gate([run()]), { ok: true, problems: [] }));
test('a skipped, neutral, cancelled, failed, timed-out or action-required run never passes', () => {
  for (const conclusion of ['skipped', 'neutral', 'cancelled', 'failure', 'timed_out', 'action_required', 'stale', null, undefined, 'weird']) assert.equal(gate([run({ conclusion })]).ok, false, String(conclusion));
});
test('a pending or in-progress run never passes (merge only after COMPLETED green)', () => {
  for (const status of ['queued', 'in_progress', 'pending', 'waiting', undefined]) assert.equal(gate([run({ status, conclusion: null })]).ok, false, String(status));
  assert.equal(gate([run({ status: 'in_progress' })]).ok, false);
});
test('a run for another sha does not count', () => assert.equal(gate([run({ head_sha: OTHER })]).ok, false));
test('no ci-required run at all fails (a skipped-token push has none)', () => {
  assert.equal(gate([]).ok, false);
  assert.equal(gate([run({ name: 'other-job' })]).ok, false);
  assert.equal(gate(undefined).ok, false);
});
test('a green run elsewhere cannot cover a red or pending one on the same head', () => {
  assert.equal(gate([run(), run({ conclusion: 'failure', completed_at: '2026-12-26T11:00:00Z' })]).ok, false, 'latest failure wins');
  assert.equal(gate([run({ conclusion: 'failure', completed_at: '2026-12-26T09:00:00Z' }), run()]).ok, true, 'a later rerun success replaces an earlier failure');
  assert.equal(gate([run(), run({ status: 'in_progress', conclusion: null, completed_at: null })]).ok, false, 'a rerun in flight blocks');
});
test('the required check name is configurable but never empty', () => {
  assert.equal(gate([run({ name: 'build' })], { requiredName: 'build' }).ok, true);
  assert.equal(gate([run({ name: '' })], { requiredName: '' }).ok, false);
});
test('a bad head sha is refused', () => {
  for (const headSha of ['', 'abc', undefined, 'g'.repeat(40)]) assert.equal(evaluateExactHeadGate({ headSha, checkRuns: [run()] }).ok, false, String(headSha));
});
test('a bad sha is refused even when a green run names that same bad sha', () => {
  for (const bad of ['abc', 'G'.repeat(40), 'A'.repeat(40)]) assert.equal(evaluateExactHeadGate({ headSha: bad, checkRuns: [run({ head_sha: bad })] }).ok, false, bad);
});
test('a skip token in any PR commit message is reported (that commit has no run, so a branch-tip green says nothing about it)', () => {
  assert.deepEqual(commitsWithSkipToken(['feat: x', 'fix: y']), []);
  assert.equal(commitsWithSkipToken(['feat: x [skip ci]']).length, 1);
  assert.equal(commitsWithSkipToken(['a', 'b [CI SKIP]', 'c\n\n[skip actions]']).length, 2);
  assert.equal(commitsWithSkipToken(['x\n\nskip-checks: true']).length, 1);
  assert.deepEqual(commitsWithSkipToken([]), []);
});
test('with commit messages given, a skip token fails the gate even when the head run is green', () => {
  const r = gate([run()], { commitMessages: ['x', 'y [skip ci]'] });
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /skip/i.test(p)));
});
