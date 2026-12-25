#!/usr/bin/env node
// Kiorly storage manager (founder P0, 26 Dec 2026). Dry-run by default; `--execute` is explicit.
// Safe-by-default: uncertain = preserve. Never force-removes, never deletes branches, never touches volumes.
//
// Usage:
//   node scripts/disk-hygiene/storage-manage.mjs report   [--root DIR] [--json FILE] [--policy FILE] [--no-gh] [--no-size]
//   node scripts/disk-hygiene/storage-manage.mjs cleanup  [--execute] [--owner NAME] [--max N] (worktrees only)
//   node scripts/disk-hygiene/storage-manage.mjs preflight --estimate-gb N      (exit 3 = defer)
//   node scripts/disk-hygiene/storage-manage.mjs thresholds
//   node scripts/disk-hygiene/storage-manage.mjs monitor        (exit 0 ok, 3 WARN, 4 CRITICAL, 5 EMERGENCY)
//   node scripts/disk-hygiene/storage-manage.mjs tmpclean [--execute] [--min-age-hours 24]  (policy.tempPatterns with owner ACK only)
//   node scripts/disk-hygiene/storage-manage.mjs register --repo R --path P --branch B --owner O --task T
//
// State dir: ~/.kiorly-storage (override with KIORLY_STORAGE_HOME): locks/, worktrees.jsonl, audit.jsonl, policy.json
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_POLICY = {
  workRoot: path.join(os.homedir(), 'Documents/Peraonal/Work'),
  allowedRemovalRoot: path.join(os.homedir(), 'Documents/Peraonal/Work/_worktrees'),
  minIdleHours: 6, // a worktree touched more recently than this is ACTIVE
  nodeModulesIdleHours: 3,
  ignoredValuableMinMB: 50,
  confirmedRoots: [path.join(os.homedir(), 'Documents/Peraonal/Work'), '/private/tmp'], // only used for coordinator-confirmed unowned worktrees
  loadGate: 40, // skip expensive sizing when 1-min load is above this
  lockTtlMinutes: 120,
  reserveMinGB: 150,
  reserveTargetGB: 250,
  preflightDeferBelowGB: 100,
  // repos that are never cleaned. Private product names are NOT listed here (this file is in a public repo):
  // put them in the local policy.json under ~/.kiorly-storage (protectedRepoNames); the lists are merged (union).
  protectedRepoNames: ['shall-control-center', 'ShallControlCenter'],
  // agent name prefixes recognised as owners when parsing `<owner>-<task>` worktree dir names
  knownOwners: ['claude', 'deepseek', 'kimi', 'cursor', 'codex', 'agent', 'w'],
  regenerableDirs: ['node_modules', 'dist', 'build', '.next', 'coverage', '.turbo', '.cache', '.nx', '.parcel-cache', '.vite', 'out', 'target', '.gradle', 'DerivedData', 'Pods', '.dart_tool', '.expo', '.terraform'],
  valuableNameRegex: '(^|/)(\\.env(\\..*)?|.*\\.(key|pem|p12|pfx|jks|keystore|db|sqlite|sqlite3|mobileprovision))$',
  // caches: DISPOSABLE are re-downloadable at no engineering cost; EXPENSIVE_REPRODUCIBLE need a long rebuild; PROTECTED never touched
  caches: [
    { id: 'npm-cacache', path: '~/.npm/_cacache', class: 'DISPOSABLE', action: ['npm', 'cache', 'clean', '--force'] },
    { id: 'yarn-cache', path: '~/Library/Caches/Yarn', class: 'DISPOSABLE' },
    { id: 'pnpm-store', path: '~/Library/pnpm/store', class: 'DISPOSABLE' },
    { id: 'pip-cache', path: '~/Library/Caches/pip', class: 'DISPOSABLE', action: ['pip3', 'cache', 'purge'] },
    { id: 'go-build', path: '~/Library/Caches/go-build', class: 'DISPOSABLE' },
    { id: 'cocoapods', path: '~/Library/Caches/CocoaPods', class: 'DISPOSABLE' },
    { id: 'homebrew', path: '~/Library/Caches/Homebrew', class: 'DISPOSABLE' },
    { id: 'trivy', path: '~/Library/Caches/trivy', class: 'DISPOSABLE' },
    { id: 'playwright', path: '~/Library/Caches/ms-playwright', class: 'EXPENSIVE_REPRODUCIBLE' },
    { id: 'gradle', path: '~/.gradle/caches', class: 'EXPENSIVE_REPRODUCIBLE' },
    { id: 'maven', path: '~/.m2/repository', class: 'EXPENSIVE_REPRODUCIBLE' },
    { id: 'cargo', path: '~/.cargo/registry', class: 'EXPENSIVE_REPRODUCIBLE' },
    { id: 'xcode-derived', path: '~/Library/Developer/Xcode/DerivedData', class: 'EXPENSIVE_REPRODUCIBLE' },
    { id: 'xcode-archives', path: '~/Library/Developer/Xcode/Archives', class: 'PROTECTED' },
    { id: 'coresimulator', path: '~/Library/Developer/CoreSimulator', class: 'EXPENSIVE_REPRODUCIBLE' },
    { id: 'devicefs', path: '~/Library/Developer/CoreDevice/DeviceFS', class: 'PROTECTED' }, // mounted phone view, not local disk
  ],
};

export const BANDS = { emergency: 50, critical: 100, warn: 150, optimal: 250 };
export const THRESHOLDS = { healthyPct: 25, warnPct: 20, warnGB: 100, criticalPct: 10, criticalGB: 50, emergencyPct: 5, emergencyGB: 20 };

