#!/usr/bin/env node
// Pre-merge gate (G01 lane L18, S26 "never use skip-ci as acceptance"). A PR may be merged only when the `ci-required` check run for the EXACT head sha is
// COMPLETED with conclusion success. Skipped, neutral, cancelled, pending, missing, or a run for another sha is never acceptance, and a skip token in any
// commit of the PR is reported (a commit pushed with the token has no run, and a green branch tip says nothing about it). CI cannot check a run it skipped,
// so this runs locally before `gh pr merge`:  node scripts/ci/exact-head-gate.mjs <pr-number> [--repo owner/name] [--check ci-required]
// It reads GitHub through `gh` (one PR call, one check-runs call, one commits call) and never merges, comments or changes anything.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const SHA = /^[0-9a-f]{40}$/;
const SKIP_TOKEN = /\[(?:skip ci|ci skip|skip actions|actions skip|no ci)\]|^\s*skip-checks:\s*true\s*$/im;

const REMEDY = 'Remedy: push a new head without the token (a new commit with a clean message; code PRs never carry it), then wait for ci-required on that new head. Reviews bound to the old head are void and must be re-recorded.';

/** Commit messages that carry a skip token. */
export function commitsWithSkipToken(messages) {
  return (messages ?? []).filter((m) => SKIP_TOKEN.test(String(m)));
}

/** Pure verdict. `checkRuns` are GitHub check-run objects (name, head_sha, status, conclusion, completed_at). */
export function evaluateExactHeadGate({ headSha, checkRuns, requiredName = 'ci-required', commitMessages, headCommitMessage }) {
  const problems = [];
  if (typeof headSha !== 'string' || !SHA.test(headSha)) problems.push('head sha is not a full 40-character lowercase hex sha');
  if (typeof requiredName !== 'string' || requiredName.trim() === '') problems.push('required check name is empty');
  if (problems.length) return { ok: false, problems };
  const runs = (Array.isArray(checkRuns) ? checkRuns : []).filter((r) => r && r.name === requiredName && r.head_sha === headSha);
  // W658: the head commit is the one a skip token suppresses CI for; name that cause instead of the generic "no run" (still a failure either way).
  const messages = Array.isArray(commitMessages) ? commitMessages : [];
  const headMessage = headCommitMessage ?? messages.at(-1);
  const headHasToken = headMessage !== undefined && commitsWithSkipToken([headMessage]).length > 0;
  if (runs.length === 0 && headHasToken) problems.push(`the head commit ${headSha.slice(0, 8)} carries a skip token, which suppressed CI: no ${requiredName} check run exists on it. ${REMEDY}`);
  else if (runs.length === 0) problems.push(`no ${requiredName} check run on exact head ${headSha.slice(0, 8)} (a skipped or token push has none)`);
  else {
    // The newest run decides; an unfinished run (a rerun in flight) is newest by definition.
    const stamp = (r) => (r.completed_at ? Date.parse(r.completed_at) : Number.POSITIVE_INFINITY);
    const latest = [...runs].sort((a, b) => stamp(a) - stamp(b)).at(-1);
    if (latest.status !== 'completed') problems.push(`${requiredName} is ${latest.status ?? '(no status)'}, not COMPLETED: do not merge while pending`);
    else if (latest.conclusion !== 'success') problems.push(`${requiredName} concluded ${latest.conclusion ?? '(none)'}: only success is acceptance (skipped and neutral are not)`);
  }
  const tokens = commitsWithSkipToken(commitMessages);
  if (tokens.length) problems.push(`${tokens.length} commit message(s) carry a skip token: those commits were not run, a green tip is not acceptance for them${runs.length === 0 && headHasToken ? '' : `. ${REMEDY}`}`);
  return { ok: problems.length === 0, problems };
}

/**
 * V22.3 WS-A+3 candidate binding (OPT-IN, additive: the verdict above is unchanged and runs first). A record written when a green head was observed
 * ({ headSha, baseSha, mergeTreeHash }) is compared with the same three values recomputed now. Fail-closed: a missing, malformed or partial record or
 * current value fails; a different head fails; a moved base is accepted ONLY when the merge-tree hash is byte-identical (same content to be merged,
 * the squash result would be the same tree); any other change is STALE and needs a fresh qualification. It binds what THIS tool observed, not what CI
 * tested (CI does not yet emit its merge sha: see _docs/ci-cd/V223_EXPECTED_CHECK_MANIFEST_DESIGN_2026-12-27.md section 7).
 */
