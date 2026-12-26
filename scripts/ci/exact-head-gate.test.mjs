// G01 lane L18 (S26 "never use skip-ci as acceptance"): the pre-merge evaluator accepts only a COMPLETED, successful `ci-required` check run on the EXACT head sha.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdtempSync, mkdirSync, readFileSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateExactHeadGate, commitsWithSkipToken, evaluateCandidateBinding, evaluateBaseFreshness, parseBindingArgs, positionalPr, isEntryPoint } from './exact-head-gate.mjs';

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

// W871 C1: the local base ref must equal the PR's real base tip (a stale origin/main must not pass).
test('C1 base freshness: equal passes; stale, missing or malformed fail closed', () => {
  assert.equal(evaluateBaseFreshness({ localBaseSha: H('b'), prBaseSha: H('b') }).ok, true);
  const stale = evaluateBaseFreshness({ localBaseSha: H('b'), prBaseSha: H('d') });
  assert.equal(stale.ok, false);
  assert.match(stale.problems[0], /stale local ref.*git fetch/);
  for (const bad of [undefined, '', 'abc', 'B'.repeat(40), 5]) {
    assert.equal(evaluateBaseFreshness({ localBaseSha: H('b'), prBaseSha: bad }).ok, false, `pr ${String(bad)}`);
    assert.equal(evaluateBaseFreshness({ localBaseSha: bad, prBaseSha: H('b') }).ok, false, `local ${String(bad)}`);
  }
  assert.equal(evaluateBaseFreshness({}).ok, false);
});
// W871 C2: usage errors for flag misuse.
test('C2 args: --write-evidence or --base-ref without --evidence-file is a usage error; a value starting with - is rejected', () => {
  assert.ok(parseBindingArgs(['7', '--write-evidence']).error);
  assert.ok(parseBindingArgs(['7', '--base-ref', 'origin/main']).error);
  assert.ok(parseBindingArgs(['7', '--evidence-file', '--write-evidence']).error);
  assert.ok(parseBindingArgs(['7', '--evidence-file']).error);
  assert.ok(parseBindingArgs(['7', '--evidence-file', 'e.json', '--base-ref', '--output=x']).error);
  assert.ok(parseBindingArgs(['7', '--evidence-file', '']).error);
  assert.deepEqual(parseBindingArgs(['7']), { evidenceFile: undefined, baseRef: 'origin/main', write: false });
  assert.deepEqual(parseBindingArgs(['7', '--evidence-file', 'e.json', '--write-evidence', '--base-ref', 'main']), { evidenceFile: 'e.json', baseRef: 'main', write: true });
});
// W871 C3: record metadata is compared when the candidate carries it.
test('C3 binding: a record for another repo, PR or check name fails', () => {
  const meta = { repo: 'o/r', pr: 7, requiredName: 'ci-required' };
  assert.equal(bind({ ...cand(), ...meta }, { ...cand(), ...meta }).ok, true);
  for (const over of [{ repo: 'o/x' }, { pr: 8 }, { requiredName: 'other' }]) assert.equal(bind({ ...cand(), ...meta, ...over }, { ...cand(), ...meta }).ok, false, JSON.stringify(over));
  assert.equal(bind(cand(), { ...cand(), ...meta }).ok, false, 'a record without metadata cannot satisfy a candidate that has it');
});