export function stateHome() { return process.env.KIORLY_STORAGE_HOME || path.join(os.homedir(), '.kiorly-storage'); }
const expand = (p) => (p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p);

export function loadPolicy(file) {
  const f = file || path.join(stateHome(), 'policy.json');
  let user = {};
  try { user = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* defaults */ }
  const protectedRepoNames = [...new Set([...DEFAULT_POLICY.protectedRepoNames, ...(Array.isArray(user.protectedRepoNames) ? user.protectedRepoNames : [])])];
  return { ...DEFAULT_POLICY, ...user, protectedRepoNames };
}

// ---------- disk state ----------
export function diskLevel(totalGB, freeGB) {
  // Founder bands (26 Dec 2026), absolute GB: Optimal >=250, Healthy 200-249 (above target band start), 150-199 Healthy-low,
  // Warning 100-150, Critical <100, Emergency <50. Returned names: OPTIMAL, HEALTHY, WARN, CRITICAL, EMERGENCY.
  void totalGB;
  if (freeGB < BANDS.emergency) return 'EMERGENCY';
  if (freeGB < BANDS.critical) return 'CRITICAL';
  if (freeGB < BANDS.warn) return 'WARN';
  if (freeGB < BANDS.optimal) return 'HEALTHY';
  return 'OPTIMAL';
}
export function diskState(p = '/System/Volumes/Data') {
  const target = fs.existsSync(p) ? p : '/';
  const s = fs.statfsSync(target);
  const GB = 1024 ** 3;
  const totalGB = (s.blocks * s.bsize) / GB;
  const freeGB = (s.bavail * s.bsize) / GB; // measured free space, never summed from du
  return { path: target, totalGB: +totalGB.toFixed(1), freeGB: +freeGB.toFixed(1), freePct: +((freeGB / totalGB) * 100).toFixed(1), level: diskLevel(totalGB, freeGB) };
}
export function preflight(estimateGB, policy = DEFAULT_POLICY, disk = diskState()) {
  const after = disk.freeGB - estimateGB;
  return { ok: after >= policy.preflightDeferBelowGB, freeGB: disk.freeGB, estimateGB, freeAfterGB: +after.toFixed(1), deferBelowGB: policy.preflightDeferBelowGB, level: disk.level };
}

