// V22.3 WS-A follow-up (W896): evidence binding on top of the W868 candidate binding. Offline: pure tests plus CLI tests with a stub `gh` and a scratch git repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA, evidenceFor, checkEvidenceAgainstLiveRuns, evaluateCandidateReuse } from './V223_WS_A_reuse.mjs';

const H = (c) => c.repeat(40);
const HEAD = H('a'), BASE = H('b'), TREE = H('c');
const liveRun = (o = {}) => ({ id: 4242, app: { id: 15368 }, name: 'ci-required', head_sha: HEAD, status: 'completed', conclusion: 'success', completed_at: '2026-12-27T10:00:00Z', ...o });
const meta = { repo: 'o/r', pr: 7, requiredName: 'ci-required' };
const cur = (o = {}) => ({ headSha: HEAD, baseSha: BASE, mergeTreeHash: TREE, ...meta, ...o });
const rec = (o = {}) => ({ schema: SCHEMA, ...cur(), evidenceFor: evidenceFor({ checkRuns: [liveRun()], headSha: HEAD }), ...o });
const reuse = (over = {}) => evaluateCandidateReuse({ record: rec(), current: cur(), checkRuns: [liveRun()], prBaseSha: BASE, ...over });

test('evidenceFor picks the newest completed success run on the head and records id, completed_at and app id', () => {
  const e = evidenceFor({ checkRuns: [liveRun({ id: 1, completed_at: '2026-12-27T09:00:00Z' }), liveRun({ id: 2 }), liveRun({ id: 3, conclusion: 'failure', completed_at: '2026-12-27T11:00:00Z' }), liveRun({ id: 4, head_sha: H('d') })], headSha: HEAD });
  assert.deepEqual(e, { checkRunId: 2, checkName: 'ci-required', checkHeadSha: HEAD, conclusion: 'success', completedAt: '2026-12-27T10:00:00Z', appId: 15368 });
  assert.equal(evidenceFor({ checkRuns: [liveRun({ status: 'in_progress', conclusion: null })], headSha: HEAD }), null);
  assert.equal(evidenceFor({ checkRuns: undefined, headSha: HEAD }), null);
});
test('same head, same base: OBSERVATION_EXACT (not "tested by CI")', () => assert.deepEqual(reuse(), { ok: true, class: 'OBSERVATION_EXACT', problems: [] }));
test('base moved with identical merge tree: TREE_EQUIVALENT', () => {
  const v = reuse({ current: cur({ baseSha: H('e') }), prBaseSha: H('e') });
  assert.equal(v.ok, true); assert.equal(v.class, 'TREE_EQUIVALENT');
});
// F1: stale local base
test('F1 stale local base ref is rejected before anything else (local base differs from the PR base on GitHub)', () => {
  const v = reuse({ current: cur({ baseSha: BASE }), prBaseSha: H('e') });
  assert.equal(v.ok, false); assert.equal(v.problems.length, 1); assert.match(v.problems[0], /stale local ref.*git fetch/);
});
test('F1 a missing or malformed PR base fails closed', () => { for (const p of [undefined, '', 'abc']) assert.equal(reuse({ prBaseSha: p }).ok, false, String(p)); });
// F7: right reason, and only that reason
test('F7 merge tree changed is the one reported reason when the evidence itself is valid', () => {
  const v = reuse({ current: cur({ baseSha: H('e'), mergeTreeHash: H('f') }), prBaseSha: H('e') });
  assert.equal(v.ok, false); assert.equal(v.problems.length, 1); assert.match(v.problems[0], /merge tree changed/);
});
test('head moved is rejected for the head reason only', () => {
  const v = reuse({ current: cur({ headSha: H('d') }) });
  assert.equal(v.ok, false); assert.match(v.problems.join(';'), /stale evidence/);
});
// F3: evidence must match the live run
test('F3 evidence-only record (null) and a missing evidence block are rejected', () => {
  for (const evidenceFor_ of [null, undefined]) assert.match(reuse({ record: rec({ evidenceFor: evidenceFor_ }) }).problems.join(';'), /no check evidence/);
});
test('F3 a record cannot stand in for a check: run id absent from the live list, other id, other head, failure, pending, rerun, other name, other app', () => {
  const cases = [
    [[], /not found in the live check runs/],
    [[liveRun({ id: 9 })], /not found in the live check runs/],
    [[liveRun({ head_sha: H('d') })], /belongs to head/],
    [[liveRun({ conclusion: 'failure' })], /not completed\/success/],
    [[liveRun({ status: 'in_progress', conclusion: null })], /not completed\/success/],
    [[liveRun({ completed_at: '2026-12-27T12:00:00Z' })], /completion time differs/],
    [[liveRun({ name: 'other' })], /is named/],
    [[liveRun({ app: { id: 1 } })], /produced by app/],
    [[liveRun({ app: undefined })], /produced by app/],
  ];
  for (const [runs, re] of cases) { const v = reuse({ checkRuns: runs }); assert.equal(v.ok, false, String(re)); assert.match(v.problems.join(';'), re); }
});
test('F3/F4 evidence missing its app id, run id, or completed_at is rejected; a pinned expected app id is enforced', () => {
  for (const drop of ['appId', 'checkRunId', 'completedAt']) { const e = { ...rec().evidenceFor, [drop]: undefined }; assert.equal(reuse({ record: rec({ evidenceFor: e }) }).ok, false, drop); }
  assert.equal(reuse({ expectedAppId: 15368 }).ok, true);
  assert.match(reuse({ expectedAppId: 7 }).problems.join(';'), /not the expected 7/);
});
test('wrong schema, other repo/PR/check name, and a forged-looking identical record without a live run are rejected', () => {
  assert.match(reuse({ record: rec({ schema: 'x' }) }).problems.join(';'), /unknown record schema/);
  for (const over of [{ repo: 'o/x' }, { pr: 8 }, { requiredName: 'other' }]) assert.equal(reuse({ record: rec(over) }).ok, false, JSON.stringify(over));
  assert.equal(reuse({ checkRuns: [] }).ok, false);
});
test('checkEvidenceAgainstLiveRuns never accepts without a live list', () => assert.equal(checkEvidenceAgainstLiveRuns({ record: rec(), checkRuns: undefined }).length > 0, true));

