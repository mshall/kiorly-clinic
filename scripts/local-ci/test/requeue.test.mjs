// Q: kci requeue --repo R --sha S (ORDER 20261231T0409Z item 1).
// FAILED/ERROR jobs for one exact head go back to QUEUED; attempts are KEPT (never reset), a queued job runs again only
// through the normal lease (attempts+1); PASSED/QUEUED/LEASED/CANCELLED jobs and other heads/repos are untouched;
// evidence files and the gate are never read, written or invoked. Synthetic fixture jobs only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Queue } from '../lib/queue.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const KCI = path.join(ROOT, 'scripts/local-ci/kci.mjs');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kci-requeue-'));
const REPO = 'mshall/kiorly-migration-hub';
const OTHER_REPO = 'mshall/kiorly-clinic';
const SHA = '492c0f76540916ec5fc48c53faa215ce49b2bd76';
const OTHER = 'da1947a89871c3cfe160c09447031254a6666120';
const job = (o = {}) => ({ repo: REPO, kind: 'pr', pr: 1, head: SHA, base: 'b'.repeat(40), ...o });
const leaseFail = (q, w = 'w', o = {}) => { const l = q.lease(w, 1000, 0); assert.ok(l, 'lease'); assert.equal(q.finish(l.id, w, 'FAILED', o.result), true); return l; };
// Drive a job to ERROR at the 3-attempt lease limit by letting short leases expire (no finish).
const toError = (q, w = 'w') => { q.enqueue(job()); for (let i = 1; i <= 3; i++) { const l = q.lease(w, 10, 0); assert.ok(l); q.recover(10_000); } const row = q.list()[0]; assert.equal(row.state, 'ERROR'); return row; };
const cli = (args, kciHome) => spawnSync(process.execPath, [KCI, ...args], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, KCI_HOME: kciHome } });
const queueFile = (home) => path.join(home, 'queue.sqlite');
const readOut = (r) => JSON.parse(r.stdout);

test('queue: a FAILED job returns to QUEUED with attempts kept, lease/result cleared and updated set', () => {
  const q = new Queue();
  q.enqueue(job());
  leaseFail(q); // attempts 1, FAILED
  q.requeue(REPO, SHA, 100); // explicit requeue, attempts kept
  leaseFail(q); // attempts 2, FAILED (this is the state we requeue)
  const before = q.list()[0];
  const beforeRow = q.get(before.id);
  assert.equal(before.state, 'FAILED'); assert.equal(before.attempts, 2);
  const res = q.requeue(REPO, SHA, 12_345);
  assert.deepEqual(res, { requeued: 1, ids: [before.id] });
  const after = q.get(before.id);
  assert.equal(after.state, 'QUEUED');
  assert.equal(after.attempts, 2, 'attempts preserved, never reset');
  assert.equal(after.lease_owner, null);
  assert.equal(after.lease_expires, null);
  assert.equal(after.result, null);
  assert.equal(after.updated, 12_345);
  assert.equal(after.created, beforeRow.created);
  const l = q.lease('w2', 1000, 12_346);
  assert.equal(l.state, 'LEASED'); assert.equal(l.attempts, 3, 'next lease still increments the kept attempt count');
});

test('queue: an ERROR job at the 3-attempt limit is requeued with attempts kept at 3; the limit is still enforced', () => {
  const q = new Queue();
  const row = toError(q);
  assert.equal(row.attempts, 3);
  const res = q.requeue(REPO, SHA, 500);
  assert.equal(res.requeued, 1);
  const after = q.get(row.id);
  assert.equal(after.state, 'QUEUED'); assert.equal(after.attempts, 3, 'not reset to 0');
  const l = q.lease('w', 10, 0);
  assert.equal(l.attempts, 4);
  q.recover(10_000);
  assert.equal(q.get(row.id).state, 'ERROR', 'an expired lease after the kept limit goes back to ERROR, not QUEUED');
});

test('queue: requeue leaves PASSED, QUEUED, LEASED and CANCELLED jobs untouched', () => {
  const q = new Queue();
  // Fixed lease order: LEASED first, then PASSED, then FAILED; the plain QUEUED and CANCELLED jobs are enqueued last.
  const leased = q.enqueue(job({ base: '3'.repeat(40) })); { const l = q.lease('w', 1000, 0); assert.equal(l.id, leased.id); }
  const passed = q.enqueue(job({ base: '1'.repeat(40) })); { const l = q.lease('w', 1000, 0); assert.equal(l.id, passed.id); q.finish(l.id, 'w', 'PASSED'); }
  const failed = q.enqueue(job({ base: '5'.repeat(40) })); { const l = q.lease('w', 1000, 0); assert.equal(l.id, failed.id); q.finish(l.id, 'w', 'FAILED'); }
  const queued = q.enqueue(job({ base: '2'.repeat(40) }));
  const cancelled = q.enqueue(job({ base: '4'.repeat(40), pr: 9 })); q.cancelSuperseded(REPO, 9, OTHER, 0);
  const passedUpdated = q.get(passed.id).updated;
  const res = q.requeue(REPO, SHA, 999);
  assert.deepEqual(res, { requeued: 1, ids: [failed.id] });
  const state = Object.fromEntries(q.list().map((j) => [j.id, j.state]));
  assert.equal(state[passed.id], 'PASSED'); assert.equal(state[queued.id], 'QUEUED'); assert.equal(state[leased.id], 'LEASED'); assert.equal(state[cancelled.id], 'CANCELLED');
  assert.equal(q.get(passed.id).updated, passedUpdated, 'untouched rows keep their updated stamp');
});

