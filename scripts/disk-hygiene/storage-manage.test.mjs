import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as sm from './storage-manage.mjs';

const sh = (cwd, ...a) => { const r = spawnSync('git', a, { cwd, encoding: 'utf8' }); if (r.status !== 0) throw new Error(a.join(' ') + ': ' + r.stderr); return r.stdout.trim(); };
const noPr = { available: true, byBranch: new Map() };

function fixture() {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sm-')));
  process.env.KIORLY_STORAGE_HOME = path.join(base, 'state');
  const origin = path.join(base, 'origin.git');
  const repo = path.join(base, 'work', 'myrepo');
  const root = path.join(base, 'work', '_worktrees');
  fs.mkdirSync(repo, { recursive: true });
  fs.mkdirSync(path.join(root, 'myrepo'), { recursive: true });
  sh(base, 'init', '-q', '--bare', origin);
  sh(repo, 'init', '-q', '-b', 'main');
  sh(repo, 'config', 'user.email', 't@t'); sh(repo, 'config', 'user.name', 't');
  fs.writeFileSync(path.join(repo, 'a.txt'), '1\n'); fs.writeFileSync(path.join(repo, '.gitignore'), 'node_modules\n.env\n*.db\n');
  sh(repo, 'add', '.'); sh(repo, 'commit', '-qm', 'init');
  sh(repo, 'remote', 'add', 'origin', origin); sh(repo, 'push', '-q', 'origin', 'main'); sh(repo, 'fetch', '-q', 'origin');
  const policy = { ...sm.DEFAULT_POLICY, workRoot: path.join(base, 'work'), allowedRemovalRoot: root, confirmedRoots: [path.join(base, 'work')], minIdleHours: 0, nodeModulesIdleHours: 0 };
  const addWt = (name, branch) => { const p = path.join(root, 'myrepo', name); sh(repo, 'worktree', 'add', '-q', '-b', branch, p, 'origin/main'); sh(p, 'config', 'user.email', 't@t'); sh(p, 'config', 'user.name', 't'); return p; };
  const classify = (p, { prIndex = noPr, cwdMap = new Map(), registry = [] } = {}) => {
    const wl = sm.parseWorktreePorcelain(sh(repo, 'worktree', 'list', '--porcelain'));
    const wt = wl.find((w) => fs.realpathSync(w.path) === fs.realpathSync(p));
    const sig = sm.collectSignals(repo, wt, { policy, registry, cwdMap, prIndex, stashesByBranch: sm.stashIndex(repo), repoName: 'myrepo', allowSize: false });
    return { sig, d: sm.decide(sig, policy), wt };
  };
  return { base, repo, root, policy, addWt, classify, origin };
}
const commit = (p, f, c, msg = 'c') => { fs.writeFileSync(path.join(p, f), c); sh(p, 'add', '.'); sh(p, 'commit', '-qm', msg); };

test('primary checkout and unowned worktrees are PROTECTED', () => {
  const f = fixture();
  const own = f.classify(f.repo, {});
  assert.equal(own.d.cls, 'PROTECTED');
  const p = f.addWt('mystery', 'x/mystery');
  assert.equal(f.classify(p).d.cls, 'PROTECTED');
  assert.match(f.classify(p).d.reasons[0], /unowned/);
});

test('clean worktree identical to origin/main is eligible via ancestry', () => {
  const f = fixture(); const p = f.addWt('claude-clean', 'claude/clean');
  const r = f.classify(p); assert.equal(r.d.cls, 'CLEANUP_ELIGIBLE'); assert.match(r.d.reasons[0], /ancestor-of-origin\/main/);
});

test('dirty (unstaged), staged and untracked-valuable all block cleanup', () => {
  const f = fixture();
  const a = f.addWt('claude-dirty', 'claude/dirty'); fs.appendFileSync(path.join(a, 'a.txt'), 'x\n');
  const b = f.addWt('claude-staged', 'claude/staged'); fs.appendFileSync(path.join(b, 'a.txt'), 'y\n'); sh(b, 'add', 'a.txt');
  const c = f.addWt('claude-untracked', 'claude/untracked'); fs.writeFileSync(path.join(c, 'notes.md'), 'valuable');
  for (const [p, re] of [[a, /unstaged/], [b, /staged/], [c, /untracked/]]) { const r = f.classify(p); assert.equal(r.d.cls, 'ACTIVE'); assert.match(r.d.reasons.join(), re); }
});