// ---------- audit, registry, locks ----------
export function appendJsonl(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(obj) + '\n');
}
export function audit(event) { appendJsonl(path.join(stateHome(), 'audit.jsonl'), { ts: new Date().toISOString(), pid: process.pid, ...event }); }
export function readRegistry() {
  try { return fs.readFileSync(path.join(stateHome(), 'worktrees.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; }
}
export function register(entry) { appendJsonl(path.join(stateHome(), 'worktrees.jsonl'), { created: new Date().toISOString(), ...entry }); }

const pidAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
export function lockFile(resource) { return path.join(stateHome(), 'locks', createHash('sha1').update(resource).digest('hex').slice(0, 16) + '.lock'); }
/** Acquire a per-resource lease. Returns {ok, release, reason}. Stale (dead pid or expired ttl) locks are recovered. */
export function acquireLock(resource, owner = 'storage-manage', ttlMin = 120) {
  const f = lockFile(resource);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const body = JSON.stringify({ resource, owner, pid: process.pid, host: os.hostname(), ts: Date.now(), ttlMin });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(f, body, { flag: 'wx' });
      return { ok: true, file: f, release: () => { try { const cur = JSON.parse(fs.readFileSync(f, 'utf8')); if (cur.pid === process.pid) fs.unlinkSync(f); } catch { /* gone */ } } };
    } catch (e) {
      if (e.code !== 'EEXIST') return { ok: false, reason: `lock error ${e.code}` };
      let cur = null;
      try { cur = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* corrupt = stale */ }
      const stale = !cur || !pidAlive(cur.pid) || Date.now() - cur.ts > (cur.ttlMin || ttlMin) * 60000;
      if (!stale) return { ok: false, reason: `locked by ${cur.owner} pid ${cur.pid}` };
      try { fs.unlinkSync(f); audit({ event: 'stale-lock-recovered', resource, previous: cur }); } catch { /* raced */ }
    }
  }
  return { ok: false, reason: 'lock contention' };
}

// ---------- path safety ----------
export function realIfExists(p) { try { return fs.realpathSync(p); } catch { return null; } }
/** A path is removable only if: absolute, itself not a symlink, realpath inside allowedRoot (and not the root), no symlink component escapes. */
export function validateRemovalPath(p, allowedRoot, opts = {}) {
  if (opts.confirmedRoots) return validateConfirmedPath(p, opts.confirmedRoots);
  if (!path.isAbsolute(p)) return { ok: false, reason: 'not absolute' };
  const rootReal = realIfExists(allowedRoot);
  if (!rootReal) return { ok: false, reason: 'allowed root missing' };
  let st;
  try { st = fs.lstatSync(p); } catch { return { ok: false, reason: 'missing' }; }
  if (st.isSymbolicLink()) return { ok: false, reason: 'symlink' };
  const real = realIfExists(p);
  if (!real) return { ok: false, reason: 'unresolvable' };
  if (real !== path.resolve(p) && real !== p) {
    // allow macOS /tmp -> /private/tmp style differences only if the resolved path is still inside the root
    if (!real.startsWith(rootReal + path.sep)) return { ok: false, reason: 'symlink escape' };
  }
  if (real === rootReal || !real.startsWith(rootReal + path.sep)) return { ok: false, reason: 'outside allowed root' };
  // exactly <root>/<repo>/<worktree> depth, never a repo directory or deeper
  const rel = path.relative(rootReal, real).split(path.sep);
  if (rel.length !== 2) return { ok: false, reason: 'not a <repo>/<worktree> path' };
  return { ok: true, real };
}

/** Coordinator-confirmed unowned worktrees: any linked worktree (.git is a FILE) strictly inside a confirmed root; never a symlink, never a root itself. */
export function validateConfirmedPath(p, roots) {
  if (!path.isAbsolute(p)) return { ok: false, reason: 'not absolute' };
  let st; try { st = fs.lstatSync(p); } catch { return { ok: false, reason: 'missing' }; }
  if (st.isSymbolicLink()) return { ok: false, reason: 'symlink' };
  const real = realIfExists(p); if (!real) return { ok: false, reason: 'unresolvable' };
  const inside = roots.map(realIfExists).filter(Boolean).some((r) => real.startsWith(r + path.sep));
  if (!inside) return { ok: false, reason: 'outside confirmed roots' };
  try { if (!fs.lstatSync(path.join(real, '.git')).isFile()) return { ok: false, reason: 'not a linked worktree (.git is not a file)' }; } catch { return { ok: false, reason: 'no .git' }; }
  return { ok: true, real };
}

// ---------- git helpers ----------
export function git(args, cwd, opts = {}) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: opts.timeout || 60000 });
  return { code: r.status, out: (r.stdout || '').trimEnd(), err: (r.stderr || '').trim() };
}
export function parseWorktreePorcelain(text) {
  const items = [];
  let cur = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('worktree ')) { cur = { path: line.slice(9), branch: null, head: null, detached: false, locked: false, prunable: false, bare: false }; items.push(cur); } else if (!cur) continue;
    else if (line.startsWith('HEAD ')) cur.head = line.slice(5);
    else if (line.startsWith('branch ')) cur.branch = line.slice(7).replace(/^refs\/heads\//, '');
    else if (line === 'detached') cur.detached = true;
    else if (line === 'bare') cur.bare = true;
    else if (line.startsWith('locked')) { cur.locked = true; cur.lockReason = line.slice(7); } else if (line.startsWith('prunable')) { cur.prunable = true; cur.prunableReason = line.slice(9); }
  }
  return items;
}
export function parseOwner(worktreePath, policy = DEFAULT_POLICY, registry = []) {
  const reg = registry.find((r) => r.path && path.resolve(r.path) === path.resolve(worktreePath));
  if (reg && reg.owner) return { owner: reg.owner, source: 'registry' };
  const base = path.basename(worktreePath);
  const m = base.match(/^([a-z]+)-/i);
  if (m && policy.knownOwners.includes(m[1].toLowerCase())) return { owner: m[1].toLowerCase(), source: 'path-prefix' };
  const m2 = base.match(/^(w\d+)/i);
  if (m2) return { owner: m2[1].toLowerCase(), source: 'path-prefix' };
  return { owner: null, source: 'none' };
}
export function parsePorcelainStatus(text) {
  let staged = 0, unstaged = 0, untracked = 0, conflicts = 0;
  for (const l of text.split('\n').filter(Boolean)) {
    if (l.startsWith('??')) { untracked++; continue; }
    if (l.startsWith('!!')) continue;
    const x = l[0], y = l[1];
    if ('UAD'.includes(x) && 'UAD'.includes(y) && (x === 'U' || y === 'U' || (x === 'A' && y === 'A') || (x === 'D' && y === 'D'))) conflicts++;
    if (x !== ' ') staged++;
    if (y !== ' ') unstaged++;
  }
  return { staged, unstaged, untracked, conflicts };
}
export function inProgressOps(gitDir) {
  const names = ['MERGE_HEAD', 'rebase-merge', 'rebase-apply', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'BISECT_LOG', 'sequencer'];
  return names.filter((n) => fs.existsSync(path.join(gitDir, n)));
}
const dirMtime = (p) => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };

/** Ignored files that cannot be trivially regenerated: env/keys/dbs by name, or any non-regenerable ignored entry > threshold. */
export function ignoredValuables(wt, policy, sizer = duKB) {
  const r = git(['ls-files', '-o', '-i', '--exclude-standard', '--directory', '--no-empty-directory'], wt, { timeout: 120000 });
  if (r.code !== 0) return { error: r.err || 'ls-files failed', items: [] };
  const re = new RegExp(policy.valuableNameRegex, 'i');
  const regen = new Set(policy.regenerableDirs);
  const items = [];
  for (const entry of r.out.split('\n').filter(Boolean)) {
    const clean = entry.replace(/\/$/, '');
    const top = clean.split('/').filter((s) => regen.has(s)).length > 0;
    const named = re.test(clean);
    if (named) { items.push({ path: clean, why: 'valuable-name' }); continue; }
    if (top) continue;
    const abs = path.join(wt, clean);
    const kb = sizer(abs);
    if (kb != null && kb >= policy.ignoredValuableMinMB * 1024) items.push({ path: clean, why: 'large-ignored', mb: Math.round(kb / 1024) });
    else if (kb == null) items.push({ path: clean, why: 'unsized-ignored' });
  }
  return { items };
}
export function duKB(p) {
  const r = spawnSync('du', ['-sk', p], { encoding: 'utf8', timeout: 180000 });
  if (r.status !== 0 && !r.stdout) return null;
  const n = parseInt((r.stdout || '').split(/\s+/)[0], 10);
  return Number.isFinite(n) ? n : null;
}

