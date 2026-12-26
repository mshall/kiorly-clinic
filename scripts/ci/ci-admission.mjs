#!/usr/bin/env node
// V22.3 workstream C (+5, +6): READ-ONLY CI admission check across the Kiorly repositories that have Actions enabled.
// Answers one question before an agent pushes: "is the account-wide CI queue short enough for this class of work?"
// It reads `gh run list --status queued|in_progress` only. It never writes, never cancels, never edits a workflow, and it
// cannot control GitHub scheduling: the answer is advisory input for the agent (and the mailbox), not an enforcement gate.
// Fail-safe: an incomplete read (HTTP 403 / 429 rate limit, missing gh, any error) is UNKNOWN, never OK. A partial read is still
// a valid LOWER bound, so DEFER is allowed on a partial read (more queued runs can only make the real number higher).
// Exit codes: 0 OK, 10 DEFER, 20 UNKNOWN (also any internal error: the tool never exits 1), 2 usage error.
// Worst case is bounded: a rate limit trips a circuit breaker after the FIRST exhausted read, so a run makes at most
// 1 + maxRetries gh calls and sleeps at most backoffMs * (4^maxRetries - 1) / 3 ms (defaults: 3 calls, 10 s). Without a
// rate limit it makes at most 2 calls per repository (32 for the full list). Only `queued` and `in_progress` are read:
// `waiting` (environment approval, holds no runner) and `pending`/`requested` are not counted, and counting them would add calls.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readFileSync, lstatSync, mkdirSync, openSync, writeSync, closeSync, renameSync, unlinkSync, constants as FS } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';

export const OWNER = 'mshall';
// Public Kiorly repositories with Actions enabled (V222_REPOSITORY_ADOPTION_MATRIX_2026-12-27.md, section 3.1).
// The 11 private repositories have Actions disabled and use local CI, so they cannot queue hosted runs.
export const REPOS = [
  'kiorly-clinic', 'kiorly-marketplace', 'kiorly-provider-services', 'kiorly-backend-components', 'kiorly-workspace',
  'kiorly-account', 'kiorly-lab', 'kiorly-pharmacy', 'kiorly-radiology', 'kiorly-dental', 'kiorly-ui-components',
  'kiorly-business-mobile', 'kiorly-provider-sites', 'kiorly-contracts', 'kiorly-pay-contract', 'kiorly-patient-identity',
];

export const EXIT = { OK: 0, DEFER: 10, UNKNOWN: 20, USAGE: 2 };
export const CLASSES = ['docs', 'pr', 'heavy', 'deploy', 'security'];
const PAGE = 100; // one page per status per repo; a full page means "at least this many" (truncated lower bound)

// Defaults. `pr` and `heavy` keep the existing standing rule (push only when fewer than 5 queued runs).
export const DEFAULT_THRESHOLDS = {
  docsQueued: 20, // lightweight docs push (docs-only fast path): only a very deep queue defers it
  prQueued: 5, // normal PR push: the existing rule
  starvationQueued: 10, // a repo with nothing of its own queued/running may still push a normal PR below this account total
  heavyQueued: 5, // heavy suites: the existing rule ...
  heavyRepoQueued: 2, // ... plus do not stack heavy work on a repo that already has queued runs of its own
  heavyInProgress: 10, // ... and hold heavy suites while many runs are executing (assumption, see doc section 8)
  deployQueued: 10, // deploy-relevant main: tolerate more queue, but never stack on a deep one (one deploy at a time)
};

/** Parse `gh run list --json ...` output into counts for one status. Throws on malformed JSON. */
export function summarizeRuns(jsonText, now = Date.now()) {
  const runs = JSON.parse(jsonText);
  if (!Array.isArray(runs)) throw new Error('gh output is not a JSON array');
  let oldest = null;
  for (const r of runs) {
    const t = Date.parse(r?.createdAt);
    if (Number.isFinite(t) && (oldest === null || t < oldest)) oldest = t;
  }
  return { count: runs.length, truncated: runs.length >= PAGE, oldestAgeMin: oldest === null ? null : Math.max(0, Math.round((now - oldest) / 60000)), oldestTs: oldest };
}

