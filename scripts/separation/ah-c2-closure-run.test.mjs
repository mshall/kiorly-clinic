// Q-476 R1 point 9 (G1..G3) closure-run recorder tests. Written first (red). FIXTURE_TESTED only: injected git runner, no network, no gh.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordClosureRun, RUN_VERSION } from './ah-c2-closure-run.mjs';

const T = 'a'.repeat(40), OM = 'b'.repeat(40), H0 = 'c'.repeat(40);
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const REVIEWS = '{"records":[]}\n', HEADS = '{"clinic":"' + T + '"}\n', NOW = '2026-12-28T12:00:00Z';
// injectable runner: returns {status, stdout}; ancestor answers by `ancestor`
const runner = ({ ancestor = true, h0Ancestor = true, originMain = OM, nameStatus = 'A\0_docs/agent-mailbox/new.md\0' } = {}) => (args) => {
  if (args[0] === 'merge-base' && args[1] === '--is-ancestor') return { status: (args[2] === H0 ? h0Ancestor : ancestor) ? 0 : 1, stdout: '' };
  if (args[0] === 'diff' && args.includes('--name-status')) return { status: 0, stdout: nameStatus };
  if (args[0] === 'rev-parse' && args[1] === 'origin/main') return { status: 0, stdout: `${originMain}\n` };
  return { status: 128, stdout: '' };
};
const chainOkStub = () => ({ ok: true });
const base = (over = {}) => ({ h0: H0, ref: T, source: 'origin/main', reviewsText: REVIEWS, headsText: HEADS, now: NOW, git: runner(), chainCheck: chainOkStub, ...over });