/** Map of absolute cwd -> [pid] for all processes (one lsof call). */
export function processCwds() {
  const r = spawnSync('lsof', ['-nP', '-d', 'cwd', '-Fpn'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
  const map = new Map();
  let pid = null;
  for (const l of (r.stdout || '').split('\n')) {
    if (l.startsWith('p')) pid = +l.slice(1);
    else if (l.startsWith('n') && pid) { const c = l.slice(1); if (!map.has(c)) map.set(c, []); map.get(c).push(pid); }
  }
  return map;
}
export function processesInside(wt, cwdMap, selfPids = [process.pid, process.ppid]) {
  const out = [];
  const base = fs.realpathSync.native ? (realIfExists(wt) || wt) : wt;
  for (const [cwd, pids] of cwdMap) if (cwd === base || cwd.startsWith(base + path.sep)) for (const p of pids) if (!selfPids.includes(p)) out.push(p);
  return out;
}

/** gh PR index for a repo: branch -> [{number,state,headRefOid,mergedAt}] */
export function ghPrIndex(repoDir, enabled = true) {
  if (!enabled) return { available: false, byBranch: new Map(), reason: 'disabled' };
  const remote = git(['config', '--get', 'remote.origin.url'], repoDir).out;
  const m = remote.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/);
  if (!m) return { available: false, byBranch: new Map(), reason: 'no github remote' };
  const r = spawnSync('gh', ['pr', 'list', '-R', m[1], '--state', 'all', '--limit', '1000', '--json', 'number,state,headRefName,headRefOid,mergedAt,baseRefName'], { encoding: 'utf8', timeout: 90000, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) return { available: false, byBranch: new Map(), reason: (r.stderr || 'gh failed').slice(0, 200), slug: m[1] };
  const byBranch = new Map();
  for (const p of JSON.parse(r.stdout || '[]')) { if (!byBranch.has(p.headRefName)) byBranch.set(p.headRefName, []); byBranch.get(p.headRefName).push(p); }
  return { available: true, byBranch, slug: m[1] };
}

/** Squash-aware merged evidence. Ancestry alone is only one of three accepted proofs; closed PRs never count. */
export function mergedEvidence(wt, info, prIndex) {
  const ev = [];
  const head = info.head;
  if (!head) return { merged: false, evidence: [], openPr: false };
  const baseRef = git(['rev-parse', '--verify', '-q', 'origin/main'], wt).code === 0 ? 'origin/main' : null;
  if (baseRef) {
    if (git(['merge-base', '--is-ancestor', head, baseRef], wt).code === 0) ev.push('ancestor-of-origin/main');
    const ch = git(['cherry', baseRef, head], wt);
    if (ch.code === 0 && ch.out !== '' && ch.out.split('\n').every((l) => l.startsWith('-'))) ev.push('patch-id-equivalent-in-origin/main');
  }
  const prs = (info.branch && prIndex.byBranch.get(info.branch)) || [];
  const openPr = prs.some((p) => p.state === 'OPEN');
  const mergedSame = prs.find((p) => p.state === 'MERGED' && p.headRefOid === head);
  if (mergedSame) ev.push(`pr-merged-#${mergedSame.number}-head-equals-branch-head`);
  const mergedDifferent = prs.find((p) => p.state === 'MERGED' && p.headRefOid !== head);
  return { merged: ev.length > 0, evidence: ev, openPr, openPrNumbers: prs.filter((p) => p.state === 'OPEN').map((p) => p.number), mergedPrHeadDiffers: mergedDifferent ? mergedDifferent.number : null, prLookup: prIndex.available ? 'ok' : `unavailable:${prIndex.reason}` };
}

// ---------- classification ----------
/**
 * Pure decision function over collected signals so it is fully unit-testable.
 * Order matters: anything protective wins over anything permissive; unknown signals => UNKNOWN (preserve).
 */
export function decide(s, policy = DEFAULT_POLICY) {
  const reasons = [];
  const protect = (r) => reasons.push(r);
  if (s.isPrimary) return { cls: 'PROTECTED', reasons: ['primary checkout'] };
  if (s.protectedRepo) return { cls: 'PROTECTED', reasons: [`protected repo ${s.repoName}`] };
  if (s.locked) return { cls: 'PROTECTED', reasons: ['worktree locked'] };
  if (s.prunable) return s.detached && s.headReachable === false ? { cls: 'UNKNOWN', reasons: ['prunable detached worktree whose HEAD is reachable from no ref (pruning could orphan commits)'] } : { cls: 'CLEANUP_ELIGIBLE', reasons: ['prunable: working directory missing (metadata only)' + (s.detached ? '; detached HEAD reachable from a ref' : '')], prunableOnly: true };
  if (!s.owner) return { cls: 'PROTECTED', reasons: ['unowned: no registry entry or recognised owner prefix'] };
  if (s.outsideAllowedRoot) return { cls: 'PROTECTED', reasons: ['outside allowed removal root'] };
  if (s.error) return { cls: 'UNKNOWN', reasons: [`signal error: ${s.error}`] };
  if (s.ignoredError) return { cls: 'UNKNOWN', reasons: [`ignored-files scan failed: ${s.ignoredError}`] };
  // ACTIVE-class signals
  if (s.opsInProgress && s.opsInProgress.length) protect(`operation in progress: ${s.opsInProgress.join(',')}`);
  if (s.staged > 0) protect(`${s.staged} staged change(s)`);
  if (s.unstaged > 0) protect(`${s.unstaged} unstaged change(s)`);
  if (s.untracked > 0) protect(`${s.untracked} untracked file(s)`);
  if (s.conflicts > 0) protect('merge conflicts present');
  if (s.ignoredValuable && s.ignoredValuable.length) protect(`ignored-valuable: ${s.ignoredValuable.slice(0, 3).map((i) => i.path).join(', ')}${s.ignoredValuable.length > 3 ? '…' : ''}`);
  if (s.unpushedCommits > 0) protect(`${s.unpushedCommits} commit(s) not on any remote`);
  if (s.stashes > 0) protect(`${s.stashes} stash(es) reference this branch`);
  if (s.processes && s.processes.length) protect(`running process(es) with cwd inside: ${s.processes.slice(0, 5).join(',')}`);
  if (s.openPr) protect(`open PR #${(s.openPrNumbers || []).join(',#')}`);
  if (s.idleHours != null && s.idleHours < policy.minIdleHours) protect(`active recently (${s.idleHours.toFixed(1)}h < ${policy.minIdleHours}h)`);
  if (reasons.length) return { cls: 'ACTIVE', reasons };
  // no protective signal: need positive proof of integration
  if (s.unpushedCommits == null || s.idleHours == null || s.stashes == null) return { cls: 'UNKNOWN', reasons: ['missing safety signal'] };
  if (s.detached && !s.merged) return { cls: 'UNKNOWN', reasons: ['detached HEAD without merged proof'] };
  if (s.merged) return { cls: 'CLEANUP_ELIGIBLE', reasons: [`clean, idle ${s.idleHours.toFixed(1)}h, no unpushed/stash/process/open PR; merged proof: ${s.mergedEvidence.join(' + ')}`] };
  if (s.prLookup && s.prLookup.startsWith('unavailable')) return { cls: 'UNKNOWN', reasons: [`not provably merged and PR lookup ${s.prLookup}`] };
  return { cls: 'ACTIVE', reasons: ['clean but not proven merged (unmerged branch work)' + (s.mergedPrHeadDiffers ? `; PR #${s.mergedPrHeadDiffers} merged with a different head` : '')], nodeModulesOnlyCandidate: s.idleHours >= policy.nodeModulesIdleHours };
}

export function collectSignals(repoDir, wt, ctx) {
  const { policy, registry, cwdMap, prIndex, stashesByBranch, repoName, allowSize } = ctx;
  const s = { path: wt.path, repo: repoName, repoDir, branch: wt.branch, head: wt.head, detached: wt.detached, locked: wt.locked, prunable: wt.prunable, isPrimary: path.resolve(wt.path) === path.resolve(repoDir), repoName };
  s.protectedRepo = policy.protectedRepoNames.includes(path.basename(repoDir)) || policy.protectedRepoNames.includes(repoName);
  const own = parseOwner(wt.path, policy, registry);
  s.owner = own.owner; s.ownerSource = own.source;
  s.confirmed = !!(ctx.confirmed && ctx.confirmed.has(path.resolve(wt.path)));
  if (s.confirmed && !s.owner) { s.owner = 'coordinator-confirmed'; s.ownerSource = 'confirmed-list'; }
  if (s.prunable && wt.head) { s.headReachable = git(['for-each-ref', '--contains', wt.head, '--count=1', '--format=%(refname)'], repoDir).out !== ''; }
  s.shadow = !!ctx.shadow; // assess ignoring the owner and root gates (report-only)
  if (s.shadow && !s.owner) { s.owner = '(unowned)'; s.shadowUnowned = true; }
  if (s.isPrimary || s.protectedRepo || s.locked || s.prunable || !s.owner) return s;
  const rootReal = realIfExists(policy.allowedRemovalRoot);
  const real = realIfExists(wt.path);
  s.outsideAllowedRoot = !(rootReal && real && real.startsWith(rootReal + path.sep)) && !s.confirmed && !s.shadow;
  if (s.outsideAllowedRoot) return s;
  if (!fs.existsSync(wt.path)) { s.error = 'directory missing'; return s; }
  const st = git(['status', '--porcelain=v1', '--untracked-files=all'], wt.path, { timeout: 120000 });
  if (st.code !== 0) { s.error = 'git status failed: ' + st.err.slice(0, 120); return s; }
  Object.assign(s, parsePorcelainStatus(st.out));
  const gd = git(['rev-parse', '--absolute-git-dir'], wt.path).out;
  s.opsInProgress = gd ? inProgressOps(gd) : [];
  const ahead = git(['rev-list', '--count', 'HEAD', '--not', '--remotes'], wt.path);
  s.unpushedCommits = ahead.code === 0 ? parseInt(ahead.out, 10) : null;
  s.stashes = wt.branch ? (stashesByBranch.get(wt.branch) || 0) : (stashesByBranch.get('(no branch)') || 0);
  const iv = ignoredValuables(wt.path, policy);
  if (iv.error) s.ignoredError = iv.error; else s.ignoredValuable = iv.items;
  s.processes = processesInside(wt.path, cwdMap);
  const times = [dirMtime(path.join(gd || wt.path, 'index')), dirMtime(path.join(gd || wt.path, 'logs/HEAD')), dirMtime(path.join(gd || wt.path, 'HEAD'))];
  const cd = git(['log', '-1', '--format=%ct'], wt.path).out;
  if (cd) times.push(parseInt(cd, 10) * 1000);
  const top = fs.statSync(wt.path).mtimeMs; times.push(top);
  const last = Math.max(...times);
  s.lastActivity = new Date(last).toISOString();
  s.idleHours = (Date.now() - last) / 3600000;
  const me = mergedEvidence(wt.path, { head: wt.head, branch: wt.branch }, prIndex);
  s.merged = me.merged; s.mergedEvidence = me.evidence; s.openPr = me.openPr; s.openPrNumbers = me.openPrNumbers; s.mergedPrHeadDiffers = me.mergedPrHeadDiffers; s.prLookup = me.prLookup;
  const up = git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], wt.path);
  s.upstream = up.code === 0 ? up.out : null;
  if (allowSize) { const kb = duKB(wt.path); s.sizeMB = kb == null ? null : Math.round(kb / 1024); const nm = path.join(wt.path, 'node_modules'); s.nodeModulesMB = fs.existsSync(nm) ? Math.round((duKB(nm) || 0) / 1024) : 0; }
  return s;
}