export function isRateLimit(text) {
  return /\b(403|429)\b|rate limit|abuse detection|secondary rate/i.test(String(text ?? ''));
}

/** Read one repo/status with bounded backoff. Resolves {ok:true,...} or {ok:false,reason}. Never throws. */
export async function readStatus({ repo, status, exec, sleep, now, maxRetries = 2, backoffMs = 2000 }) {
  let reason = 'unknown error';
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const out = await exec(['run', 'list', '--repo', `${OWNER}/${repo}`, '--status', status, '--limit', String(PAGE), '--json', 'databaseId,createdAt,event,workflowName,headBranch']);
      return { ok: true, ...summarizeRuns(out, now) };
    } catch (e) {
      const text = `${e?.stderr ?? ''} ${e?.message ?? ''}`.trim();
      if (e?.code === 'ENOENT') return { ok: false, reason: 'gh CLI not found', stop: true };
      if (isRateLimit(text)) {
        reason = 'HTTP 403/429 rate limit';
        if (attempt < maxRetries) { await sleep(backoffMs * 4 ** attempt); continue; }
        return { ok: false, reason, stop: true }; // retries exhausted: trips the circuit breaker in collect()
      }
      return { ok: false, reason: text.split('\n')[0].slice(0, 160) || reason }; // non-rate-limit errors are not retried
    }
  }
  return { ok: false, reason };
}

export const worstCaseBudget = ({ maxRetries, backoffMs }) => ({ maxCalls: 1 + maxRetries, maxSleepMs: backoffMs * ((4 ** maxRetries - 1) / 3) });

/**
 * Optional short-TTL cache of successful reads only (failures are never cached). `clock` is injectable for tests.
 * The cache can only make a read older by at most ttl; it is a cost control, not a source of truth.
 */
export function makeFileCache({ file, ttlMs, clock = Date.now, createDir = false }) {
  if (!(ttlMs > 0)) return undefined;
  const uid = typeof process.getuid === 'function' ? process.getuid() : null;
  if (uid === null) return undefined; // cannot verify ownership: no cache
  const dir = dirname(file);
  // Hardening (W884 D1): the directory must be our own real directory, not group/world writable; the file must be a regular
  // file (never a symlink) owned by us and not group/world writable. Anything else disables the cache (reads and writes).
  const ownedPrivate = (st, kind) => st[kind]() && st.uid === uid && (st.mode & 0o022) === 0;
  let dirOk = false;
  try {
    if (createDir) { try { mkdirSync(dir, { mode: 0o700 }); } catch (e) { if (e?.code !== 'EEXIST') throw e; } }
    dirOk = ownedPrivate(lstatSync(dir), 'isDirectory');
  } catch { dirOk = false; }
  if (!dirOk) return undefined;
  let entries = {};
  try {
    if (ownedPrivate(lstatSync(file), 'isFile')) {
      const j = JSON.parse(readFileSync(file, 'utf8'));
      if (j && typeof j.entries === 'object' && j.entries !== null && !Array.isArray(j.entries)) entries = j.entries;
    }
  } catch { /* missing, symlink, wrong owner, writable by others, or corrupt: ignore */ }
  const valid = (v) => v && Number.isFinite(v.at) && Number.isInteger(v.count) && v.count >= 0 && typeof v.truncated === 'boolean' && (v.oldestTs === null || Number.isFinite(v.oldestTs));
  return {
    get(key) {
      const v = entries[key];
      if (!valid(v)) return undefined;
      const now = clock();
      if (now - v.at > ttlMs || now < v.at) return undefined;
      return { ok: true, count: v.count, truncated: v.truncated, oldestTs: v.oldestTs, oldestAgeMin: v.oldestTs === null ? null : Math.max(0, Math.round((now - v.oldestTs) / 60000)), cached: true };
    },
    set(key, r) { entries[key] = { at: clock(), count: r.count, truncated: r.truncated, oldestTs: r.oldestTs ?? null }; },
    save() {
      // temp file created exclusively, never following a symlink, mode 0600, then renamed over the target (rename replaces a
      // symlink at the target path instead of writing through it)
      const tmp = join(dir, `.cache-${process.pid}-${randomBytes(6).toString('hex')}.tmp`);
      let fd;
      try {
        fd = openSync(tmp, FS.O_WRONLY | FS.O_CREAT | FS.O_EXCL | FS.O_NOFOLLOW, 0o600);
        writeSync(fd, JSON.stringify({ entries }));
        closeSync(fd); fd = undefined;
        renameSync(tmp, file);
      } catch { try { if (fd !== undefined) closeSync(fd); unlinkSync(tmp); } catch { /* best effort */ } }
    },
  };
}