test('queue: requeue matches only the exact repo and head (other repo, other head untouched)', () => {
  const q = new Queue();
  const mine = q.enqueue(job({ base: '1'.repeat(40) })); leaseFail(q);
  const otherRepo = q.enqueue(job({ repo: OTHER_REPO, base: '2'.repeat(40) })); leaseFail(q);
  const otherHead = q.enqueue(job({ base: '3'.repeat(40), head: OTHER })); leaseFail(q);
  assert.equal(q.get(mine.id).state, 'FAILED'); assert.equal(q.get(otherRepo.id).state, 'FAILED'); assert.equal(q.get(otherHead.id).state, 'FAILED');
  const res = q.requeue(REPO, SHA, 77);
  assert.deepEqual(res, { requeued: 1, ids: [mine.id] });
  assert.equal(q.get(mine.id).state, 'QUEUED'); assert.equal(q.get(otherRepo.id).state, 'FAILED'); assert.equal(q.get(otherHead.id).state, 'FAILED');
});

test('queue: every FAILED/ERROR job of the head (different bases) is requeued and ids are reported in order', () => {
  const q = new Queue();
  const a = q.enqueue(job({ base: 'a'.repeat(40), pr: 1 })); leaseFail(q);
  const b = q.enqueue(job({ base: 'b'.repeat(40), pr: 2 })); leaseFail(q);
  const c = q.enqueue(job({ base: 'c'.repeat(40), pr: 3 })); { const l = q.lease('w', 1000, 0); q.finish(l.id, 'w', 'ERROR'); }
  const res = q.requeue(REPO, SHA, 42);
  assert.equal(res.requeued, 3);
  assert.deepEqual(res.ids, [a.id, b.id, c.id].sort((x, y) => x - y));
  for (const id of res.ids) assert.equal(q.get(id).state, 'QUEUED');
});

test('queue: no match returns zero, changes nothing, and a second requeue is a no-op', () => {
  const q = new Queue();
  assert.deepEqual(q.requeue(REPO, SHA, 1), { requeued: 0, ids: [] });
  const failed = q.enqueue(job()); leaseFail(q);
  assert.deepEqual(q.requeue(REPO, OTHER, 1), { requeued: 0, ids: [] });
  assert.equal(q.get(failed.id).state, 'FAILED');
  assert.equal(q.requeue(REPO, SHA, 2).requeued, 1);
  const again = q.requeue(REPO, SHA, 3);
  assert.deepEqual(again, { requeued: 0, ids: [] }, 'QUEUED is not requeueable');
  assert.equal(q.get(failed.id).updated, 2, 'second no-op does not rewrite the row');
});

test('queue: requeue refuses a missing repo or head', () => {
  const q = new Queue();
  assert.throws(() => q.requeue('', SHA), /repo|head/i);
  assert.throws(() => q.requeue(REPO, ''), /repo|head/i);
  assert.throws(() => q.requeue(null, SHA), /repo|head/i);
});

test('queue: requeue works on a persisted database file, survives reopen, and adds no schema column', () => {
  const dir = tmp(); const file = path.join(dir, 'queue.sqlite');
  const q1 = new Queue(file); const enq = q1.enqueue(job()); leaseFail(q1); q1.close();
  const q2 = new Queue(file);
  const cols = q2.db.prepare('PRAGMA table_info(jobs)').all().map((c) => c.name);
  assert.deepEqual(cols, ['id', 'repo', 'kind', 'pr', 'head_sha', 'base_sha', 'author', 'state', 'attempts', 'lease_owner', 'lease_expires', 'result', 'created', 'updated']);
  assert.deepEqual(q2.requeue(REPO, SHA, 9), { requeued: 1, ids: [enq.id] });
  assert.equal(q2.get(enq.id).state, 'QUEUED'); assert.equal(q2.get(enq.id).attempts, 1);
  q2.close();
});