export function stashIndex(repoDir) {
  const r = git(['stash', 'list', '--format=%gs'], repoDir);
  const m = new Map();
  for (const l of r.out.split('\n').filter(Boolean)) {
    const b = (l.match(/^(?:WIP )?[Oo]n ([^:]+):/) || [])[1] || '(no branch)';
    m.set(b, (m.get(b) || 0) + 1);
  }
  return m;
}

/** Find primary repos under workRoot (max depth 3, skipping node_modules) and group worktrees by common git dir. */
export function discoverRepos(workRoot, maxDepth = 3) {
  const found = new Map(); // commonDir -> repoDir
  const walk = (dir, depth) => {
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    if (ents.some((e) => e.name === '.git' && e.isDirectory())) {
      const cd = path.join(dir, '.git');
      if (!found.has(cd)) found.set(cd, dir);
    }
    if (depth >= maxDepth) return;
    for (const e of ents) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue;
      if (['node_modules', '.git', '_worktrees', '_private-findings', 'dist', '.next'].includes(e.name)) continue;
      walk(path.join(dir, e.name), depth + 1);
    }
  };
  walk(workRoot, 0);
  return [...found.values()];
}

export function buildReport(opts = {}) {
  const policy = opts.policy || loadPolicy();
  const registry = readRegistry();
  const cwdMap = opts.cwdMap || processCwds();
  const load = os.loadavg()[0];
  const allowSize = opts.size !== false && load < policy.loadGate;
  const repos = opts.repoDirs || discoverRepos(policy.workRoot);
  const rows = [];
  const seen = new Set();
  const notes = [];
  if (opts.size !== false && !allowSize) notes.push(`sizing skipped: load ${load.toFixed(1)} >= gate ${policy.loadGate}`);
  for (const repoDir of repos) {
    const wl = git(['worktree', 'list', '--porcelain'], repoDir);
    if (wl.code !== 0) { rows.push({ repo: path.basename(repoDir), path: repoDir, class: 'UNKNOWN', reasons: ['git worktree list failed'] }); continue; }
    const prIndex = ghPrIndex(repoDir, opts.gh !== false);
    const stashesByBranch = stashIndex(repoDir);
    for (const wt of parseWorktreePorcelain(wl.out)) {
      const key = path.resolve(wt.path);
      if (seen.has(key)) continue;
      seen.add(key);
      const sig = collectSignals(repoDir, wt, { policy, registry, cwdMap, prIndex, stashesByBranch, repoName: path.basename(repoDir), allowSize });
      const d = decide(sig, policy);
      let shadow = null;
      if (opts.shadow !== false && d.cls === 'PROTECTED' && /^unowned/.test(d.reasons[0]) && !sig.protectedRepo && !sig.isPrimary) {
        const ss = collectSignals(repoDir, wt, { policy, registry, cwdMap, prIndex, stashesByBranch, repoName: path.basename(repoDir), allowSize, shadow: true });
        const sd = decide({ ...ss, owner: '(unowned)' }, policy);
        shadow = { ifOwnerConfirmedClass: sd.cls, reasons: sd.reasons, sizeMB: ss.sizeMB ?? null, nodeModulesMB: ss.nodeModulesMB ?? null };
      }
      rows.push({ shadow, repo: sig.repo, repoDir, path: wt.path, branch: wt.branch, head: wt.head, owner: sig.owner, ownerSource: sig.ownerSource, class: d.cls, reasons: d.reasons, prunableOnly: !!d.prunableOnly, nodeModulesOnlyCandidate: !!d.nodeModulesOnlyCandidate, signals: { staged: sig.staged, unstaged: sig.unstaged, untracked: sig.untracked, unpushedCommits: sig.unpushedCommits, stashes: sig.stashes, upstream: sig.upstream, opsInProgress: sig.opsInProgress, ignoredValuable: sig.ignoredValuable, processes: sig.processes, openPr: sig.openPr, mergedEvidence: sig.mergedEvidence, mergedPrHeadDiffers: sig.mergedPrHeadDiffers, prLookup: sig.prLookup, lastActivity: sig.lastActivity, idleHours: sig.idleHours == null ? null : +sig.idleHours.toFixed(1) }, sizeMB: sig.sizeMB ?? null, nodeModulesMB: sig.nodeModulesMB ?? null });
    }
  }
  const counts = {};
  for (const r of rows) counts[r.class] = (counts[r.class] || 0) + 1;
  const disk = diskState();
  return { generatedAt: new Date().toISOString(), mode: 'dry-run', disk, load: +load.toFixed(1), thresholds: THRESHOLDS, reserve: { minGB: policy.reserveMinGB, targetGB: policy.reserveTargetGB }, counts, notes, worktrees: rows };
}