export function evaluateCandidateBinding({ record, current }) {
  const problems = [];
  const fields = ['headSha', 'baseSha', 'mergeTreeHash'];
  const bad = (o) => fields.filter((f) => typeof o?.[f] !== 'string' || !SHA.test(o[f]));
  if (!record || typeof record !== 'object') return { ok: false, problems: ['no qualification record: the candidate was never bound (run once with --write-evidence after a green gate)'] };
  if (!current || typeof current !== 'object') return { ok: false, problems: ['current candidate values missing'] };
  const badRec = bad(record), badCur = bad(current);
  if (badRec.length) problems.push(`record is incomplete or malformed (${badRec.join(', ')}): treated as no evidence`);
  if (badCur.length) problems.push(`current candidate is incomplete or malformed (${badCur.join(', ')}): cannot bind`);
  if (problems.length) return { ok: false, problems };
  for (const f of ['repo', 'pr', 'requiredName']) if (current[f] !== undefined && record[f] !== current[f]) problems.push(`record ${f} (${String(record[f])}) differs from the candidate's (${String(current[f])}): evidence for another repo, PR or check`);
  if (problems.length) return { ok: false, problems };
  if (record.headSha !== current.headSha) problems.push(`record is for head ${record.headSha.slice(0, 8)}, candidate head is ${current.headSha.slice(0, 8)}: stale evidence`);
  else if (record.mergeTreeHash !== current.mergeTreeHash) problems.push(`merge tree changed (${record.mergeTreeHash.slice(0, 8)} -> ${current.mergeTreeHash.slice(0, 8)}${record.baseSha !== current.baseSha ? `, base moved ${record.baseSha.slice(0, 8)} -> ${current.baseSha.slice(0, 8)}` : ''}): stale, re-qualify on the current base`);
  return { ok: problems.length === 0, problems };
}

/**
 * C1 (W871 F1): the local base ref must be the PR's real base tip. A stale local origin/main would make a moved base look unmoved and the compare
 * pass wrongly. Fail closed on any mismatch or malformed value; the remedy is `git fetch origin <base>`.
 */
export function evaluateBaseFreshness({ localBaseSha, prBaseSha }) {
  if (typeof prBaseSha !== 'string' || !SHA.test(prBaseSha)) return { ok: false, problems: ['the PR base sha from GitHub is missing or malformed: cannot prove the local base is current'] };
  if (typeof localBaseSha !== 'string' || !SHA.test(localBaseSha)) return { ok: false, problems: ['the local base ref did not resolve to a full sha'] };
  if (localBaseSha !== prBaseSha) return { ok: false, problems: [`local base ref is ${localBaseSha.slice(0, 8)} but the PR base on GitHub is ${prBaseSha.slice(0, 8)}: stale local ref, run git fetch origin and retry`] };
  return { ok: true, problems: [] };
}

/** C2 (W871 F2/F3): binding flags. Returns { error } for a usage problem (caller exits 2). A flag value may never start with '-'. */
export function parseBindingArgs(argv) {
  const value = (name) => {
    const i = argv.indexOf(name);
    if (i < 0) return { present: false };
    const v = argv[i + 1];
    if (typeof v !== 'string' || v === '' || v.startsWith('-')) return { present: true, bad: `${name} needs a value that does not start with '-'` };
    return { present: true, value: v };
  };
  const ev = value('--evidence-file');
  const base = value('--base-ref');
  const write = argv.includes('--write-evidence');
  for (const x of [ev, base]) if (x.bad) return { error: x.bad };
  if (!ev.present && (write || base.present)) return { error: `${write ? '--write-evidence' : '--base-ref'} requires --evidence-file (otherwise nothing is recorded or compared)` };
  return { evidenceFile: ev.value, baseRef: base.value ?? 'origin/main', write };
}

const VALUE_FLAGS = new Set(['--repo', '--check', '--evidence-file', '--base-ref']);
/** The PR number is the first all-digit argument that is NOT the value of a value flag (`--evidence-file 5` is a file named 5, not PR 5). */
export function positionalPr(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    if (VALUE_FLAGS.has(argv[i])) { i += 1; continue; }
    if (/^\d+$/.test(argv[i])) return argv[i];
  }
  return undefined;
}

