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

/** `gh api --paginate` prints one JSON array per page, back to back. Parse every top-level value (string-aware); throw on anything else (fail closed). */
export function parseConcatenatedJson(text) {
  const out = []; let i = 0; const n = text.length;
  while (i < n) {
    while (i < n && /\s/.test(text[i])) i++;
    if (i >= n) break;
    if (text[i] !== '[' && text[i] !== '{') throw new Error('unexpected content in paginated JSON');
    let depth = 0, inStr = false, esc = false, j = i;
    for (; j < n; j++) {
      const c = text[j];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true; else if (c === '[' || c === '{') depth++; else if (c === ']' || c === '}') { depth--; if (depth === 0) { j++; break; } }
    }
    if (depth !== 0) throw new Error('truncated paginated JSON');
    out.push(JSON.parse(text.slice(i, j))); i = j;
  }
  return out.flat();
}
/** Paths a PR touches: the new path AND the previous path of a rename (a renamed code file must not look like docs). */
export function pathsFromPrFiles(entries) {
  const paths = [];
  for (const e of entries ?? []) {
    if (typeof e === 'string') { paths.push(e); continue; }
    if (e?.filename) paths.push(String(e.filename));
    if (e?.previous_filename) paths.push(String(e.previous_filename));
  }
  return paths;
}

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

const norm = (v) => String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const workerOf = (id) => /(?:^|-)(w\d+)(?:-|$)/.exec(id)?.[1] ?? null;
const familyOf = (id) => id.split('-')[0];