export function humanReport(rep) {
  const L = [];
  L.push(`DISK ${rep.disk.freeGB} GB free of ${rep.disk.totalGB} (${rep.disk.freePct}%) level=${rep.disk.level} load=${rep.load}`);
  L.push('COUNTS ' + Object.entries(rep.counts).map(([k, v]) => `${k}=${v}`).join(' '));
  for (const n of rep.notes) L.push('NOTE ' + n);
  for (const cls of ['CLEANUP_ELIGIBLE', 'UNKNOWN', 'ACTIVE', 'PROTECTED']) {
    const items = rep.worktrees.filter((w) => w.class === cls);
    if (!items.length) continue;
    L.push(`\n== ${cls} (${items.length}) ==`);
    for (const w of items) L.push(`${w.sizeMB != null ? String(w.sizeMB).padStart(6) + ' MB' : '    ? MB'}  ${w.repo}/${path.basename(w.path)}  [${w.branch || 'detached'}]  ${w.reasons.join('; ')}`);
  }
  return L.join('\n');
}

// ---------- docker classification (read-only planning; volumes are ALWAYS protected) ----------
/** item: {type:'volume'|'image'|'container'|'buildcache', dangling?, running?, inUse?}. Never returns an action for volumes. */
export function classifyDockerResource(item) {
  if (item.type === 'volume') return { cls: 'PROTECTED', reason: 'docker volume (may hold a database); never pruned' };
  if (item.type === 'container') return item.running ? { cls: 'PROTECTED', reason: 'running container' } : { cls: 'UNKNOWN', reason: 'stopped container: owner must confirm' };
  if (item.type === 'image') return item.dangling && !item.inUse ? { cls: 'CLEANUP_ELIGIBLE', reason: 'dangling image, no container uses it', action: ['docker', 'image', 'prune', '-f'] } : { cls: 'ACTIVE', reason: 'tagged or in-use image' };
  if (item.type === 'buildcache') return { cls: 'CLEANUP_ELIGIBLE', reason: 'BuildKit cache, reproducible', action: ['docker', 'builder', 'prune', '-f'] };
  return { cls: 'UNKNOWN', reason: 'unrecognised docker resource' };
}

