import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Queue } from '../lib/queue.mjs';
import { select } from '../lib/affected.mjs';
import { admit } from '../lib/budget.mjs';
import { buildStatus, postStatus } from '../lib/reporter.mjs';
import { enroll, revoke, signRecord, verifySignature, readRegistry, verifyChecksums } from '../lib/evidence.mjs';
import { decide } from '../lib/gate.mjs';
import { canonical } from '../lib/util.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kci-'));
const job = (o = {}) => ({ repo: 'o/r', kind: 'pr', pr: 1, head: 'a'.repeat(40), base: 'b'.repeat(40), ...o });

test('queue: idempotent enqueue, lease, owner-only finish', () => {
  const q = new Queue(); const a = q.enqueue(job()); const b = q.enqueue(job());
  assert.equal(a.created, true); assert.equal(b.created, false); assert.equal(a.id, b.id);
  const l = q.lease('w1', 1000, 0); assert.equal(l.state, 'LEASED');
  assert.equal(q.lease('w2', 1000, 1), null, 'a leased job is not handed out twice');
  assert.equal(q.finish(l.id, 'w2', 'PASSED'), false, 'only the lease holder finishes');
  assert.equal(q.finish(l.id, 'w1', 'PASSED'), true); assert.equal(q.get(l.id).state, 'PASSED');
});
test('queue: expired lease is recovered, then ERROR after 3 attempts', () => {
  const q = new Queue(); q.enqueue(job()); let t = 0;
  for (let i = 1; i <= 3; i++) { const l = q.lease('w', 10, t); assert.ok(l, `attempt ${i}`); assert.equal(l.attempts, i); t += 100; }
  assert.equal(q.lease('w', 10, t), null); assert.equal(q.list()[0].state, 'ERROR');
});
test('queue: heartbeat extends, lost lease reported, supersede cancels queued and running', () => {
  const q = new Queue(); q.enqueue(job()); const l = q.lease('w', 100, 0);
  assert.equal(q.heartbeat(l.id, 'w', 100, 50), true);
  assert.equal(q.cancelSuperseded('o/r', 1, 'c'.repeat(40)), 1);
  assert.equal(q.heartbeat(l.id, 'w', 100, 60), false, 'worker learns the lease is gone'); assert.equal(q.isCancelled(l.id), true);
});

const profile = { required: ['FAST_PR_VALIDATION', 'FULL_REGRESSION'], order: ['FAST_PR_VALIDATION', 'FULL_REGRESSION'], inertClasses: ['FAST_PR_VALIDATION'], fullTriggers: ['package-lock.json', '.github/**'],
  areas: [{ name: 'docs', paths: ['**/*.md', 'docs/**'], inert: true }, { name: 'lib', paths: ['src/lib/**'], classes: ['FAST_PR_VALIDATION'] }, { name: 'app', paths: ['src/app/**'], classes: ['FULL_REGRESSION'], dependsOn: ['lib'] }] };
test('affected: docs only is inert and still qualifies the cheapest class', () => { const s = select(['README.md', 'docs/a/b.txt'], profile); assert.equal(s.mode, 'inert'); assert.deepEqual(s.classes, ['FAST_PR_VALIDATION']); });
test('affected: reverse dependency closure and cheap-first order', () => { const s = select(['src/lib/x.ts'], profile); assert.equal(s.mode, 'affected'); assert.deepEqual(s.classes, ['FAST_PR_VALIDATION', 'FULL_REGRESSION']); });
test('affected: only the app area runs only its class', () => assert.deepEqual(select(['src/app/y.ts'], profile).classes, ['FULL_REGRESSION']));
test('affected: unknown path, empty list, lockfile and workflow trigger all fall back to FULL', () => {
  for (const c of [['weird/file.bin'], [], null, ['package-lock.json'], ['.github/workflows/x.yml']]) { const s = select(c, profile); assert.equal(s.mode, 'full', JSON.stringify(c)); assert.deepEqual(s.classes, profile.required); }
});
test('budget: concurrency, memory and optional load gate', () => {
  const ok = { running: 0, freeMemMiB: 8000, load1: 4, cpus: 18 };
  assert.equal(admit(ok).admit, true);
  assert.equal(admit({ ...ok, running: 1 }).admit, false);
  assert.equal(admit({ ...ok, freeMemMiB: 2000 }).admit, false);
  assert.equal(admit({ ...ok, load1: 100 }, { maxLoadPerCore: 3 }).admit, false);
  assert.equal(admit({ ...ok, load1: 100 }).admit, true, 'load gate is opt-in');
});
test('status payload is sanitized: fixed keys, fixed text, no token means BLOCKED, dry run by default', () => {
  const s = buildStatus({ state: 'success', cls: 'FAST_PR_VALIDATION' });
  assert.deepEqual(Object.keys(s).sort(), ['context', 'description', 'state']); assert.equal(s.context, 'kiorly-local-ci/fast_pr_validation');
  assert.throws(() => buildStatus({ state: 'success', cls: 'x; rm' })); assert.throws(() => buildStatus({ state: 'weird', cls: 'A' }));
  assert.equal(postStatus({ repo: 'o/r', sha: 'a'.repeat(40), state: 'success', cls: 'A' }).mode, 'DRY_RUN');
  const calls = []; const r = postStatus({ repo: 'o/r', sha: 'a'.repeat(40), state: 'success', cls: 'A', dryRun: false, env: {}, secRun: () => ({ status: 44, stdout: '' }), run: (a) => { calls.push(a); return { status: 0, stdout: '' }; } });
  assert.equal(r.mode, 'BLOCKED'); assert.equal(calls.length, 0, 'nothing is sent without a dedicated token');
  const r2 = postStatus({ repo: 'o/r', sha: 'a'.repeat(40), state: 'failure', cls: 'A', dryRun: false, env: { KCI_STATUS_TOKEN: 'x' }, run: (a, env) => { calls.push({ a, env }); return { status: 0, stdout: '' }; } });
  assert.equal(r2.mode, 'POSTED'); assert.equal(calls[0].env.GH_TOKEN, 'x'); assert.ok(calls[0].a.includes('state=failure'));
});