/** True when this module is the process entry point, also when invoked through a symlink or a relative alias (Node realpaths the module, not argv[1]). */
export function isEntryPoint(metaUrl, argv1) {
  if (!argv1) return false;
  let resolved = argv1;
  try { resolved = realpathSync(argv1); } catch { /* fall back to the literal path */ }
  return metaUrl === pathToFileURL(resolved).href;
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

/** Current candidate values: merge-tree of base ref and head (git >= 2.38). Throws on conflict or old git, which the caller reports as a failure. */
function currentCandidate(headSha, baseRef, prBaseSha, { repo, pr, requiredName }) {
  const baseSha = git(['rev-parse', '--verify', `${baseRef}^{commit}`]);
  const fresh = evaluateBaseFreshness({ localBaseSha: baseSha, prBaseSha });
  if (!fresh.ok) throw new Error(fresh.problems[0]);
  const mergeTreeHash = git(['merge-tree', '--write-tree', baseSha, headSha]).split('\n')[0];
  return { headSha, baseSha, mergeTreeHash, repo, pr: Number(pr), requiredName };
}

function gh(args) {
  return JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
}

// The CLI is an un-awaited async main so the evidence layer (V223_WS_A_reuse.mjs, which imports this file) is loaded lazily and only when --evidence-file is used:
// a plain run, or a copy of this file without the sibling, behaves exactly as W868. A top-level await here would deadlock that import cycle.
async function main() {
  const argv = process.argv.slice(2);
  const opt = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
  const binding = parseBindingArgs(argv);
  if (binding.error) { console.error(`exact-head-gate: usage error: ${binding.error}`); process.exit(2); }
  const pr = positionalPr(argv);
  const repo = opt('--repo', 'mshall/kiorly-clinic');
  const requiredName = opt('--check', 'ci-required');
  if (!pr) { console.error('usage: exact-head-gate.mjs <pr-number> [--repo owner/name] [--check name]'); process.exit(2); }
  const info = gh(['api', `repos/${repo}/pulls/${pr}`]);
  const headSha = info.head.sha;
  const runs = gh(['api', `repos/${repo}/commits/${headSha}/check-runs?per_page=100`]).check_runs;
  const commitObjs = gh(['api', `repos/${repo}/pulls/${pr}/commits?per_page=100`]);
  const commits = commitObjs.map((c) => c.commit.message);
  const headCommitMessage = commitObjs.find((c) => c.sha === headSha)?.commit.message;
  const { ok, problems } = evaluateExactHeadGate({ headSha, checkRuns: runs, requiredName, commitMessages: commits, headCommitMessage });
  if (!ok) { console.error(`exact-head-gate FAILED for ${repo}#${pr} @ ${headSha}: ${problems.join('; ')}`); process.exit(1); }
  // Opt-in candidate binding. --base-ref <ref> (default origin/main) with --evidence-file <path>: compare; --write-evidence: record after the green verdict.
  const evidencePath = binding.evidenceFile;
  if (evidencePath) {
    let verdict;
    let reuse;
    try { reuse = await import('./V223_WS_A_reuse.mjs'); } catch (e) {
      console.error(`exact-head-gate FAILED (candidate binding) for ${repo}#${pr} @ ${headSha}: the evidence module V223_WS_A_reuse.mjs is missing or cannot be loaded next to this script (${String(e.message).split('\n')[0]}); --evidence-file needs it, so the gate fails closed`);
      process.exit(1);
    }
    try {
      const current = currentCandidate(headSha, binding.baseRef, info.base?.sha, { repo, pr, requiredName });
      if (binding.write) {
        // The evidence is the live run THIS invocation fetched with gh above; there is no separate check-runs file an operator could forge.
        const evidence = reuse.evidenceFor({ checkRuns: runs, headSha, requiredName });
        if (!evidence) throw new Error('no completed success check run to record as evidence');
        if (!Number.isInteger(evidence.appId)) throw Object.assign(new Error('the check run carries no GitHub App id; a record without an app id can never pass the compare, so nothing was written'), { plain: true });
        writeFileSync(evidencePath, `${JSON.stringify({ schema: reuse.SCHEMA, ...current, evidenceFor: evidence }, null, 2)}\n`);
        console.log(`exact-head-gate: candidate recorded in ${evidencePath} (base ${current.baseSha.slice(0, 8)}, merge tree ${current.mergeTreeHash.slice(0, 8)})`);
        verdict = { ok: true, problems: [] };
      } else {
        let record;
        try { record = existsSync(evidencePath) ? JSON.parse(readFileSync(evidencePath, 'utf8')) : undefined; } catch { record = undefined; }
        verdict = reuse.evaluateCandidateReuse({ record, current, checkRuns: runs, prBaseSha: info.base?.sha, requiredName });
        if (verdict.ok) console.log(`exact-head-gate: candidate class ${verdict.class} (binds what this tool observed, not what CI tested; the exact-head check above is what gates the merge)`);
      }
    } catch (e) {
      verdict = { ok: false, problems: [e.plain ? String(e.message) : `could not compute the candidate merge tree: ${String(e.message).split('\n')[0]}`] };
    }
    if (!verdict.ok) { console.error(`exact-head-gate FAILED (candidate binding) for ${repo}#${pr} @ ${headSha}: ${verdict.problems.join('; ')}`); process.exit(1); }
  }
  console.log(`exact-head-gate OK: ${requiredName} COMPLETED success on ${headSha} (${repo}#${pr}); merge with --match-head-commit ${headSha}`);
}
if (isEntryPoint(import.meta.url, process.argv[1])) main().catch((e) => { console.error(`exact-head-gate: ${e.message}`); process.exit(1); });