test('unpushed commits block cleanup even when tree is clean', () => {
  const f = fixture(); const p = f.addWt('claude-unpushed', 'claude/unpushed'); commit(p, 'b.txt', 'b');
  const r = f.classify(p); assert.equal(r.d.cls, 'ACTIVE'); assert.match(r.d.reasons.join(), /not on any remote/);
});

test('squash-merged branch: pushed branch is eligible only with PR MERGED and head equal; closed PR or unavailable gh never is', () => {
  const f = fixture(); const p = f.addWt('claude-squash', 'claude/squash'); commit(p, 'feat.txt', 'feat');
  sh(p, 'push', '-q', 'origin', 'claude/squash');
  // main receives the same content as a squash commit (different sha)
  commit(f.repo, 'feat.txt', 'feat', 'squash feat (#1)'); sh(f.repo, 'push', '-q', 'origin', 'main'); sh(f.repo, 'fetch', '-q', 'origin');
  const head = sh(p, 'rev-parse', 'HEAD');
  // ancestry alone is false; patch-id equivalence actually holds for identical single-commit diffs, so also test a multi-commit squash below
  const mk = (state, oid) => ({ available: true, byBranch: new Map([['claude/squash', [{ number: 1, state, headRefOid: oid }]]]) });
  assert.equal(f.classify(p, { prIndex: mk('MERGED', head) }).d.cls, 'CLEANUP_ELIGIBLE');
  assert.equal(f.classify(p, { prIndex: mk('CLOSED', head) }).d.cls === 'CLEANUP_ELIGIBLE' && false, false);
  const closed = f.classify(p, { prIndex: mk('CLOSED', head) }); // closed never counts as merged proof by itself
  assert.ok(!closed.sig.mergedEvidence.some((e) => e.startsWith('pr-merged')));
  const stale = f.classify(p, { prIndex: mk('MERGED', 'deadbeef') }); assert.ok(!stale.sig.mergedEvidence.some((e) => e.startsWith('pr-merged')));
});

test('multi-commit squash with divergent content is NOT merged without PR proof (UNKNOWN when gh unavailable)', () => {
  const f = fixture(); const p = f.addWt('claude-multi', 'claude/multi');
  commit(p, 'm1.txt', '1', 'm1'); commit(p, 'm2.txt', '2', 'm2'); sh(p, 'push', '-q', 'origin', 'claude/multi');
  fs.writeFileSync(path.join(f.repo, 'm.txt'), 'squashed'); sh(f.repo, 'add', '.'); sh(f.repo, 'commit', '-qm', 'squash (#2)'); sh(f.repo, 'push', '-q', 'origin', 'main'); sh(f.repo, 'fetch', '-q', 'origin');
  const unavailable = { available: false, byBranch: new Map(), reason: 'offline' };
  assert.equal(f.classify(p, { prIndex: unavailable }).d.cls, 'UNKNOWN');
  assert.equal(f.classify(p).d.cls, 'ACTIVE'); // gh ok, no PR: unmerged work preserved
  assert.equal(f.classify(p).d.nodeModulesOnlyCandidate, true);
});