// F9 (and F7 on real git): CLI path, stub gh serves check runs and the PR; the check run is NOT read from a file.
const HERE = dirname(fileURLToPath(import.meta.url));
const GATE = join(HERE, 'exact-head-gate.mjs');
function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'wsa-'));
  const g = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8' }).trim();
  g('init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'a.txt'), 'a\n'); g('add', '.'); g('commit', '-qm', 'base');
  g('checkout', '-qb', 'pr'); writeFileSync(join(dir, 'b.txt'), 'b\n'); g('add', '.'); g('commit', '-qm', 'head');
  const head = g('rev-parse', 'HEAD'); g('checkout', '-q', 'main'); g('update-ref', 'refs/remotes/origin/main', 'main');
  const bin = join(dir, 'bin'); mkdirSync(bin);
  const state = join(dir, 'state.json');
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env node
const s = JSON.parse(require('fs').readFileSync(${JSON.stringify(state)}, 'utf8'));
const a = process.argv[2] === 'api' ? process.argv[3] : '';
if (/\\/pulls\\/\\d+\\/commits/.test(a)) console.log(JSON.stringify([{ sha: s.head, commit: { message: 'head' } }]));
else if (/check-runs/.test(a)) console.log(JSON.stringify({ check_runs: s.runs }));
else console.log(JSON.stringify({ head: { sha: s.head }, base: { sha: s.base } }));
`);
  chmodSync(join(bin, 'gh'), 0o755);
  const st = { head, base: g('rev-parse', 'main'), runs: [{ id: 4242, app: { id: 15368 }, name: 'ci-required', head_sha: head, status: 'completed', conclusion: 'success', completed_at: '2026-12-27T10:00:00Z' }] };
  const set = (o) => { Object.assign(st, o); writeFileSync(state, JSON.stringify(st)); }; set({});
  const run = (args) => spawnSync('node', [GATE, '7', '--repo', 'o/r', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  return { dir, g, st, set, run, ev: join(dir, 'ev.json') };
}
test('F9 CLI: write records evidenceFor from the gate\'s own gh call; compare prints OBSERVATION_EXACT and the observation caveat', () => {
  const s = scratch();
  const w = s.run(['--evidence-file', s.ev, '--write-evidence']); assert.equal(w.status, 0, w.stderr);
  const r = JSON.parse(readFileSync(s.ev, 'utf8'));
  assert.equal(r.schema, SCHEMA); assert.equal(r.evidenceFor.checkRunId, 4242); assert.equal(r.evidenceFor.appId, 15368); assert.equal(r.evidenceFor.completedAt, '2026-12-27T10:00:00Z');
  for (const f of ['headSha', 'baseSha', 'mergeTreeHash', 'repo', 'pr', 'requiredName']) assert.ok(f in r, `W868 field ${f} kept`);
  const c = s.run(['--evidence-file', s.ev]); assert.equal(c.status, 0, c.stderr);
  assert.match(c.stdout, /OBSERVATION_EXACT/); assert.match(c.stdout, /not what CI tested/);
});
test('F9 CLI: a W868-style record without evidenceFor/schema is rejected; a forged evidence block with another run id is rejected', () => {
  const s = scratch(); assert.equal(s.run(['--evidence-file', s.ev, '--write-evidence']).status, 0);
  const r = JSON.parse(readFileSync(s.ev, 'utf8'));
  const { schema, evidenceFor: _e, ...old } = r; writeFileSync(s.ev, JSON.stringify(old));
  const a = s.run(['--evidence-file', s.ev]); assert.equal(a.status, 1); assert.match(a.stderr, /unknown record schema|no check evidence/);
  writeFileSync(s.ev, JSON.stringify({ ...r, evidenceFor: { ...r.evidenceFor, checkRunId: 999 } }));
  const b = s.run(['--evidence-file', s.ev]); assert.equal(b.status, 1); assert.match(b.stderr, /not found in the live check runs/);
});
test('F9 CLI: a rerun (new completed_at, new id) after the record is rejected; the record is never enough on its own', () => {
  const s = scratch(); assert.equal(s.run(['--evidence-file', s.ev, '--write-evidence']).status, 0);
  s.set({ runs: [{ ...s.st.runs[0], id: 5000, completed_at: '2026-12-27T12:00:00Z' }] });
  const r = s.run(['--evidence-file', s.ev]); assert.equal(r.status, 1); assert.match(r.stderr, /not found in the live check runs/);
});
test('F1 CLI: stale local origin/main fails with the stale-ref reason on compare', () => {
  const s = scratch(); assert.equal(s.run(['--evidence-file', s.ev, '--write-evidence']).status, 0);
  writeFileSync(join(s.dir, 'c.txt'), 'c\n'); s.g('add', '.'); s.g('commit', '-qm', 'more');
  s.set({ base: s.g('rev-parse', 'main') });
  const r = s.run(['--evidence-file', s.ev]); assert.equal(r.status, 1); assert.match(r.stderr, /stale local ref/);
});
test('F7 CLI on real git: base moved with new content fails for the merge-tree reason, with valid evidence; empty-commit base move is TREE_EQUIVALENT', () => {
  const s = scratch(); assert.equal(s.run(['--evidence-file', s.ev, '--write-evidence']).status, 0);
  s.g('commit', '-q', '--allow-empty', '-m', 'noop'); s.g('update-ref', 'refs/remotes/origin/main', 'main'); s.set({ base: s.g('rev-parse', 'main') });
  const t = s.run(['--evidence-file', s.ev]); assert.equal(t.status, 0, t.stderr); assert.match(t.stdout, /TREE_EQUIVALENT/);
  writeFileSync(join(s.dir, 'c.txt'), 'c\n'); s.g('add', '.'); s.g('commit', '-qm', 'more'); s.g('update-ref', 'refs/remotes/origin/main', 'main'); s.set({ base: s.g('rev-parse', 'main') });
  const r = s.run(['--evidence-file', s.ev]); assert.equal(r.status, 1); assert.match(r.stderr, /merge tree changed/); assert.doesNotMatch(r.stderr, /not found|evidence|stale local/);
});
test('F9 CLI: write refuses when no completed success run exists (the gate fails first); the gate verdict still runs before any binding', () => {
  const s = scratch(); s.set({ runs: [] });
  const r = s.run(['--evidence-file', s.ev, '--write-evidence']); assert.equal(r.status, 1); assert.match(r.stderr, /no ci-required check run/);
});