/**
 * Collect queued + in_progress for every repo, sequentially. Circuit breaker: the first read that ends in a rate limit
 * (retries exhausted) or a missing gh stops all further calls; the remaining reads are UNKNOWN ("not retried").
 */
export async function collect({ repos = REPOS, exec, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now(), maxRetries = 2, backoffMs = 2000, cache }) {
  const rows = [];
  let tripped = null;
  const one = async (repo, status) => {
    if (tripped) return { ok: false, reason: `${tripped}, not retried` };
    const key = `${repo}|${status}`;
    const hit = cache?.get(key);
    if (hit) return hit;
    const r = await readStatus({ repo, status, exec, sleep, now, maxRetries, backoffMs });
    if (r.ok) cache?.set(key, r);
    else if (r.stop) tripped = r.reason;
    return r;
  };
  for (const repo of repos) {
    const queued = await one(repo, 'queued');
    const running = await one(repo, 'in_progress');
    rows.push({ repo, queued, running });
  }
  cache?.save();
  return rows;
}

export function totals(rows) {
  let queued = 0, running = 0, truncated = false;
  const unknown = [];
  for (const r of rows) {
    if (r.queued.ok) { queued += r.queued.count; truncated ||= r.queued.truncated; } else unknown.push(`${r.repo}/queued: ${r.queued.reason}`);
    if (r.running.ok) { running += r.running.count; truncated ||= r.running.truncated; } else unknown.push(`${r.repo}/in_progress: ${r.running.reason}`);
  }
  return { queued, running, truncated, complete: rows.length > 0 && unknown.length === 0, unknown };
}

const verdict = (decision, reason, numbers) => ({ decision, reason, numbers });

/** Decide for one class of work. `repo` (short or full name) enables the per-repo checks. Pure function. */
export function decide(cls, rows, { repo, thresholds = {}, subset = false } = {}) {
  const th = { ...DEFAULT_THRESHOLDS, ...thresholds };
  const t = totals(rows);
  const own = repo ? rows.find((r) => r.repo === repo || r.repo === `kiorly-${repo}`) : undefined;
  const ownQ = own?.queued.ok ? own.queued.count : null;
  const ownR = own?.running.ok ? own.running.count : null;
  const numbers = { queuedTotal: t.queued, inProgressTotal: t.running, truncated: t.truncated, complete: t.complete, repo: own?.repo ?? null, repoQueued: ownQ, repoInProgress: ownR, unknownReads: t.unknown.length };
  if (!CLASSES.includes(cls)) throw new Error(`unknown class ${cls}`);
  if (cls === 'security') {
    // P0: never delayed, whatever the numbers or the read status. The numbers are informational only.
    return verdict('OK', t.complete ? 'security fix is never delayed' : 'security fix is never delayed (queue read incomplete, informational only)', numbers);
  }
  if (rows.length === 0) return verdict('UNKNOWN', 'no repositories read; never treated as OK', numbers);
  // Rules as list of [breached, text]. A breach on a lower bound is a trustworthy DEFER.
  const rules = [];
  if (cls === 'docs') rules.push([t.queued >= th.docsQueued, `queued ${t.queued} >= ${th.docsQueued}`]);
  if (cls === 'pr') {
    const starvationExempt = t.complete && own && ownQ === 0 && ownR === 0 && t.queued < th.starvationQueued;
    rules.push([t.queued >= th.prQueued && !starvationExempt, `queued ${t.queued} >= ${th.prQueued}${starvationExempt ? '' : ' (no own-repo starvation exemption)'}`]);
    if (t.queued >= th.prQueued && starvationExempt) numbers.starvationExempt = true;
  }
  if (cls === 'heavy') {
    rules.push([t.queued >= th.heavyQueued, `queued ${t.queued} >= ${th.heavyQueued}`]);
    rules.push([ownQ !== null && ownQ >= th.heavyRepoQueued, `repo queued ${ownQ} >= ${th.heavyRepoQueued}`]);
    rules.push([t.running >= th.heavyInProgress, `in_progress ${t.running} >= ${th.heavyInProgress}`]);
  }
  if (cls === 'deploy') rules.push([t.queued >= th.deployQueued, `queued ${t.queued} >= ${th.deployQueued}`]);
  const breached = rules.filter(([b]) => b).map(([, text]) => text);
  if (breached.length) return verdict('DEFER', breached.join('; ') + (t.complete ? '' : ' (lower bound: some reads failed)'), numbers);
  if (!t.complete) return verdict('UNKNOWN', `queue read incomplete: ${t.unknown.slice(0, 3).join(' | ')}${t.unknown.length > 3 ? ` (+${t.unknown.length - 3} more)` : ''}; never treated as OK`, numbers);
  if (subset) return verdict('UNKNOWN', 'subset read (--repos): repositories outside it are not counted, so OK cannot be proven; DEFER would still be valid', numbers);
  if (cls === 'heavy' && ownQ === null) return verdict('UNKNOWN', 'heavy suites need a target repo (--repo) to check its own queue', numbers);
  return verdict('OK', t.truncated ? 'below thresholds (a page was full: counts are lower bounds, none breached)' : 'below thresholds', numbers);
}