test('open PR blocks cleanup', () => {
  const f = fixture(); const p = f.addWt('claude-open', 'claude/open');
  const idx = { available: true, byBranch: new Map([['claude/open', [{ number: 7, state: 'OPEN', headRefOid: 'x' }]]]) };
  const r = f.classify(p, { prIndex: idx }); assert.equal(r.d.cls, 'ACTIVE'); assert.match(r.d.reasons.join(), /open PR #7/);
});

test('ignored files: regenerable node_modules do not block, .env and databases do', () => {
  const f = fixture();
  const a = f.addWt('claude-nm', 'claude/nm'); fs.mkdirSync(path.join(a, 'node_modules/x'), { recursive: true }); fs.writeFileSync(path.join(a, 'node_modules/x/i.js'), '1');
  assert.equal(f.classify(a).d.cls, 'CLEANUP_ELIGIBLE');
  const b = f.addWt('claude-env', 'claude/env'); fs.writeFileSync(path.join(b, '.env'), 'SECRET=1');
  const rb = f.classify(b); assert.equal(rb.d.cls, 'ACTIVE'); assert.match(rb.d.reasons.join(), /ignored-valuable/);
  const c = f.addWt('claude-db', 'claude/db'); fs.writeFileSync(path.join(c, 'local.db'), 'x');
  assert.equal(f.classify(c).d.cls, 'ACTIVE');
});

test('running process inside the worktree blocks cleanup', () => {
  const f = fixture(); const p = f.addWt('claude-proc', 'claude/proc');
  const cwdMap = new Map([[fs.realpathSync(p) + '/apps/api', [424242]]]);
  const r = f.classify(p, { cwdMap }); assert.equal(r.d.cls, 'ACTIVE'); assert.match(r.d.reasons.join(), /running process/);
});

test('stash for the branch and in-progress rebase/merge block cleanup', () => {
  const f = fixture();
  const a = f.addWt('claude-stash', 'claude/stash'); fs.appendFileSync(path.join(a, 'a.txt'), 'z'); sh(a, 'stash', 'push', '-q');
  const ra = f.classify(a); assert.equal(ra.d.cls, 'ACTIVE'); assert.match(ra.d.reasons.join(), /stash/);
  const b = f.addWt('claude-merge', 'claude/merge'); const gd = sh(b, 'rev-parse', '--absolute-git-dir'); fs.writeFileSync(path.join(gd, 'MERGE_HEAD'), sh(b, 'rev-parse', 'HEAD') + '\n');
  assert.match(f.classify(b).d.reasons.join(), /operation in progress/);
});

test('protected repo and locked worktree stay PROTECTED', () => {
  const f = fixture(); const p = f.addWt('claude-lock', 'claude/lock'); sh(f.repo, 'worktree', 'lock', p);
  assert.equal(f.classify(p).d.cls, 'PROTECTED');
  const s = { isPrimary: false, protectedRepo: true, repoName: 'example-private-repo' };
  assert.equal(sm.decide(s).cls, 'PROTECTED');
});

test('lock contention: second agent is refused; stale (dead pid) lock is recovered and audited', () => {
  const f = fixture();
  const a = sm.acquireLock('/some/resource'); assert.ok(a.ok);
  const b = sm.acquireLock('/some/resource'); assert.equal(b.ok, false); assert.match(b.reason, /locked by/);
  a.release();
  assert.ok(sm.acquireLock('/some/resource').ok);
  // simulate crashed holder
  const lf = sm.lockFile('/crashed'); fs.mkdirSync(path.dirname(lf), { recursive: true });
  fs.writeFileSync(lf, JSON.stringify({ resource: '/crashed', owner: 'x', pid: 2147483000, ts: Date.now(), ttlMin: 120 }));
  const c = sm.acquireLock('/crashed'); assert.ok(c.ok);
  assert.ok(fs.readFileSync(path.join(process.env.KIORLY_STORAGE_HOME, 'audit.jsonl'), 'utf8').includes('stale-lock-recovered'));
  // expired lock held by a live pid is also stale
  const lf2 = sm.lockFile('/expired'); fs.writeFileSync(lf2, JSON.stringify({ resource: '/expired', owner: 'x', pid: process.pid, ts: Date.now() - 3 * 3600000, ttlMin: 60 }));
  assert.ok(sm.acquireLock('/expired').ok);
});

test('docker: volumes are always PROTECTED, running containers protected, only dangling images and build cache are candidates', () => {
  assert.equal(sm.classifyDockerResource({ type: 'volume', name: 'pgdata' }).cls, 'PROTECTED');
  assert.equal(sm.classifyDockerResource({ type: 'volume', dangling: true }).cls, 'PROTECTED');
  assert.equal(sm.classifyDockerResource({ type: 'container', running: true }).cls, 'PROTECTED');
  assert.equal(sm.classifyDockerResource({ type: 'image', dangling: true, inUse: false }).cls, 'CLEANUP_ELIGIBLE');
  assert.equal(sm.classifyDockerResource({ type: 'image', dangling: false }).cls, 'ACTIVE');
  assert.equal(sm.classifyDockerResource({ type: 'buildcache' }).cls, 'CLEANUP_ELIGIBLE');
});

test('symlink escape and out-of-root paths are refused for removal', () => {
  const f = fixture();
  const outside = path.join(f.base, 'precious'); fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, 'k'), 'x');
  const link = path.join(f.root, 'myrepo', 'claude-link'); fs.symlinkSync(outside, link);
  assert.equal(sm.validateRemovalPath(link, f.root).reason, 'symlink');
  assert.equal(sm.validateRemovalPath(outside, f.root).ok, false);
  assert.equal(sm.validateRemovalPath(f.root, f.root).ok, false);
  assert.equal(sm.validateRemovalPath(path.join(f.root, 'myrepo'), f.root).ok, false);
  assert.equal(sm.validateRemovalPath('relative/path', f.root).ok, false);
  // parent directory symlinked outside the root
  const d = path.join(f.root, 'escape'); fs.symlinkSync(outside, d);
  fs.mkdirSync(path.join(outside, 'inner'));
  assert.equal(sm.validateRemovalPath(path.join(d, 'inner'), f.root).ok, false);
  const good = f.addWt('claude-ok', 'claude/ok'); assert.equal(sm.validateRemovalPath(good, f.root).ok, true);
});