test('CLI: kci requeue --repo R --sha S requeues a FAILED job, prints JSON, exits 0, needs no config, leaves evidence untouched', () => {
  const home = tmp();
  fs.mkdirSync(path.join(home, 'evidence'), { recursive: true }); fs.mkdirSync(path.join(home, 'public-evidence'), { recursive: true });
  fs.writeFileSync(path.join(home, 'evidence', 'sentinel.json'), '{"sentinel":"evidence"}\n');
  fs.writeFileSync(path.join(home, 'public-evidence', 'sentinel.json'), '{"sentinel":"public"}\n');
  const snap = () => Object.fromEntries(['evidence', 'public-evidence'].flatMap((d) => fs.readdirSync(path.join(home, d)).sort().map((f) => [`${d}/${f}`, fs.readFileSync(path.join(home, d, f), 'utf8')])));
  const beforeFiles = snap();
  const q = new Queue(queueFile(home)); const job0 = q.enqueue(job()); leaseFail(q); q.close();
  assert.equal(fs.existsSync(path.join(home, 'config.json')), false, 'no device config is needed');
  const r = cli(['requeue', '--repo', REPO, '--sha', SHA], home);
  assert.equal(r.status, 0, r.stderr);
  const out = readOut(r);
  assert.equal(out.repo, REPO); assert.equal(out.sha, SHA); assert.equal(out.requeued, 1); assert.deepEqual(out.ids, [job0.id]);
  assert.deepEqual(out.jobs.map((j) => [j.id, j.state, j.attempts]), [[job0.id, 'QUEUED', 1]]);
  const q2 = new Queue(queueFile(home)); const row = q2.get(job0.id); q2.close();
  assert.equal(row.state, 'QUEUED'); assert.equal(row.attempts, 1); assert.equal(row.lease_owner, null);
  assert.deepEqual(snap(), beforeFiles, 'no evidence file was created, removed or modified');
  assert.equal(fs.existsSync(path.join(home, 'keys')), false, 'no signing key was created or read');
});

test('CLI: nothing requeueable exits 1 with requeued 0 and changes nothing; evidence stays byte-identical', () => {
  const home = tmp();
  fs.mkdirSync(path.join(home, 'evidence'), { recursive: true });
  fs.writeFileSync(path.join(home, 'evidence', 'doc.json'), '{"kept":true}\n');
  const q = new Queue(queueFile(home)); const j = q.enqueue(job()); { const l = q.lease('w', 1000, 0); q.finish(l.id, 'w', 'PASSED'); } q.close();
  const r = cli(['requeue', '--repo', REPO, '--sha', SHA], home);
  assert.equal(r.status, 1);
  const out = readOut(r);
  assert.equal(out.requeued, 0); assert.deepEqual(out.ids, []);
  assert.equal(out.reason, 'NO_REQUEUEABLE_JOB');
  assert.deepEqual(out.jobs.map((x) => [x.id, x.state, x.attempts]), [[j.id, 'PASSED', 1]]);
  assert.equal(fs.readFileSync(path.join(home, 'evidence', 'doc.json'), 'utf8'), '{"kept":true}\n');
  const q2 = new Queue(queueFile(home)); assert.equal(q2.get(j.id).state, 'PASSED'); q2.close();
});

test('CLI: missing --repo or --sha and a malformed sha exit 2 before opening the queue', () => {
  const home = tmp();
  for (const args of [['requeue'], ['requeue', '--repo', REPO], ['requeue', '--sha', SHA]]) {
    const r = cli(args, home);
    assert.equal(r.status, 2, `${args.join(' ')} -> ${r.status} ${r.stderr}`);
    assert.match(r.stderr, /--repo and --sha|--sha/i);
  }
  for (const bad of ['abc', 'z'.repeat(40), 'a'.repeat(39), 'a'.repeat(41)]) {
    const r = cli(['requeue', '--repo', REPO, '--sha', bad], home);
    assert.equal(r.status, 2, `${bad} -> ${r.status} ${r.stderr}`);
    assert.match(r.stderr, /sha/i);
  }
  assert.equal(fs.existsSync(queueFile(home)), false, 'the queue was not opened on usage errors');
});

test('CLI: an upper-case 40-hex sha is accepted and normalised to lower case; other heads are untouched', () => {
  const home = tmp();
  const q = new Queue(queueFile(home)); const a = q.enqueue(job()); leaseFail(q); const b = q.enqueue(job({ base: '2'.repeat(40), head: OTHER })); leaseFail(q); q.close();
  const r = cli(['requeue', '--repo', REPO, '--sha', SHA.toUpperCase()], home);
  assert.equal(r.status, 0, r.stderr);
  const out = readOut(r);
  assert.equal(out.sha, SHA); assert.deepEqual(out.ids, [a.id]);
  const q2 = new Queue(queueFile(home)); assert.equal(q2.get(a.id).state, 'QUEUED'); assert.equal(q2.get(b.id).state, 'FAILED'); q2.close();
});