export const exitCodeFor = (d) => EXIT[d] ?? EXIT.UNKNOWN;

/** Validate a comma list of repository names against the constant REPOS (short names allowed). Rejects anything else. */
export function parseRepos(text) {
  const parts = String(text).split(',').map((x) => x.trim());
  if (parts.length === 0 || parts.some((p) => p === '')) throw new Error('--repos needs a comma-separated list of repository names');
  const out = [];
  for (const p of parts) {
    const full = REPOS.find((r) => r === p || r === `kiorly-${p}`);
    if (!full) throw new Error(`unknown repository ${JSON.stringify(p).slice(0, 60)} (allowed: the constant list in ci-admission.mjs)`);
    if (!out.includes(full)) out.push(full);
  }
  return out;
}
const THRESHOLD_KEYS = Object.freeze(Object.keys(DEFAULT_THRESHOLDS)); // explicit allowlist, no prototype lookups

export function parseArgs(argv) {
  const o = { cls: 'all', repo: undefined, repos: undefined, json: false, maxRetries: 2, backoffMs: 2000, cacheTtl: 0, cacheFile: undefined, thresholds: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => { const v = argv[++i]; if (v === undefined) throw new Error(`${a} needs a value`); return v; };
    if (a === '--class') o.cls = val();
    else if (a === '--repo') o.repo = parseRepos(val())[0];
    else if (a === '--repos') o.repos = parseRepos(val());
    else if (a === '--json') o.json = true;
    else if (a === '--max-retries') o.maxRetries = Number(val());
    else if (a === '--backoff-ms') o.backoffMs = Number(val());
    else if (a === '--cache-ttl') o.cacheTtl = Number(val());
    else if (a === '--cache-file') o.cacheFile = val();
    else if (a.startsWith('--th-')) {
      const key = a.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase());
      if (!THRESHOLD_KEYS.includes(key)) throw new Error(`unknown threshold ${a} (allowed: ${THRESHOLD_KEYS.join(', ')})`);
      const n = Number(val());
      if (!Number.isFinite(n)) throw new Error(`${a} must be a number`);
      o.thresholds[key] = n;
    } else throw new Error(`unknown argument ${a}`);
  }
  if (o.cls !== 'all' && !CLASSES.includes(o.cls)) throw new Error(`--class must be one of all, ${CLASSES.join(', ')}`);
  if (!Number.isInteger(o.maxRetries) || o.maxRetries < 0 || o.maxRetries > 3) throw new Error('--max-retries must be an integer 0..3');
  if (!Number.isFinite(o.backoffMs) || o.backoffMs < 0 || o.backoffMs > 10000) throw new Error('--backoff-ms must be 0..10000');
  if (!Number.isFinite(o.cacheTtl) || o.cacheTtl < 0 || o.cacheTtl > 600) throw new Error('--cache-ttl must be 0..600 seconds (0 = off)');
  if (o.repos && o.repo && !o.repos.includes(o.repo)) throw new Error('--repo must be one of --repos');
  return o;
}

