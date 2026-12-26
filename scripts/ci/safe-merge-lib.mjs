#!/usr/bin/env node
// W604 (V22.1 item 13): decision logic for scripts/ci/safe-merge.sh. Pure functions first, a small CLI second, so the bash wrapper stays a thin,
// fail-closed orchestrator (set -euo pipefail, no pipes around the gate). Nothing here calls the network or merges anything.
// Verdict records are mailbox ANSWER files on origin/main (V22: "the record must come from the trusted base branch, never from the PR branch").
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { commitsWithSkipToken } from './exact-head-gate.mjs';

const SHA = /^[0-9a-f]{40}$/;
const SAFE_REF = /^[A-Za-z0-9._\/-]{1,200}$/;
export const MAILBOX_DIR = '_docs/agent-mailbox';

/** Docs-only path rule (V22.1 item 13): `_docs/**` and `*.md`. Everything else is code (fail-safe). */
export function isDocsPath(path) {
  return /^_docs\//.test(path) || /\.md$/i.test(path);
}
/** @param {string[]} files */
export function classifyPaths(files) {
  const code = files.filter((f) => !isDocsPath(f));
  return { docsOnly: files.length > 0 && code.length === 0, codePaths: code };
}

/** Risk from labels `risk-3`, `risk:3`, `risk/3`, `risk-level-3`, `risk level 3`. Highest wins. */
export function riskFromLabels(labels) {
  const found = (labels ?? []).map((l) => /^risk(?:[-_: /]?level)?[-_: /]?([1-4])$/i.exec(String(l).trim())?.[1]).filter(Boolean).map(Number);
  return found.length ? Math.max(...found) : null;
}
/** The author never downgrades risk: when both a label and an argument exist the higher one wins. Missing both is null (refuse). */
export function resolveRisk(labelRisk, argRisk) {
  const vals = [labelRisk, argRisk].filter((v) => Number.isInteger(v) && v >= 1 && v <= 4);
  return vals.length ? Math.max(...vals) : null;
}
export function requiredReviewCount(risk) {
  return risk >= 3 ? 2 : 1;
}

/** Simple `key: value` front matter between the first two `---` lines. */
export function parseFrontMatter(text) {
  const lines = String(text).split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return {};
  const out = {};
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') return out;
    const m = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/.exec(lines[i]);
    if (m) out[m[1].toLowerCase()] = m[2];
  }
  return {}; // unterminated front matter is not a record
}

/**
 * @param {{path:string,text:string}[]} files mailbox files read from origin/main
 * Record keys: type: ANSWER, review-repo, review-pr, review-head (40 hex), review-verdict (APPROVE|CHANGES_REQUESTED|REJECT),
 * review-reviewer, review-session, optional review-risk.
 */
export function parseVerdictRecords(files) {
  const records = [];
  for (const { path, text } of files) {
    const fm = parseFrontMatter(text);
    if ((fm.type ?? '').toUpperCase() !== 'ANSWER' || !fm['review-pr']) continue;
    records.push({
      path,
      repo: fm['review-repo'] ?? '',
      pr: Number(fm['review-pr']),
      head: (fm['review-head'] ?? '').toLowerCase(),
      verdict: (fm['review-verdict'] ?? '').toUpperCase(),
      reviewer: (fm['review-reviewer'] ?? '').toLowerCase(),
      session: (fm['review-session'] ?? '').toLowerCase(),
    });
  }
  return records;
}

/** Does `branch` belong to `agent`? Branch convention `<agent>/<task>` or `<family>/<agent>-<task>` (e.g. claude/w604-x). */
export function branchBelongsToAgent(branch, agent) {
  const a = String(agent).toLowerCase().replace(/[^a-z0-9]/g, '\\$&');
  return new RegExp(`(^|/)${a}([-_/.]|$)`).test(String(branch).toLowerCase());
}

/**
 * Pure review verdict. Only APPROVE records bound to the exact PR number, repo and head sha count. The latest record per session decides for that
 * session. Any session whose latest record on the exact head is not APPROVE blocks the merge. Self-review never counts.
 */