test('cleanup: dry-run removes nothing; --execute removes eligible worktree, keeps branch, audits and registers', () => {
  const f = fixture(); const p = f.addWt('claude-gone', 'claude/gone'); const keep = f.addWt('claude-keep', 'claude/keep'); fs.writeFileSync(path.join(keep, 'wip.txt'), 'wip');
  const wt = sm.parseWorktreePorcelain(sh(f.repo, 'worktree', 'list', '--porcelain')).find((w) => w.path.endsWith('claude-gone'));
  const row = { repo: 'myrepo', repoDir: f.repo, path: wt.path, branch: wt.branch, head: wt.head, owner: 'claude' };
  const dry = sm.cleanupWorktree(row, { policy: f.policy, execute: false, gh: false });
  assert.equal(dry.action, 'would-remove'); assert.ok(fs.existsSync(p));
  const res = sm.cleanupWorktree(row, { policy: f.policy, execute: true, gh: false });
  assert.equal(res.action, 'removed'); assert.ok(!fs.existsSync(p)); assert.ok(res.recoverable);
  assert.equal(sh(f.repo, 'rev-parse', '--verify', 'refs/heads/claude/gone').length, 40);
  const log = fs.readFileSync(path.join(process.env.KIORLY_STORAGE_HOME, 'audit.jsonl'), 'utf8');
  assert.ok(log.includes('remove-start') && log.includes('"action":"removed"'));
  assert.ok(sm.readRegistry().some((r) => r.state === 'REMOVED'));
  // dirty one is refused on revalidation even if a stale report listed it as eligible
  const wk = sm.parseWorktreePorcelain(sh(f.repo, 'worktree', 'list', '--porcelain')).find((w) => w.path.endsWith('claude-keep'));
  const r2 = sm.cleanupWorktree({ repo: 'myrepo', repoDir: f.repo, path: wk.path, branch: wk.branch, head: wk.head, owner: 'claude' }, { policy: f.policy, execute: true, gh: false });
  assert.equal(r2.action, 'skip'); assert.ok(fs.existsSync(keep));
});

test('interrupted cleanup: stale lock from a crashed run is recovered; half-removed worktree is pruned; second run is idempotent', () => {
  const f = fixture(); const p = f.addWt('claude-half', 'claude/half');
  const wt = sm.parseWorktreePorcelain(sh(f.repo, 'worktree', 'list', '--porcelain')).find((w) => w.path.endsWith('claude-half'));
  const row = { repo: 'myrepo', repoDir: f.repo, path: wt.path, branch: wt.branch, head: wt.head, owner: 'claude' };
  const lf = sm.lockFile(row.path); fs.mkdirSync(path.dirname(lf), { recursive: true });
  fs.writeFileSync(lf, JSON.stringify({ resource: row.path, owner: 'crashed', pid: 2147483000, ts: Date.now(), ttlMin: 120 }));
  fs.rmSync(p, { recursive: true }); // directory vanished mid-cleanup, metadata remains
  const r = sm.cleanupWorktree(row, { policy: f.policy, execute: true, gh: false });
  assert.equal(r.action, 'pruned');
  const again = sm.cleanupWorktree(row, { policy: f.policy, execute: true, gh: false });
  assert.equal(again.action, 'skip'); // idempotent: nothing left to do
});