export function render(results, rows) {
  const t = totals(rows);
  const lines = [`CI admission (read-only) account queued=${t.queued} in_progress=${t.running} reads_failed=${t.unknown.length}${t.truncated ? ' truncated=yes' : ''}`];
  for (const r of rows) {
    const q = r.queued.ok ? r.queued.count : '?', p = r.running.ok ? r.running.count : '?';
    if (q !== 0 || p !== 0) lines.push(`  ${r.repo}: queued=${q} in_progress=${p}${r.queued.ok && r.queued.oldestAgeMin !== null ? ` oldest_queued_min=${r.queued.oldestAgeMin}` : ''}`);
  }
  for (const [cls, d] of Object.entries(results)) lines.push(`${cls.padEnd(8)} ${d.decision.padEnd(7)} ${d.reason}`);
  return lines.join('\n');
}

export async function main(argv, { exec, sleep, now } = {}) {
  let o;
  try { o = parseArgs(argv); } catch (e) { process.stderr.write(`ci-admission: ${e.message}\nusage: ci-admission.mjs [--class all|docs|pr|heavy|deploy|security] [--repo kiorly-x] [--repos a,b] [--cache-ttl SECONDS] [--json] [--max-retries 0..3] [--backoff-ms N] [--th-pr-queued N ...]\n`); return EXIT.USAGE; }
  const run = exec ?? (async (args) => (await promisify(execFile)('gh', args, { maxBuffer: 16 * 1024 * 1024 })).stdout);
  // Per-user private directory by default. The security class never reads the cache (its answer never depends on counts anyway).
  const defaultFile = join(tmpdir(), `kiorly-ci-admission-${typeof process.getuid === 'function' ? process.getuid() : 'x'}`, 'cache.json');
  const cache = o.cls === 'security' ? undefined : makeFileCache({ file: o.cacheFile ?? defaultFile, ttlMs: o.cacheTtl * 1000, createDir: o.cacheFile === undefined });
  const rows = await collect({ repos: o.repos ?? REPOS, exec: run, sleep, now, maxRetries: o.maxRetries, backoffMs: o.backoffMs, cache });
  const subset = Boolean(o.repos) && o.repos.length < REPOS.length;
  const classes = o.cls === 'all' ? CLASSES : [o.cls];
  const results = Object.fromEntries(classes.map((c) => [c, (c === 'heavy' && o.cls === 'all' && !o.repo)
    ? verdict('NOT_EVALUATED', 'heavy needs --repo (own-repo queue); excluded from the exit code', {})
    : decide(c, rows, { repo: o.repo, thresholds: o.thresholds, subset })]));
  process.stdout.write((o.json ? JSON.stringify({ results, totals: totals(rows), subset, cacheTtlSeconds: o.cacheTtl }, null, 2) : render(results, rows)) + '\n');
  // One class: its own code. `all`: the most restrictive of the evaluated non-security classes (UNKNOWN > DEFER > OK); security is never delayed.
  const considered = classes.filter((c) => c !== 'security' && results[c].decision !== 'NOT_EVALUATED');
  const codes = (considered.length ? considered : classes).map((c) => exitCodeFor(results[c].decision));
  return Math.max(...codes);
}

/** Any unexpected internal error is UNKNOWN (20), never Node's default exit 1 and never OK. */
export async function mainSafe(argv, deps) {
  try { return await main(argv, deps); } catch (e) { try { process.stderr.write(`ci-admission: internal error: ${String(e?.message ?? e).slice(0, 200)}\n`); } catch { /* ignore */ } return EXIT.UNKNOWN; }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) mainSafe(process.argv.slice(2)).then((c) => process.exit(c));
