// G01 lane L18 (S26 "never use skip-ci as acceptance"): the pre-merge evaluator accepts only a COMPLETED, successful `ci-required` check run on the EXACT head sha.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateExactHeadGate, commitsWithSkipToken, evaluateCandidateBinding } from './exact-head-gate.mjs';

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

// W658: the token is built from parts so this file never carries it as a literal.
const TOKEN = '[' + 'skip ci' + ']';
test('W658: no run on a head whose commit carries the token says so, names the cause and the remedy, and still fails', () => {
  const r = gate([], { headCommitMessage: `feat: x ${TOKEN}`, commitMessages: ['a', `feat: x ${TOKEN}`] });
  assert.equal(r.ok, false);
  const text = r.problems.join(' | ');
  assert.match(text, /head commit .*skip token.*suppressed CI/i);
  assert.match(text, /push a new head without the token/i);
  assert.doesNotMatch(text, /^no ci-required check run/i, 'the generic message is replaced, not left first');
});
test('W658: the head commit is taken from the last commit message when headCommitMessage is not given', () => {
  const r = gate([], { commitMessages: ['a', `b ${TOKEN}`] });
  assert.match(r.problems.join(' | '), /head commit .*suppressed CI/i);
});
test('W658: a token only in an earlier commit still fails closed, with the remedy, and keeps the generic no-run problem', () => {
  const r = gate([], { headCommitMessage: 'clean', commitMessages: [`old ${TOKEN}`, 'clean'] });
  assert.equal(r.ok, false);
  const text = r.problems.join(' | ');
  assert.match(text, /no ci-required check run/i);
  assert.match(text, /push a new head without the token/i);
  assert.doesNotMatch(text, /head commit .*suppressed/i);
});
test('W658: a green head run does not excuse a token on the head commit', () => {
  const r = gate([run()], { headCommitMessage: `x ${TOKEN}`, commitMessages: [`x ${TOKEN}`] });
  assert.equal(r.ok, false);
  assert.match(r.problems.join(' | '), /push a new head without the token/i);
});
test('W658: without any token the generic no-run message is unchanged', () => {
  const r = gate([], { headCommitMessage: 'clean', commitMessages: ['clean'] });
  assert.equal(r.ok, false);
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /^no ci-required check run on exact head aaaaaaaa/);
});

// V22.3 WS-A+3: candidate binding (opt-in, fail-closed). Hashes are fake 40-hex values.
const H = (c) => c.repeat(40);
const cand = (over = {}) => ({ headSha: H('a'), baseSha: H('b'), mergeTreeHash: H('c'), ...over });
const bind = (record, current) => evaluateCandidateBinding({ record, current });
test('binding: identical head, base and merge tree passes', () => assert.deepEqual(bind(cand(), cand()), { ok: true, problems: [] }));
test('binding: base moved but merge tree byte-identical passes (same content would be merged)', () => assert.equal(bind(cand(), cand({ baseSha: H('d') })).ok, true));
test('binding: base moved and merge tree changed is stale and names both', () => {
  const r = bind(cand(), cand({ baseSha: H('d'), mergeTreeHash: H('e') }));
  assert.equal(r.ok, false);
  assert.match(r.problems.join(' '), /stale.*re-qualify/);
  assert.match(r.problems.join(' '), /base moved/);
});
test('binding: merge tree changed with the same base is stale (e.g. forged or rewritten head content)', () => assert.equal(bind(cand(), cand({ mergeTreeHash: H('e') })).ok, false));
test('binding: a record for another head is stale evidence even when tree and base match', () => {
  const r = bind(cand({ headSha: H('f') }), cand());
  assert.equal(r.ok, false);
  assert.match(r.problems.join(' '), /stale evidence/);
});
test('binding: missing, null or non-object record fails closed', () => {
  for (const record of [undefined, null, 'x', 5]) assert.equal(bind(record, cand()).ok, false, String(record));
});
test('binding: partial or malformed record fields fail closed (never treated as a wildcard)', () => {
  for (const f of ['headSha', 'baseSha', 'mergeTreeHash']) {
    for (const v of [undefined, '', 'abc', 'G'.repeat(40), 'A'.repeat(40), 7]) {
      assert.equal(bind(cand({ [f]: v }), cand()).ok, false, `record ${f}=${String(v)}`);
      assert.equal(bind(cand(), cand({ [f]: v })).ok, false, `current ${f}=${String(v)}`);
    }
  }
});
test('binding: two undefined/empty sides never match each other', () => {
  assert.equal(bind({}, {}).ok, false);
  assert.equal(bind(cand({ mergeTreeHash: undefined }), cand({ mergeTreeHash: undefined })).ok, false);
});
test('binding: current values missing fails closed', () => assert.equal(bind(cand(), undefined).ok, false));
test('binding does not change the base verdict: a red head stays red regardless of the binding module', () => {
  assert.equal(gate([run({ conclusion: 'failure' })]).ok, false);
});
