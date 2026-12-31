// Durable job queue on SQLite (node:sqlite, built in). Jobs are idempotent per (repo, head, base), leased with a TTL,
// recovered when a lease expires, and cancelled when a PR head moves. Only the worker that holds the lease may finish a job.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const STATES = ['QUEUED', 'LEASED', 'PASSED', 'FAILED', 'CANCELLED', 'ERROR'];
const MAX_ATTEMPTS = 3;

export class Queue {
  constructor(file = ':memory:') {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT, repo TEXT NOT NULL, kind TEXT NOT NULL, pr INTEGER, head_sha TEXT NOT NULL,
        base_sha TEXT NOT NULL DEFAULT '', author TEXT, state TEXT NOT NULL DEFAULT 'QUEUED', attempts INTEGER NOT NULL DEFAULT 0,
        lease_owner TEXT, lease_expires INTEGER, result TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL,
        UNIQUE (repo, head_sha, base_sha));`);
  }
  /** Idempotent: the same (repo, head, base) is queued once, whatever its state. Returns { id, created }. */
  enqueue({ repo, kind, pr = null, head, base = '', author = null }, now = Date.now()) {
    const hit = this.db.prepare('SELECT id FROM jobs WHERE repo=? AND head_sha=? AND base_sha=?').get(repo, head, base);
    if (hit) return { id: hit.id, created: false };
    const r = this.db.prepare('INSERT INTO jobs (repo,kind,pr,head_sha,base_sha,author,created,updated) VALUES (?,?,?,?,?,?,?,?)').run(repo, kind, pr, head, base, author, now, now);
    return { id: Number(r.lastInsertRowid), created: true };
  }
  /** Lease the oldest runnable job. An expired lease is recovered first (attempt counted; too many attempts => ERROR). */
  lease(owner, ttlMs, now = Date.now()) {
    this.recover(now);
    const j = this.db.prepare("SELECT * FROM jobs WHERE state='QUEUED' ORDER BY created, id LIMIT 1").get();
    if (!j) return null;
    this.db.prepare("UPDATE jobs SET state='LEASED', lease_owner=?, lease_expires=?, attempts=attempts+1, updated=? WHERE id=? AND state='QUEUED'").run(owner, now + ttlMs, now, j.id);
    return this.get(j.id);
  }
  recover(now = Date.now()) {
    const dead = this.db.prepare("SELECT id, attempts FROM jobs WHERE state='LEASED' AND lease_expires < ?").all(now);
    for (const d of dead) this.db.prepare('UPDATE jobs SET state=?, lease_owner=NULL, lease_expires=NULL, updated=? WHERE id=?').run(d.attempts >= MAX_ATTEMPTS ? 'ERROR' : 'QUEUED', now, d.id);
    return dead.length;
  }
  heartbeat(id, owner, ttlMs, now = Date.now()) {
    const r = this.db.prepare("UPDATE jobs SET lease_expires=?, updated=? WHERE id=? AND state='LEASED' AND lease_owner=?").run(now + ttlMs, now, id, owner);
    return r.changes === 1; // false => lease lost (cancelled, recovered by someone else): the worker must stop
  }
  finish(id, owner, state, result = null, now = Date.now()) {
    if (!['PASSED', 'FAILED', 'ERROR'].includes(state)) throw new Error(`bad final state ${state}`);
    const r = this.db.prepare("UPDATE jobs SET state=?, result=?, lease_owner=NULL, lease_expires=NULL, updated=? WHERE id=? AND state='LEASED' AND lease_owner=?").run(state, result && JSON.stringify(result), now, id, owner);
    return r.changes === 1;
  }
  /**
   * Operator requeue: FAILED/ERROR jobs for one exact repo + head return to QUEUED. `attempts` is KEPT (never reset to 0),
   * the lease fields and the previous result are cleared, and every other state (PASSED, QUEUED, LEASED, CANCELLED) and
   * every other repo/head is untouched. Queue-only: evidence files and the gate are not read, written or invoked.
   * Idempotent for a no-op: a second call for the same head requeues nothing and rewrites no row.
   */
  requeue(repo, head, now = Date.now()) {
    if (typeof repo !== 'string' || !repo.trim() || typeof head !== 'string' || !head.trim()) throw new Error('requeue needs a repo and a head sha');
    const rows = this.db.prepare("SELECT id FROM jobs WHERE repo=? AND head_sha=? AND state IN ('FAILED','ERROR') ORDER BY id").all(repo, head);
    if (rows.length === 0) return { requeued: 0, ids: [] };
    this.db.prepare("UPDATE jobs SET state='QUEUED', lease_owner=NULL, lease_expires=NULL, result=NULL, updated=? WHERE repo=? AND head_sha=? AND state IN ('FAILED','ERROR')").run(now, repo, head);
    return { requeued: rows.length, ids: rows.map((r) => r.id) };
  }
  /** A PR head moved: every job of that PR for another head is obsolete (queued or running). */
  cancelSuperseded(repo, pr, keepHead, now = Date.now()) {
    return Number(this.db.prepare("UPDATE jobs SET state='CANCELLED', lease_owner=NULL, lease_expires=NULL, updated=? WHERE repo=? AND pr=? AND head_sha<>? AND state IN ('QUEUED','LEASED')").run(now, repo, pr, keepHead).changes);
  }
  isCancelled(id) { return this.get(id)?.state === 'CANCELLED'; }
  get(id) { return this.db.prepare('SELECT * FROM jobs WHERE id=?').get(id) ?? null; }
  list() { return this.db.prepare('SELECT id,repo,kind,pr,head_sha,state,attempts,lease_owner FROM jobs ORDER BY id').all(); }
  counts() { return Object.fromEntries(this.db.prepare('SELECT state, COUNT(*) n FROM jobs GROUP BY state').all().map((r) => [r.state, r.n])); }
  close() { this.db.close(); }
}