export function evaluateReviews({ records, repo, pr, head, risk, agent }) {
  const problems = [];
  if (!SHA.test(head ?? '')) problems.push('head sha is not a full 40-character lowercase hex sha');
  if (!Number.isInteger(risk) || risk < 1 || risk > 4) problems.push('risk level missing (add a risk-N label or pass --risk N): refusing to guess');
  if (!agent) problems.push('invoking agent unknown');
  if (problems.length) return { ok: false, problems, approvals: [] };
  const forPr = records.filter((r) => r.pr === pr && (r.repo === '' || r.repo === repo));
  const onHead = forPr.filter((r) => r.head === head);
  const stale = forPr.filter((r) => r.head !== head && r.verdict === 'APPROVE');
  const bySession = new Map();
  for (const r of onHead.sort((a, b) => a.path.localeCompare(b.path))) {
    if (!r.session || !r.reviewer) { problems.push(`${r.path}: record has no review-session or review-reviewer, ignored as evidence`); continue; }
    bySession.set(r.session, r); // filenames start with a UTC stamp, so the last sort position is the latest
  }
  const approvals = [];
  for (const r of bySession.values()) {
    if (r.reviewer === agent.toLowerCase() || r.session === agent.toLowerCase()) { problems.push(`${r.path}: reviewer ${r.reviewer} is the invoking agent (self-review never counts)`); continue; }
    if (r.verdict === 'APPROVE') approvals.push(r);
    else problems.push(`${r.path}: ${r.reviewer} (${r.session}) latest verdict on this head is ${r.verdict || '(none)'}, not APPROVE`);
  }
  const need = requiredReviewCount(risk);
  if (approvals.length < need) {
    problems.push(`risk ${risk} needs ${need} APPROVE record(s) from distinct reviewer sessions bound to head ${head.slice(0, 8)}; found ${approvals.length}` +
      (stale.length ? ` (${stale.length} approval(s) are for an older head and are void)` : ''));
  }
  return { ok: problems.length === 0, problems, approvals };
}

/** Verdict records on the trusted base ref. Reads with `git grep` + `git show` (never the PR branch, never the working tree). */
function readVerdictFiles(root, baseRef, pr) {
  const run = (args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let listed = '';
  try { listed = run(['grep', '-l', '-E', `^review-pr:[[:space:]]*${pr}[[:space:]]*$`, baseRef, '--', MAILBOX_DIR]); } catch (e) { if (e.status !== 1) throw e; }
  return listed.split('\n').filter(Boolean).map((line) => {
    const path = line.replace(/^[^:]+:/, '');
    return { path, text: run(['show', `${baseRef}:${path}`]) };
  });
}

/** Facts from a `GET repos/{repo}/pulls/{n}` JSON document, as key=value lines (values validated, safe to `read`). */
export function prFacts(json) {
  const sha = String(json?.head?.sha ?? '').toLowerCase();
  const ref = String(json?.head?.ref ?? '');
  const base = String(json?.base?.ref ?? '');
  if (!SHA.test(sha)) throw new Error('PR head sha missing or malformed');
  if (!SAFE_REF.test(ref) || !SAFE_REF.test(base)) throw new Error('PR branch name missing or has unexpected characters');
  return {
    state: String(json.state), draft: json.draft === true ? 'true' : 'false', head: sha, headRef: ref, baseRef: base,
    labels: (json.labels ?? []).map((l) => l.name).join(','),
  };
}

function cli(argv) {
  const [cmd, ...rest] = argv;
  const opt = (n) => { const i = rest.indexOf(n); return i >= 0 ? rest[i + 1] : undefined; };
  switch (cmd) {
    case 'pr-facts': {
      const f = prFacts(JSON.parse(readFileSync(rest[0], 'utf8')));
      for (const [k, v] of Object.entries(f)) console.log(`${k}=${v}`);
      return 0;
    }
    case 'classify': { // paths on stdin file argument, one per line
      const files = readFileSync(rest[0], 'utf8').split('\n').filter(Boolean);
      const c = classifyPaths(files);
      console.log(c.docsOnly ? 'docs' : 'code');
      return 0;
    }
    case 'risk': {
      const labelRisk = riskFromLabels((opt('--labels') ?? '').split(',').filter(Boolean));
      const argRisk = opt('--arg') ? Number(opt('--arg')) : null;
      const r = resolveRisk(labelRisk, argRisk);
      if (r === null) { console.error('safe-merge: no risk level (label risk-N or --risk N, 1-4)'); return 1; }
      console.log(String(r));
      return 0;
    }
    case 'skip-token':
      return commitsWithSkipToken([opt('--text') ?? '']).length ? 1 : 0;
    case 'own-branch':
      return branchBelongsToAgent(opt('--branch'), opt('--agent')) ? 1 : 0;
    case 'reviews': {
      const root = opt('--root'); const pr = Number(opt('--pr'));
      const records = parseVerdictRecords(readVerdictFiles(root, opt('--base') ?? 'origin/main', pr));
      const r = evaluateReviews({ records, repo: opt('--repo'), pr, head: opt('--head'), risk: Number(opt('--risk')), agent: opt('--agent') });
      if (!r.ok) { console.error(`safe-merge REVIEW GATE FAILED for #${pr} @ ${opt('--head')}: ${r.problems.join('; ')}`); return 1; }
      console.log(`reviews OK: ${r.approvals.map((a) => `${a.reviewer}/${a.session}`).join(', ')} approve ${opt('--head')}`);
      return 0;
    }
    default:
      console.error('safe-merge-lib: unknown command'); return 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try { process.exit(cli(process.argv.slice(2))); } catch (e) { console.error(`safe-merge-lib: ${e.message}`); process.exit(2); }
}