// ---------- execute (worktree cleanup) ----------
/** Revalidates under lock, removes with plain `git worktree remove` (never --force), verifies recovery, audits every decision. */
export function cleanupWorktree(row, ctx) {
  const { policy, execute } = ctx;
  const decisionBase = { event: 'cleanup-decision', path: row.path, repo: row.repo, branch: row.branch, head: row.head, execute };
  const lock = acquireLock(row.path, 'storage-manage', policy.lockTtlMinutes);
  if (!lock.ok) { audit({ ...decisionBase, action: 'skip', reason: lock.reason }); return { path: row.path, action: 'skip', reason: lock.reason }; }
  try {
    // 1. fresh re-classification (state may have changed since the report)
    const wl = git(['worktree', 'list', '--porcelain'], row.repoDir);
    const wt = parseWorktreePorcelain(wl.out).find((w) => path.resolve(w.path) === path.resolve(row.path));
    if (!wt) { audit({ ...decisionBase, action: 'skip', reason: 'no longer a registered worktree' }); return { path: row.path, action: 'skip', reason: 'no longer registered' }; }
    const prIndex = ghPrIndex(row.repoDir, ctx.gh !== false);
    const sig = collectSignals(row.repoDir, wt, { policy, registry: readRegistry(), cwdMap: processCwds(), prIndex, stashesByBranch: stashIndex(row.repoDir), repoName: row.repo, allowSize: false, confirmed: ctx.confirmed });
    const d = decide(sig, policy);
    if (d.cls !== 'CLEANUP_ELIGIBLE') { audit({ ...decisionBase, action: 'skip', reason: `revalidation: ${d.cls}`, reasons: d.reasons }); return { path: row.path, action: 'skip', reason: `revalidation ${d.cls}: ${d.reasons.join('; ')}` }; }
    if (d.prunableOnly) {
      if (!execute) return { path: row.path, action: 'would-prune' };
      const r = git(['worktree', 'prune'], row.repoDir);
      audit({ ...decisionBase, action: 'prune', code: r.code });
      return { path: row.path, action: r.code === 0 ? 'pruned' : 'error', reason: r.err };
    }
    // 2. path safety
    const v = sig.confirmed ? validateRemovalPath(row.path, policy.allowedRemovalRoot, { confirmedRoots: policy.confirmedRoots }) : validateRemovalPath(row.path, policy.allowedRemovalRoot);
    if (!v.ok) { audit({ ...decisionBase, action: 'skip', reason: `path validation: ${v.reason}` }); return { path: row.path, action: 'skip', reason: `path validation: ${v.reason}` }; }
    if (!execute) { audit({ ...decisionBase, action: 'would-remove' }); return { path: row.path, action: 'would-remove' }; }
    // 3. record recovery info, remove (no --force), verify
    audit({ ...decisionBase, action: 'remove-start', recovery: { branch: row.branch, head: row.head, command: `git worktree add ${row.path} ${row.branch || row.head}` } });
    const rm = git(['worktree', 'remove', row.path], row.repoDir, { timeout: 600000 });
    if (rm.code !== 0) { audit({ ...decisionBase, action: 'remove-failed', err: rm.err }); return { path: row.path, action: 'error', reason: rm.err }; }
    const gone = !fs.existsSync(row.path);
    const recoverable = git(['cat-file', '-e', `${row.head}^{commit}`], row.repoDir).code === 0 && (row.branch ? git(['rev-parse', '--verify', '-q', `refs/heads/${row.branch}`], row.repoDir).code === 0 : true);
    audit({ ...decisionBase, action: 'removed', gone, recoverable });
    register({ repo: row.repo, path: row.path, branch: row.branch, owner: row.owner, state: 'REMOVED', removedBy: 'storage-manage' });
    return { path: row.path, action: gone && recoverable ? 'removed' : 'removed-verify-failed', gone, recoverable };
  } finally { lock.release(); }
}