function fixture() {
  const h = tmp(); const { id } = enroll({ h, label: 't' });
  const base = { schema: 1, repo: 'o/r', class: 'FAST_PR_VALIDATION', head: 'a'.repeat(40), base: 'b'.repeat(40), mergeTree: 'c'.repeat(40), configVersion: 'cfg1', result: 'PASSED', treeClean: true,
    steps: [{ name: 's', status: 'PASS' }], finishedAt: new Date(1000).toISOString(), startedAt: new Date(0).toISOString(), worker: { deviceClass: 'DEVELOPMENT_WORKSTATION' }, checksums: {} };
  return { h, id, rec: signRecord(base, id, h), base };
}
const live = { state: 'open', head: 'a'.repeat(40), baseSha: 'b'.repeat(40), author: 'me', sameRepo: true };
const args = (f, o = {}) => ({ repo: 'o/r', live, required: ['FAST_PR_VALIDATION'], readEvidence: () => f.rec, registry: readRegistry(f.h), configVersion: 'cfg1', mergeTreeNow: 'c'.repeat(40), trustedAuthors: ['me'], now: 2000, ...o });
test('evidence: private key is mode 0600 and signature verifies; tampering is detected', () => {
  const f = fixture(); assert.equal(fs.statSync(path.join(f.h, 'keys', `${f.id}.key`)).mode & 0o777, 0o600);
  assert.deepEqual(verifySignature(f.rec, readRegistry(f.h)), []);
  assert.deepEqual(verifySignature({ ...f.rec, result: 'PASSED', head: 'd'.repeat(40) }, readRegistry(f.h)), ['EVIDENCE_SIGNATURE_INVALID']);
  assert.deepEqual(verifySignature({ ...f.rec, signature: undefined }, readRegistry(f.h)), ['EVIDENCE_UNSIGNED']);
  assert.equal(canonical({ b: 1, a: [2, { d: 1, c: 2 }] }), '{"a":[2,{"c":2,"d":1}],"b":1}');
});
test('evidence: forged by an unenrolled key and revoked device both fail', () => {
  const f = fixture(); const other = fixture();
  assert.deepEqual(verifySignature(other.rec, readRegistry(f.h)), ['EVIDENCE_UNKNOWN_DEVICE']);
  revoke(f.id, { h: f.h }); assert.deepEqual(verifySignature(f.rec, readRegistry(f.h)), ['EVIDENCE_DEVICE_REVOKED']);
});
test('evidence: checksum of a stored artifact is re-verified', () => {
  const d = tmp(); fs.mkdirSync(path.join(d, 'C')); fs.writeFileSync(path.join(d, 'C', 'a.log'), 'x');
  const rec = { checksums: { 'C/a.log': '2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881' } };
  assert.deepEqual(verifyChecksums(rec, d), []); fs.writeFileSync(path.join(d, 'C', 'a.log'), 'y'); assert.equal(verifyChecksums(rec, d).length, 1);
  fs.rmSync(path.join(d, 'C', 'a.log')); assert.equal(verifyChecksums(rec, d).length, 1);
});
test('gate: ALLOW only on exact, signed, fresh, passing evidence', () => { const f = fixture(); assert.deepEqual(decide(args(f)), { allow: true, problems: [] }); });
test('gate: every stale or bad condition DENIES', () => {
  const f = fixture(); const deny = (o, re) => { const r = decide(args(f, o)); assert.equal(r.allow, false); assert.match(r.problems.join('|'), re); };
  deny({ live: { ...live, head: 'e'.repeat(40) } }, /EVIDENCE_STALE_HEAD/);
  deny({ live: { ...live, baseSha: 'e'.repeat(40) } }, /EVIDENCE_STALE_BASE/);
  deny({ mergeTreeNow: 'e'.repeat(40) }, /EVIDENCE_STALE_MERGE_TREE/);
  deny({ mergeTreeNow: null }, /MERGE_TREE_UNAVAILABLE/);
  deny({ configVersion: 'cfg2' }, /EVIDENCE_CONFIG_CHANGED/);
  deny({ now: 1000 + 25 * 3600e3 }, /EXPIRED/);
  deny({ now: 500 }, /EXPIRED_OR_FROM_FUTURE/);
  deny({ readEvidence: () => null }, /NO_EVIDENCE/);
  deny({ live: null }, /LIVE_STATE_UNAVAILABLE/);
  deny({ live: { ...live, state: 'closed' } }, /PR_NOT_OPEN/);
  deny({ live: { ...live, sameRepo: false } }, /FORK_OR_FOREIGN_HEAD/);
  deny({ trustedAuthors: ['someone-else'] }, /AUTHOR_NOT_TRUSTED/);
  deny({ required: [] }, /NO_REQUIRED_CLASSES/);
  deny({ required: ['FAST_PR_VALIDATION', 'SECURITY_SCAN'], readEvidence: (c) => (c === 'SECURITY_SCAN' ? null : f.rec) }, /NO_EVIDENCE: SECURITY_SCAN/);
  deny({ readEvidence: () => ({ ...f.rec, result: 'FAILED' }) }, /EVIDENCE_SIGNATURE_INVALID/);
  deny({ checksumProblems: () => ['EVIDENCE_CHECKSUM_MISMATCH: x'] }, /CHECKSUM/);
  revoke(f.id, { h: f.h }); deny({ registry: readRegistry(f.h) }, /REVOKED/);
});
test('gate: a correctly signed FAILED or dirty-tree record still denies', () => {
  const f = fixture(); const bad = (o) => decide(args(f, { readEvidence: () => signRecord({ ...f.base, ...o }, f.id, f.h) }));
  assert.match(bad({ result: 'FAILED' }).problems.join(), /NOT_PASSED/); assert.match(bad({ treeClean: false }).problems.join(), /DIRTY_TREE/);
  assert.match(bad({ steps: [{ name: 's', status: 'NOT_RUN' }] }).problems.join(), /STEP_NOT_PASS/);
});
test('gate: a branch tip needs no PR, author or base, but every other check still applies', () => {
  const f = fixture(); const rec = signRecord({ ...f.base, base: '' }, f.id, f.h);
  const a = (o = {}) => ({ ...args(f), live: { kind: 'branch', state: 'open', head: 'a'.repeat(40), baseSha: '', author: null, sameRepo: true }, readEvidence: () => rec, trustedAuthors: [], ...o });
  assert.equal(decide(a()).allow, true);
  assert.equal(decide(a({ live: { kind: 'branch', head: 'e'.repeat(40), baseSha: '' } })).allow, false);
  assert.equal(decide(a({ mergeTreeNow: 'e'.repeat(40) })).allow, false);
});
import { discoverRepo } from '../lib/discover.mjs';
test('discover: only same-repo, trusted-author, non-draft PRs on the base branch are enqueued; a new head cancels the old job; branch tip is queued', () => {
  const q = new Queue(); const prof = { baseBranch: 'main', trustedAuthors: ['me'] }; const H = (c) => c.repeat(40);
  const pr = (o) => ({ number: 1, draft: false, author: 'me', head: H('a'), headRepo: 'o/r', baseRepo: 'o/r', baseRef: 'main', ...o });
  const gh = (prs) => ({ branchTip: () => H('b'), listOpenPrs: () => prs });
  const r1 = discoverRepo({ repo: 'o/r', prof, queue: q, gh: gh([pr(), pr({ number: 2, author: 'bot' }), pr({ number: 3, headRepo: 'x/r' }), pr({ number: 4, draft: true }), pr({ number: 5, baseRef: 'dev' })]) });
  assert.deepEqual(r1.map((x) => x.action), ['ENQUEUED', 'SKIP', 'SKIP', 'SKIP', 'SKIP', 'ENQUEUED']);
  assert.match(r1[1].why, /author not trusted/); assert.match(r1[2].why, /fork/);
  const again = discoverRepo({ repo: 'o/r', prof, queue: q, gh: gh([pr()]) }); assert.equal(again[0].action, 'KNOWN');
  const moved = discoverRepo({ repo: 'o/r', prof, queue: q, gh: gh([pr({ head: H('c') })]) }); assert.equal(moved[0].cancelledSuperseded, 1);
  assert.equal(q.list().filter((j) => j.pr === 1 && j.state === 'CANCELLED').length, 1);
});