test('valid run records T, origin/main sha, both sha256 values and now', () => {
  const r = recordClosureRun(base());
  assert.equal(r.valid, true); assert.equal(r.version, RUN_VERSION);
  assert.deepEqual({ h0: r.h0, ref: r.ref, source: r.source, originMainSha: r.originMainSha, reviewsSha256: r.reviewsSha256, headsSha256: r.headsSha256, now: r.now },
    { h0: H0, ref: T, source: 'origin/main', originMainSha: OM, reviewsSha256: sha256(REVIEWS), headsSha256: sha256(HEADS), now: NOW });
});
test('ref not an ancestor of origin/main: INVALID with R1_REF_NOT_ANCESTOR', () => {
  const r = recordClosureRun(base({ git: runner({ ancestor: false }) }));
  assert.equal(r.valid, false); assert.equal(r.reasonCode, 'R1_REF_NOT_ANCESTOR');
});
test('the ancestor check is the exact git merge-base --is-ancestor <T> origin/main call', () => {
  const calls = []; const git = (a) => { calls.push(a); return runner()(a); };
  recordClosureRun(base({ git }));
  assert.ok(calls.some((a) => a.join(' ') === `merge-base --is-ancestor ${T} origin/main`));
});
test('a non-40-hex ref (branch name, origin/main) is INVALID (not pinned) and never reaches git', () => {
  let called = false;
  for (const ref of ['origin/main', 'main', 'HEAD', T.slice(0, 12), T.toUpperCase()]) {
    const r = recordClosureRun(base({ ref, git: () => { called = true; return { status: 0, stdout: '' }; } }));
    assert.equal(r.valid, false, ref); assert.equal(r.reasonCode, 'R1_REF_NOT_PINNED', ref);
  }
  assert.equal(called, false);
});
test('a missing --now is INVALID (counted runs need an explicit clock)', () => {
  for (const now of [undefined, '', 'yesterday', '2026-12-28']) {
    const r = recordClosureRun(base({ now })); assert.equal(r.valid, false, String(now)); assert.equal(r.reasonCode, 'R1_NOW_MISSING');
  }
});
test('a git failure on the ancestor check or on rev-parse fails closed', () => {
  assert.equal(recordClosureRun(base({ git: () => ({ status: 128, stdout: '' }) })).valid, false);
  const g = (a) => (a[0] === 'rev-parse' ? { status: 128, stdout: '' } : { status: 0, stdout: '' });
  const r = recordClosureRun(base({ git: g })); assert.equal(r.valid, false); assert.equal(r.reasonCode, 'R1_ORIGIN_MAIN_UNREADABLE');
});
test('a source label other than origin/main is recorded as NOT trusted: valid false, R1_SOURCE_UNTRUSTED', () => {
  for (const source of ['local-dir', 'origin/other', '', undefined]) {
    const r = recordClosureRun(base({ source }));
    assert.equal(r.valid, false, String(source)); assert.equal(r.reasonCode, 'R1_SOURCE_UNTRUSTED', String(source)); assert.equal(r.source, source);
  }
});
test('N4: T != H0 must pass the registration-chain check; its reason code is passed through; missing check fails closed', () => {
  const r = recordClosureRun(base({ chainCheck: () => ({ ok: false, reasonCode: 'R1_INPUT_PATH_CHANGED', message: 'x' }) }));
  assert.equal(r.valid, false); assert.equal(r.reasonCode, 'R1_INPUT_PATH_CHANGED');
  assert.equal(recordClosureRun(base({ chainCheck: () => ({ ok: false, message: 'm' }) })).reasonCode, 'R1_CHAIN_REFUSED');
  assert.equal(recordClosureRun(base({ chainCheck: undefined })).reasonCode, 'R1_CHAIN_CHECK_MISSING');
  const calls = []; recordClosureRun(base({ chainCheck: (a, b) => { calls.push([a, b]); return { ok: true }; } }));
  assert.deepEqual(calls, [[H0, T]]);
  assert.equal(recordClosureRun(base({ h0: T, chainCheck: undefined, git: runner() })).valid, true); // T == H0: nothing to check
});
test('different reviews or heads bytes give different hashes (no normalisation)', () => {
  assert.notEqual(recordClosureRun(base({ reviewsText: REVIEWS + ' ' })).reviewsSha256, recordClosureRun(base()).reviewsSha256);
  assert.notEqual(recordClosureRun(base({ headsText: HEADS + ' ' })).headsSha256, recordClosureRun(base()).headsSha256);
});
test('CLI exits non-zero on INVALID and prints the run object with the reason code', () => {
  const d = mkdtempSync(join(tmpdir(), 'q476-run-'));
  try {
    writeFileSync(join(d, 'r.json'), REVIEWS); writeFileSync(join(d, 'h.json'), HEADS);
    const script = join(dirname(fileURLToPath(import.meta.url)), 'ah-c2-closure-run.mjs');
    const o = spawnSync(process.execPath, [script, '--repo-dir', d, '--h0', H0, '--ref', T, '--source', 'origin/main', '--reviews', join(d, 'r.json'), '--heads', join(d, 'h.json'), '--now', NOW], { encoding: 'utf8' });
    assert.notEqual(o.status, 0);
    assert.equal(JSON.parse(o.stdout).valid, false);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('T must descend from H0, otherwise INVALID R1_REF_NOT_DESCENDANT_OF_H0; H0 is required', () => {
  const r = recordClosureRun(base({ git: runner({ h0Ancestor: false }) }));
  assert.equal(r.valid, false); assert.equal(r.reasonCode, 'R1_REF_NOT_DESCENDANT_OF_H0');
  for (const h0 of [undefined, 'main', 'c'.repeat(12)]) assert.equal(recordClosureRun(base({ h0 })).reasonCode, 'R1_H0_MISSING', String(h0));
});
test('N2: an M or D under _docs/agent-mailbox/ between H0 and T makes the run INVALID; A is allowed', () => {
  for (const st of ['M', 'D', 'T']) {
    const r = recordClosureRun(base({ git: runner({ nameStatus: `${st}\0_docs/agent-mailbox/old.md\0` }) }));
    assert.equal(r.valid, false, st); assert.equal(r.reasonCode, 'R1_MAILBOX_RECORD_MUTATED', st);
  }
  assert.equal(recordClosureRun(base({ git: runner({ nameStatus: 'A\0_docs/agent-mailbox/n.md\0A\0_docs/agent-mailbox/n2.md\0' }) })).valid, true);
});
test('the mailbox check is the exact git diff --name-status --no-renames -z H0..T -- _docs/agent-mailbox/ call', () => {
  const calls = []; recordClosureRun(base({ git: (a) => { calls.push(a.join(' ')); return runner()(a); } }));
  assert.ok(calls.includes(`diff --name-status --no-renames -z ${H0}..${T} -- _docs/agent-mailbox/`), calls.join(' | '));
});