// W871 C4: CLI-level tests with a stubbed `gh` and a scratch git repo.
const HERE = dirname(fileURLToPath(import.meta.url));
const GATE = join(HERE, 'exact-head-gate.mjs');
function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'ehg-'));
  const g = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'a.txt'), 'a\n'); g('add', '.'); g('commit', '-qm', 'base');
  g('checkout', '-qb', 'pr'); writeFileSync(join(dir, 'b.txt'), 'b\n'); g('add', '.'); g('commit', '-qm', 'head');
  const head = g('rev-parse', 'HEAD'); g('checkout', '-q', 'main');
  g('update-ref', 'refs/remotes/origin/main', 'main');
  const bin = join(dir, 'bin'); mkdirSync(bin);
  const state = join(dir, 'state.json');
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env node
const s = JSON.parse(require('fs').readFileSync(${JSON.stringify(state)}, 'utf8'));
const a = process.argv[2] === 'api' ? process.argv[3] : '';
if (/\\/pulls\\/\\d+\\/commits/.test(a)) console.log(JSON.stringify([{ sha: s.head, commit: { message: 'head' } }]));
else if (/check-runs/.test(a)) console.log(JSON.stringify({ check_runs: [{ id: 4242, ...(s.noApp ? {} : { app: { id: 15368 } }), name: 'ci-required', head_sha: s.head, status: 'completed', conclusion: 'success', completed_at: '2026-12-27T10:00:00Z' }] }));
else console.log(JSON.stringify({ head: { sha: s.head }, base: { sha: s.base } }));
`);
  chmodSync(join(bin, 'gh'), 0o755);
  const setState = (o) => writeFileSync(state, JSON.stringify(o));
  setState({ head, base: g('rev-parse', 'main') });
  const run = (args) => spawnSync('node', [GATE, '7', '--repo', 'o/r', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  return { dir, g, head, setState, run, ev: join(dir, 'ev.json') };
}
test('C4 CLI: no binding flags behaves as before (OK, exit 0)', () => {
  const s = scratch(); const r = s.run([]);
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /exact-head-gate OK/);
});
test('C4 CLI: usage errors exit 2 and write nothing', () => {
  const s = scratch();
  assert.equal(s.run(['--write-evidence']).status, 2);
  const r = s.run(['--evidence-file', '--write-evidence']); assert.equal(r.status, 2);
  assert.equal(existsSync(join(s.dir, '--write-evidence')), false);
});
test('C4 CLI: write then compare passes; base moved with a changed tree fails; identical tree passes; malformed or missing record fails', () => {
  const s = scratch();
  assert.equal(s.run(['--evidence-file', s.ev]).status, 1, 'compare with no record fails closed');
  assert.equal(s.run(['--evidence-file', s.ev, '--write-evidence']).status, 0);
  assert.equal(s.run(['--evidence-file', s.ev]).status, 0);
  // base moves with an empty commit: same tree, passes
  s.g('commit', '-q', '--allow-empty', '-m', 'noop'); s.g('update-ref', 'refs/remotes/origin/main', 'main');
  s.setState({ head: s.head, base: s.g('rev-parse', 'main') });
  assert.equal(s.run(['--evidence-file', s.ev]).status, 0, 'identical merge tree');
  // base moves with new content: stale
  writeFileSync(join(s.dir, 'c.txt'), 'c\n'); s.g('add', '.'); s.g('commit', '-qm', 'more'); s.g('update-ref', 'refs/remotes/origin/main', 'main');
  s.setState({ head: s.head, base: s.g('rev-parse', 'main') });
  const r = s.run(['--evidence-file', s.ev]); assert.equal(r.status, 1); assert.match(r.stderr, /merge tree changed/);
  writeFileSync(s.ev, '{not json'); assert.equal(s.run(['--evidence-file', s.ev]).status, 1);
});
test('C4/C1 CLI: a stale local origin/main (GitHub base moved, local ref not fetched) fails closed', () => {
  const s = scratch();
  assert.equal(s.run(['--evidence-file', s.ev, '--write-evidence']).status, 0);
  writeFileSync(join(s.dir, 'c.txt'), 'c\n'); s.g('add', '.'); s.g('commit', '-qm', 'more');
  s.setState({ head: s.head, base: s.g('rev-parse', 'main') }); // GitHub's base moved; refs/remotes/origin/main still old
  const r = s.run(['--evidence-file', s.ev]); assert.equal(r.status, 1); assert.match(r.stderr, /stale local ref/);
  assert.equal(s.run(['--evidence-file', s.ev, '--write-evidence']).status, 1, 'write is refused on a stale base too');
});
test('C4 CLI: a merge conflict fails closed', () => {
  const s = scratch();
  s.g('checkout', '-q', 'pr'); writeFileSync(join(s.dir, 'a.txt'), 'pr\n'); s.g('commit', '-qam', 'edit a'); const head = s.g('rev-parse', 'HEAD');
  s.g('checkout', '-q', 'main'); writeFileSync(join(s.dir, 'a.txt'), 'main\n'); s.g('commit', '-qam', 'edit a main'); s.g('update-ref', 'refs/remotes/origin/main', 'main');
  s.setState({ head, base: s.g('rev-parse', 'main') });
  const r = s.run(['--evidence-file', s.ev, '--write-evidence']); assert.equal(r.status, 1); assert.match(r.stderr, /could not compute the candidate merge tree/);
});

// W913 follow-ups (W903 findings 1, 3, 4, 5 and N1).
test('W903 F1 CLI: running the gate through a symlink still prints a verdict', () => {
  const s = scratch();
  const link = join(s.dir, 'link.mjs'); symlinkSync(GATE, link);
  const r = spawnSync('node', [link, '7', '--repo', 'o/r'], { cwd: s.dir, encoding: 'utf8', env: { ...process.env, PATH: `${join(s.dir, 'bin')}:${process.env.PATH}` } });
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /exact-head-gate OK/, 'a symlinked run must not be silent');
  assert.equal(isEntryPoint(import.meta.url, undefined), false);
});
test('W903 F3 CLI: an unexpected error exits non-zero with a message (never a silent 0)', () => {
  const s = scratch();
  writeFileSync(join(s.dir, 'bin', 'gh'), '#!/bin/sh\necho boom >&2\nexit 4\n');
  const r = s.run([]);
  assert.equal(r.status, 1); assert.match(r.stderr, /exact-head-gate:/); assert.doesNotMatch(r.stdout, /OK/);
});
test('W903 F4 CLI: --write-evidence refuses a check run without an app id and writes nothing', () => {
  const s = scratch(); s.setState({ head: s.head, base: s.g('rev-parse', 'main'), noApp: true });
  const r = s.run(['--evidence-file', s.ev, '--write-evidence']);
  assert.equal(r.status, 1); assert.match(r.stderr, /no GitHub App id/); assert.equal(existsSync(s.ev), false);
});
test('W903 N1 CLI: a missing evidence module is named as such and still fails closed; a plain run still works', () => {
  const s = scratch();
  const copy = join(s.dir, 'gate-copy'); mkdirSync(copy); copyFileSync(GATE, join(copy, 'exact-head-gate.mjs'));
  const env = { ...process.env, PATH: `${join(s.dir, 'bin')}:${process.env.PATH}` };
  const r = spawnSync('node', [join(copy, 'exact-head-gate.mjs'), '7', '--repo', 'o/r', '--evidence-file', s.ev], { cwd: s.dir, encoding: 'utf8', env });
  assert.equal(r.status, 1); assert.match(r.stderr, /evidence module V223_WS_A_reuse\.mjs is missing/); assert.doesNotMatch(r.stderr, /merge tree/);
  const plain = spawnSync('node', [join(copy, 'exact-head-gate.mjs'), '7', '--repo', 'o/r'], { cwd: s.dir, encoding: 'utf8', env });
  assert.equal(plain.status, 0, plain.stderr);
});
test('W903 F5: a numeric value of a value flag is never read as the PR number', () => {
  assert.equal(positionalPr(['--evidence-file', '5', '9']), '9');
  assert.equal(positionalPr(['--repo', '5', '--check', '6']), undefined);
  assert.equal(positionalPr(['12', '--base-ref', '3']), '12');
  const s = scratch();
  const r = spawnSync('node', [GATE, '--evidence-file', '5', '--repo', 'o/r'], { cwd: s.dir, encoding: 'utf8', env: { ...process.env, PATH: `${join(s.dir, 'bin')}:${process.env.PATH}` } });
  assert.equal(r.status, 2, 'no PR number: usage error, not PR 5');
});
