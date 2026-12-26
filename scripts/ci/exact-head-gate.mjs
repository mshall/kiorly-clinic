#!/usr/bin/env node
// Pre-merge gate (G01 lane L18, S26 "never use skip-ci as acceptance"). A PR may be merged only when the `ci-required` check run for the EXACT head sha is
// COMPLETED with conclusion success. Skipped, neutral, cancelled, pending, missing, or a run for another sha is never acceptance, and a skip token in any
// commit of the PR is reported (a commit pushed with the token has no run, and a green branch tip says nothing about it). CI cannot check a run it skipped,
// so this runs locally before `gh pr merge`:  node scripts/ci/exact-head-gate.mjs <pr-number> [--repo owner/name] [--check ci-required]
// It reads GitHub through `gh` (one PR call, one check-runs call, one commits call) and never merges, comments or changes anything.
import { execFileSync } from 'node:child_process';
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

function gh(args) {
  return JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  const opt = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
  const pr = argv.find((a) => /^\d+$/.test(a));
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
  console.log(`exact-head-gate OK: ${requiredName} COMPLETED success on ${headSha} (${repo}#${pr}); merge with --match-head-commit ${headSha}`);
}
