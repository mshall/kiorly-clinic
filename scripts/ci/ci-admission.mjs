#!/usr/bin/env node
// V22.3 workstream C (+5, +6): READ-ONLY CI admission check across the Kiorly repositories that have Actions enabled.
// Answers one question before an agent pushes: "is the account-wide CI queue short enough for this class of work?"
// It reads `gh run list --status queued|in_progress` only. It never writes, never cancels, never edits a workflow, and it
// cannot control GitHub scheduling: the answer is advisory input for the agent (and the mailbox), not an enforcement gate.
// Fail-safe: an incomplete read (HTTP 403 / 429 rate limit, missing gh, any error) is UNKNOWN, never OK. A partial read is still
// a valid LOWER bound, so DEFER is allowed on a partial read (more queued runs can only make the real number higher).
// Exit codes: 0 OK, 10 DEFER, 20 UNKNOWN, 2 usage error.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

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
  return { count: runs.length, truncated: runs.length >= PAGE, oldestAgeMin: oldest === null ? null : Math.max(0, Math.round((now - oldest) / 60000)) };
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
      if (e?.code === 'ENOENT') return { ok: false, reason: 'gh CLI not found' };
      if (isRateLimit(text)) {
        reason = 'HTTP 403/429 rate limit';
        if (attempt < maxRetries) { await sleep(backoffMs * 4 ** attempt); continue; }
        return { ok: false, reason };
      }
      return { ok: false, reason: text.split('\n')[0].slice(0, 160) || reason }; // non-rate-limit errors are not retried
    }
  }
  return { ok: false, reason };
}

/** Collect queued + in_progress for every repo, sequentially (sparing on the API: 2 calls per repo, 32 total). */
export async function collect({ repos = REPOS, exec, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now(), maxRetries = 2, backoffMs = 2000 }) {
  const rows = [];
  for (const repo of repos) {
    const queued = await readStatus({ repo, status: 'queued', exec, sleep, now, maxRetries, backoffMs });
    const running = await readStatus({ repo, status: 'in_progress', exec, sleep, now, maxRetries, backoffMs });
    rows.push({ repo, queued, running });
  }
  return rows;
}

export function totals(rows) {
  let queued = 0, running = 0, truncated = false;
  const unknown = [];
  for (const r of rows) {
    if (r.queued.ok) { queued += r.queued.count; truncated ||= r.queued.truncated; } else unknown.push(`${r.repo}/queued: ${r.queued.reason}`);
    if (r.running.ok) { running += r.running.count; truncated ||= r.running.truncated; } else unknown.push(`${r.repo}/in_progress: ${r.running.reason}`);
  }
  return { queued, running, truncated, complete: unknown.length === 0, unknown };
}

const verdict = (decision, reason, numbers) => ({ decision, reason, numbers });

/** Decide for one class of work. `repo` (short or full name) enables the per-repo checks. Pure function. */
export function decide(cls, rows, { repo, thresholds = {} } = {}) {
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
  if (cls === 'heavy' && ownQ === null) return verdict('UNKNOWN', 'heavy suites need a target repo (--repo) to check its own queue', numbers);
  return verdict('OK', t.truncated ? 'below thresholds (a page was full: counts are lower bounds, none breached)' : 'below thresholds', numbers);
}

export const exitCodeFor = (d) => EXIT[d] ?? EXIT.UNKNOWN;

export function parseArgs(argv) {
  const o = { cls: 'all', repo: undefined, json: false, maxRetries: 2, backoffMs: 2000, thresholds: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => { const v = argv[++i]; if (v === undefined) throw new Error(`${a} needs a value`); return v; };
    if (a === '--class') o.cls = val();
    else if (a === '--repo') o.repo = val();
    else if (a === '--json') o.json = true;
    else if (a === '--max-retries') o.maxRetries = Number(val());
    else if (a === '--backoff-ms') o.backoffMs = Number(val());
    else if (a.startsWith('--th-')) o.thresholds[a.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = Number(val());
    else throw new Error(`unknown argument ${a}`);
  }
  if (o.cls !== 'all' && !CLASSES.includes(o.cls)) throw new Error(`--class must be one of all, ${CLASSES.join(', ')}`);
  for (const k of ['maxRetries', 'backoffMs']) if (!Number.isFinite(o[k]) || o[k] < 0) throw new Error(`${k} must be a non-negative number`);
  for (const [k, v] of Object.entries(o.thresholds)) if (!(k in DEFAULT_THRESHOLDS) || !Number.isFinite(v)) throw new Error(`bad threshold --th-${k}`);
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
  try { o = parseArgs(argv); } catch (e) { process.stderr.write(`ci-admission: ${e.message}\nusage: ci-admission.mjs [--class all|docs|pr|heavy|deploy|security] [--repo kiorly-x] [--json] [--max-retries N] [--backoff-ms N] [--th-pr-queued N ...]\n`); return EXIT.USAGE; }
  const run = exec ?? (async (args) => (await promisify(execFile)('gh', args, { maxBuffer: 16 * 1024 * 1024 })).stdout);
  const rows = await collect({ exec: run, sleep, now, maxRetries: o.maxRetries, backoffMs: o.backoffMs });
  const classes = o.cls === 'all' ? CLASSES : [o.cls];
  const results = Object.fromEntries(classes.map((c) => [c, decide(c, rows, { repo: o.repo, thresholds: o.thresholds })]));
  process.stdout.write((o.json ? JSON.stringify({ results, totals: totals(rows) }, null, 2) : render(results, rows)) + '\n');
  // One class: its own code. `all`: the most restrictive of the non-security classes (UNKNOWN > DEFER > OK), because security is never delayed.
  const considered = classes.filter((c) => c !== 'security');
  const codes = (considered.length ? considered : classes).map((c) => exitCodeFor(results[c].decision));
  return Math.max(...codes);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => process.exit(c));