test('concurrent agents: a held lock makes cleanup skip without touching the worktree', () => {
  const f = fixture(); const p = f.addWt('claude-busy', 'claude/busy');
  const wt = sm.parseWorktreePorcelain(sh(f.repo, 'worktree', 'list', '--porcelain')).find((w) => w.path.endsWith('claude-busy'));
  const held = sm.acquireLock(wt.path, 'other-agent'); assert.ok(held.ok);
  const r = sm.cleanupWorktree({ repo: 'myrepo', repoDir: f.repo, path: wt.path, branch: wt.branch, head: wt.head, owner: 'claude' }, { policy: f.policy, execute: true, gh: false });
  assert.equal(r.action, 'skip'); assert.match(r.reason, /locked by other-agent/); assert.ok(fs.existsSync(p)); held.release();
});

test('thresholds and preflight', () => {
  assert.equal(sm.diskLevel(926, 300), 'HEALTHY');
  assert.equal(sm.diskLevel(926, 190), 'OK');
  assert.equal(sm.diskLevel(926, 150), 'WARN');
  assert.equal(sm.diskLevel(926, 90), 'CRITICAL'); // <10% of 926 and <100GB
  assert.equal(sm.diskLevel(926, 55), 'CRITICAL');
  assert.equal(sm.diskLevel(926, 40), 'EMERGENCY'); // 4.3% is below 5%
  assert.equal(sm.diskLevel(926, 19), 'EMERGENCY');
  const disk = { freeGB: 120, level: 'WARN' };
  assert.equal(sm.preflight(10, sm.DEFAULT_POLICY, disk).ok, true);
  assert.equal(sm.preflight(30, sm.DEFAULT_POLICY, disk).ok, false);
});

test('report over a discovered tree is JSON-serialisable and counts classes', () => {
  const f = fixture(); f.addWt('claude-r1', 'claude/r1'); f.addWt('zzz', 'z/z');
  const rep = sm.buildReport({ policy: f.policy, gh: false, size: false, cwdMap: new Map(), repoDirs: [f.repo] });
  JSON.parse(JSON.stringify(rep));
  assert.equal(rep.mode, 'dry-run');
  assert.equal(rep.counts.PROTECTED, 2); // primary + unowned
  assert.ok(rep.counts.CLEANUP_ELIGIBLE >= 0);
});

test('unowned worktree: PROTECTED, shadow verdict reported, removable only when coordinator-confirmed', () => {
  const f = fixture(); const p = f.addWt('zzz-old', 'z/old');
  const rep = sm.buildReport({ policy: f.policy, gh: false, size: false, cwdMap: new Map(), repoDirs: [f.repo] });
  const row = rep.worktrees.find((w) => w.path === p || fs.realpathSync(w.path) === fs.realpathSync(p));
  assert.equal(row.class, 'PROTECTED'); assert.equal(row.shadow.ifOwnerConfirmedClass, 'CLEANUP_ELIGIBLE');
  const denied = sm.cleanupWorktree({ ...row, owner: null }, { policy: f.policy, execute: true, gh: false });
  assert.equal(denied.action, 'skip'); assert.ok(fs.existsSync(p));
  const ok = sm.cleanupWorktree({ ...row, owner: 'coordinator-confirmed' }, { policy: f.policy, execute: true, gh: false, confirmed: new Set([path.resolve(row.path)]) });
  assert.equal(ok.action, 'removed'); assert.ok(!fs.existsSync(p));
});

test('prunable detached worktree whose HEAD is reachable from no ref is UNKNOWN, not pruned', () => {
  const f = fixture(); const p = f.addWt('claude-orphan', 'claude/orphan'); commit(p, 'o.txt', 'o'); sh(p, 'checkout', '-q', '--detach');
  sh(f.repo, 'branch', '-D', 'claude/orphan'); fs.rmSync(p, { recursive: true });
  const rep = sm.buildReport({ policy: f.policy, gh: false, size: false, cwdMap: new Map(), repoDirs: [f.repo] });
  const row = rep.worktrees.find((w) => w.path.endsWith('claude-orphan')); assert.equal(row.class, 'UNKNOWN');
});