/** Author identities from a PR branch: `<agent>/<task>` gives the agent, `<family>/<wNNN>-<task>` gives `<family>-<wNNN>` and `<wNNN>`. */
export function authorIdsFromBranch(branch) {
  const [first = '', second = ''] = String(branch).toLowerCase().split('/');
  const w = /^(w\d+)(?:[-_.]|$)/.exec(second)?.[1];
  if (/^w\d+$/.test(first)) return [first];
  return w ? [norm(`${first}-${w}`), w] : [norm(first)].filter(Boolean);
}
/** Author identities from the PR commits API JSON: author and committer names, e-mail local parts, Co-authored-by names. */
export function authorIdsFromCommits(commits) {
  const ids = new Set();
  const add = (v) => { const n = norm(v); if (n) ids.add(n); };
  for (const c of commits ?? []) {
    for (const who of [c?.commit?.author, c?.commit?.committer]) { add(who?.name); add(String(who?.email ?? '').split('@')[0]); }
    add(c?.author?.login);
    for (const m of String(c?.commit?.message ?? '').matchAll(/^co-authored-by:\s*(.+?)\s*(?:<([^>]*)>)?\s*$/gim)) { add(m[1]); add(String(m[2] ?? '').split('@')[0]); }
  }
  return [...ids];
}
/** Canonical repo identity: strip wrapping quotes/backticks, owner and the kiorly-/kiorex- prefix — `mshall/kiorly-x`, `kiorly-x` and `x` are one repo. */
const repoCanon = (v) => String(v ?? '').trim().replace(/^["'`]+|["'`]+$/g, '').toLowerCase().split('/').pop().replace(/^(?:kiorly|kiorex)-/, '');
/** Known repository short names (after the kiorly-/kiorex- prefix is removed). An unknown token keeps the requester as an author (fail closed). */
const KNOWN_REPOS = new Set(['clinic', 'backend-components', 'marketplace', 'workspace', 'provider-services', 'pharmacy', 'provider-sites', 'ui-components', 'lab', 'radiology', 'dental', 'contracts', 'account', 'migration-hub', 'pay-contract']);
/** One repo token: URL form, wrapping brackets/parens/quotes/backticks, trailing punctuation, `.git`, `#<n>` and `@<sha>` are stripped, then canonicalised. */
function repoToken(raw) {
  let v = String(raw ?? '').trim();
  v = v.replace(/^https?:\/\/[^/\s]+\/[^/\s]+\/([^/\s#?]+)(?:[/?#].*)?$/i, '$1');
  v = v.replace(/^[`'"\[(<]+/, '').replace(/[`'"\])>,;.:]+$/, '');
  v = v.replace(/#\d+$/, '').replace(/@[0-9a-f]{6,}$/i, '').replace(/\.git$/i, '');
  return repoCanon(v);
}
/** Repo tokens of `review-repo`: parenthesised labels removed (unless the whole value is parenthesised), split on commas/semicolons/whitespace/plus. */
function repoListOf(v) {
  const raw = String(v ?? '');
  const unlabelled = raw.replace(/\([^)]*\)/g, ' ').trim();
  return (unlabelled || raw).split(/[\s,;+]+/).map(repoToken).filter(Boolean);
}
/** True only when `review-repo` is a clean list of KNOWN repos and none is the merging repo; anything unknown or unparseable keeps the author. */
function repoMismatch(rrRaw, mergingRepo) {
  if (rrRaw === undefined || String(rrRaw).trim() === '' || !mergingRepo) return false;
  const repos = repoListOf(rrRaw);
  if (repos.length === 0 || !repos.every((r) => KNOWN_REPOS.has(r))) return false;
  return !repos.includes(mergingRepo);
}
/**
 * PR numbers of `review-pr`, or null when the whole value is not a clean number list (IR B1 remaining). Allowed decorations: wrapping
 * brackets/parens/quotes/backticks, `PR`/`#` prefixes, `and`/`+`/`,`/`;` separators, a parenthesised label after the numbers, and a
 * trailing `# comment`. A range (`267-270`), `Q-749`, `see Q-749`, `TBD (risk 3)` or `mshall/kiorly-account#148` return null: the requester
 * is kept as an author (fail closed).
 */
function prListOf(v) {
  let s = String(v ?? '').trim();
  s = s.replace(/^[`'"\[(]+/, '').replace(/[`'"\])]+$/, '');
  s = s.replace(/\([^)]*\)/g, ' ').trim();
  if (!s) return null;
  s = s.replace(/#(?![0-9])[\s\S]*$/, ' '); // trailing `# comment` (keep `#269`)
  s = s.replace(/\bpr\b/gi, ' ').replace(/\band\b/gi, ' ');
  if (!/^[0-9\s,;+#]+$/.test(s)) return null;
  const nums = [...s.matchAll(/\d+/g)].map((m) => Number(m[0]));
  return nums.length ? nums : null;
}
/**
 * PR numbers in a subject when `review-pr` is absent: the FIRST `PR <n>` plus references chained to it by `,` / `and` / `+` / `&`
 * (optional parenthesised label and words such as a repo or "Clinic" between them). A later cross-reference after a semicolon or in
 * separate prose is not part of the chain (the measured 0410Z note: `PR 270 (...); slot pending (... PR 269)` names 270 only).
 */
function subjectPrNumbers(subject) {
  const s = String(subject ?? '');
  const first = /\bpr\s*#?(\d+)\b/i.exec(s);
  if (!first) return [];
  const nums = [Number(first[1])];
  let pos = first.index + first[0].length;
  const sep = /^\s*(?:\([^)]*\)\s*)?(?:,|\+|&|\band\b)\s*(?:[A-Za-z][A-Za-z./-]*\s+)*pr\s*#?(\d+)\b/i;
  for (;;) {
    const m = sep.exec(s.slice(pos));
    if (!m) break;
    nums.push(Number(m[1]));
    pos += m[0].length;
  }
  return nums;
}

/**
 * Mailbox author fields: `from` of REQUEST files asking for review of this PR.
 * ORDER 20261230T0432Z + IR B1 (0503Z): `review-pr` is authoritative when the whole value is a clean number list — the requester is an
 * author only when the list includes this PR, and a `review-repo` that is a clean list of known repos must include the merging repo.
 * **Fail closed for authorship:** a requester is dropped only when the fields are clean and point elsewhere; an unparseable
 * `review-pr`/`review-repo`, an unknown repo token, or a `review-repo` when the merging repo is unknown keeps the requester as an
 * author. Decorations (YAML lists, quotes, backticks, `.git`, `#n`, `@sha`, PR URLs, parenthesised labels) are normalised. A REQUEST for
 * another PR whose subject merely mentions this PR is not an author request for this PR. Subject fallback (no `review-pr`): the first
 * `PR <n>` and references chained to it by `,`/`and`/`+`/`&`. Branch and commit authorship exclusion are unchanged.
 */
export function authorIdsFromMailbox(files, pr, repo = '') {
  const mergingRepo = repoCanon(repo);
  const ids = [];
  for (const { text } of files) {
    const fm = parseFrontMatter(text);
    if ((fm.type ?? '').toUpperCase() !== 'REQUEST' || !fm.from) continue;
    const rpRaw = fm['review-pr'];
    const rrRaw = fm['review-repo'];
    if (rpRaw !== undefined && String(rpRaw).trim() !== '') {
      const rps = prListOf(rpRaw);
      if (rps === null) { ids.push(norm(fm.from)); continue; } // unparseable: keep the requester (fail closed)
      if (!rps.includes(Number(pr))) continue; // clean list naming other PR(s) only
      if (repoMismatch(rrRaw, mergingRepo)) continue; // clean list of known repos, none this repo
      ids.push(norm(fm.from));
      continue;
    }
    // review-pr absent: chained subject PRs; a clean review-repo naming only other known repos still excludes the requester.
    if (repoMismatch(rrRaw, mergingRepo)) continue;
    if (subjectPrNumbers(fm.subject ?? '').includes(Number(pr))) ids.push(norm(fm.from));
  }
  return ids;
}
/** Is `reviewer` one of the author identities? Equal ids, same worker token (w604), or a bare family name (kimi, claude) against a family author. */
export function isAuthorIdentity(reviewer, authorIds) {
  const r = norm(reviewer);
  if (!r) return false;
  const rw = workerOf(r);
  return (authorIds ?? []).map(norm).filter(Boolean).some((a) => {
    if (a === r) return true;
    const aw = workerOf(a);
    if (rw && aw) return rw === aw;
    return !rw && familyOf(a) === r;
  });
}

/**
 * Pure review verdict. Only APPROVE records bound to the exact PR number, repo and head sha count. The latest record per session decides for that
 * session. Any session whose latest record on the exact head is not APPROVE blocks the merge. Self-review never counts.
 */
export function evaluateReviews({ records, repo, pr, head, risk, agent, authors = [] }) {
  const problems = [];
  if (!SHA.test(head ?? '')) problems.push('head sha is not a full 40-character lowercase hex sha');
  if (!Number.isInteger(risk) || risk < 1 || risk > 4) problems.push('risk level missing (add a risk-N label or pass --risk N): refusing to guess');
  if (!agent) problems.push('invoking agent unknown');
  if (problems.length) return { ok: false, problems, approvals: [] };
  // W626 (PR 726 Low): review-repo is REQUIRED and must equal the PR's repository; a record without it is evidence for no repository (PR numbers repeat across repos).
  const noRepo = (r) => String(r.repo ?? '').trim() === '';
  const sameRepo = (r) => !noRepo(r) && String(r.repo).trim().toLowerCase() === String(repo ?? '').trim().toLowerCase();
  // Q-119: the missing review-repo only voids approvals; a non-APPROVE record without it still blocks on its review-pr and review-head (fail closed).
  const forPr = records.filter((r) => r.pr === pr && (sameRepo(r) || (noRepo(r) && r.verdict !== 'APPROVE')));
  const onHead = forPr.filter((r) => r.head === head);
  const stale = forPr.filter((r) => r.head !== head && r.verdict === 'APPROVE');
  const blocked = [agent, ...authors];
  // One voice per reviewer IDENTITY (name), however many sessions it opened: the latest record of that reviewer decides.
  const byReviewer = new Map();
  for (const r of onHead.sort((a, b) => a.path.localeCompare(b.path))) {
    if (!r.session || !r.reviewer) { problems.push(`${r.path}: record has no review-session or review-reviewer, ignored as evidence`); continue; }
    byReviewer.set(norm(r.reviewer), r); // filenames start with a UTC stamp, so the last sort position is the latest
  }
  const approvals = [];
  for (const r of byReviewer.values()) {
    if (isAuthorIdentity(r.reviewer, blocked) || isAuthorIdentity(r.session, blocked)) { problems.push(`${r.path}: reviewer ${r.reviewer} is the invoking agent or the PR author (self-review never counts)`); continue; }
    if (r.verdict === 'APPROVE') approvals.push(r);
    else problems.push(`${r.path}: ${r.reviewer} latest verdict on this head is ${r.verdict || '(none)'}, not APPROVE` + (noRepo(r) ? ' (record has no review-repo; a blocking verdict still counts)' : ''));
  }
  const need = requiredReviewCount(risk);
  if (approvals.length < need) {
    problems.push(`risk ${risk} needs ${need} APPROVE record(s) from distinct reviewers (by name, not by session) bound to head ${head.slice(0, 8)}; found ${approvals.length}` +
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

// REQUEST files that can name this PR: subject mentions it, OR the authoritative `review-pr` front matter equals it (ORDER 20261230T0432Z:
// a REQUEST whose review-pr is this PR counts even when the subject does not mention the number; authorIdsFromMailbox then applies the rules).
function readSubjectFiles(root, baseRef, pr) {
  const run = (args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let listed = '';
  try { listed = run(['grep', '-l', '-i', '-E', `^subject:.*pr[[:space:]]*#?${pr}([^0-9]|$)|^review-pr:[[:space:]]*${pr}([^0-9]|$)|^review-pr:.*[^0-9]${pr}([^0-9]|$)`, baseRef, '--', MAILBOX_DIR]); } catch (e) { if (e.status !== 1) throw e; }
  return listed.split('\n').filter(Boolean).map((line) => { const path = line.replace(/^[^:]+:/, ''); return { path, text: run(['show', `${baseRef}:${path}`]) }; });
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
    case 'classify': { // raw `gh api --paginate .../files` JSON (all pages); previous names of renames count too
      const c = classifyPaths(pathsFromPrFiles(parseConcatenatedJson(readFileSync(rest[0], 'utf8'))));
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
    case 'author-ids': { // branch + PR commits JSON + REQUEST mailbox files on the trusted base
      const root = opt('--root'); const pr = Number(opt('--pr'));
      const ids = new Set(authorIdsFromBranch(opt('--branch')));
      for (const id of authorIdsFromCommits(parseConcatenatedJson(readFileSync(opt('--commits'), 'utf8')))) ids.add(id);
      for (const id of authorIdsFromMailbox(readSubjectFiles(root, opt('--base') ?? 'origin/main', pr), pr, opt('--repo') ?? '')) ids.add(id);
      console.log([...ids].join(','));
      return 0;
    }
    case 'reviews': {
      const root = opt('--root'); const pr = Number(opt('--pr'));
      const records = parseVerdictRecords(readVerdictFiles(root, opt('--base') ?? 'origin/main', pr));
      const r = evaluateReviews({ records, repo: opt('--repo'), pr, head: opt('--head'), risk: Number(opt('--risk')), agent: opt('--agent'), authors: (opt('--authors') ?? '').split(',').filter(Boolean) });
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