// ---------- temp cleanup (owner-ACKed patterns only; directories older than N hours with no open handles) ----------
export function tempDir() { return (execFileSync('getconf', ['DARWIN_USER_TEMP_DIR'], { encoding: 'utf8' }).trim() || os.tmpdir()); }
export function openTempHandles(dir) {
  const r = spawnSync('lsof', ['-w', '-F', 'n'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const out = new Set();
  for (const l of (r.stdout || '').split('\n')) if (l.startsWith('n' + dir)) out.add(l.slice(1 + dir.length).split('/')[0]);
  return out;
}
/** policy.tempPatterns: [{prefix:'shall-bak', owner:'deepseek', ack:'mailbox file'}] - only prefixes with a recorded owner ACK. */
export function tempClean({ policy, execute, minAgeHours = 24, dir = tempDir() }) {
  const pats = Array.isArray(policy.tempPatterns) ? policy.tempPatterns.filter((p) => p.prefix && p.owner && p.ack) : [];
  const open = openTempHandles(dir);
  const res = [];
  for (const p of pats) {
    const before = diskState().freeGB;
    let n = 0, skipped = 0;
    for (const e of fs.readdirSync(dir)) {
      if (!e.startsWith(p.prefix)) continue;
      const full = path.join(dir, e);
      let st; try { st = fs.lstatSync(full); } catch { continue; }
      if (!st.isDirectory() || st.isSymbolicLink()) continue;
      if ((Date.now() - st.mtimeMs) / 3600000 < minAgeHours || open.has(e)) { skipped++; continue; }
      if (execute) fs.rmSync(full, { recursive: true, force: true, maxRetries: 1 });
      n++;
    }
    const after = diskState().freeGB;
    audit({ event: 'tmp-clean', prefix: p.prefix, owner: p.owner, ack: p.ack, execute, matched: n, skipped, freeGBBefore: before, freeGBAfter: after });
    res.push({ prefix: p.prefix, matched: n, skipped, freeGBBefore: before, freeGBAfter: after });
  }
  return res;
}

// ---------- CLI ----------
function arg(argv, name, def) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : def; }
export async function main(argv) {
  const cmd = argv[0] || 'report';
  const policy = loadPolicy(arg(argv, '--policy'));
  if (arg(argv, '--root')) policy.workRoot = arg(argv, '--root');
  const execute = argv.includes('--execute');
  if (cmd === 'thresholds') { console.log(JSON.stringify({ thresholds: THRESHOLDS, disk: diskState(), reserve: { minGB: policy.reserveMinGB, targetGB: policy.reserveTargetGB } }, null, 2)); return 0; }
  if (cmd === 'monitor') { const d = diskState(); audit({ event: 'monitor', ...d }); console.log(JSON.stringify(d)); return d.level === 'EMERGENCY' ? 5 : d.level === 'CRITICAL' ? 4 : d.level === 'WARN' ? 3 : 0; }
  if (cmd === 'tmpclean') { const r = tempClean({ policy, execute, minAgeHours: parseFloat(arg(argv, '--min-age-hours', '24')) }); console.log((execute ? 'EXECUTE ' : 'DRY-RUN ') + JSON.stringify(r)); return 0; }
  if (cmd === 'preflight') {
    const est = parseFloat(arg(argv, '--estimate-gb', '0'));
    const p = preflight(est, policy);
    console.log(JSON.stringify(p));
    return p.ok ? 0 : 3;
  }
  if (cmd === 'register') {
    register({ repo: arg(argv, '--repo'), path: arg(argv, '--path'), branch: arg(argv, '--branch'), owner: arg(argv, '--owner'), task: arg(argv, '--task') });
    return 0;
  }
  if (cmd === 'report' || cmd === 'cleanup') {
    const rep = buildReport({ policy, gh: !argv.includes('--no-gh'), size: !argv.includes('--no-size') });
    const jf = arg(argv, '--json');
    if (jf) fs.writeFileSync(jf, JSON.stringify(rep, null, 2));
    audit({ event: cmd, execute: cmd === 'cleanup' && execute, counts: rep.counts, freeGB: rep.disk.freeGB });
    if (cmd === 'report') { console.log(humanReport(rep)); return 0; }
    let eligible = rep.worktrees.filter((w) => w.class === 'CLEANUP_ELIGIBLE');
    const only = arg(argv, '--owner'); if (only) eligible = eligible.filter((w) => w.owner === only);
    // unowned worktrees are PROTECTED unless the coordinator lists them explicitly (one absolute path per line)
    const cl = arg(argv, '--confirmed-list');
    const confirmed = new Set(cl ? fs.readFileSync(cl, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => path.resolve(l)) : []);
    for (const w of rep.worktrees) if (w.shadow && w.shadow.ifOwnerConfirmedClass === 'CLEANUP_ELIGIBLE' && confirmed.has(path.resolve(w.path))) eligible.push({ ...w, owner: 'coordinator-confirmed', sizeMB: w.shadow.sizeMB });
    const max = parseInt(arg(argv, '--max', '1000000'), 10);
    const est = eligible.reduce((a, w) => a + (w.sizeMB || 0), 0) / 1024;
    console.log(`${execute ? 'EXECUTE' : 'DRY-RUN'}: ${eligible.length} eligible, ~${est.toFixed(1)} GB (ESTIMATE)`);
    const results = [];
    for (const w of eligible.slice(0, max)) { const r = cleanupWorktree(w, { policy, execute, gh: !argv.includes('--no-gh'), confirmed }); results.push(r); console.log(`${r.action.padEnd(14)} ${w.path}${r.reason ? '  ' + r.reason : ''}`); }
    const after = diskState();
    console.log(`free before ${rep.disk.freeGB} GB, after ${after.freeGB} GB`);
    return 0;
  }
  console.error('unknown command ' + cmd);
  return 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).then((c) => process.exit(c));
