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
/** Founder ruling 31 Dec 2026: ONE qualified independent exact-head review at EVERY risk level (higher risk = deeper review, not more reviewers). */
export function requiredReviewCount(_risk) {
  return 1;
}
/** Operational reviewer pool (founder ruling 31 Dec 2026): claude, deepseek, kimi, cursor and their numbered/named sub-identities. ChatGPT/Codex/OpenAI are never in it. */
export const REVIEWER_FAMILIES = ['claude', 'deepseek', 'kimi', 'cursor'];
const EXCLUDED_REVIEWER_TOKENS = ['chatgpt', 'codex', 'openai', 'gpt'];
export const INDEPENDENCE_LABELS = ['SAME_FAMILY_INDEPENDENT', 'CROSS_FAMILY_INDEPENDENT'];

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

/** Front-matter keys whose repetition is invalid evidence (last wins in the parser): every `review-*` key and `type` (Q-944: a repeated `type` hid a blocking record). */
const guardedKey = (k) => k.startsWith('review-') || k === 'type';
/**
 * One pass over the front matter of a record (fence lines are matched trimmed, so a BOM or trailing blanks do not matter; PR 1089 review 258):
 * repeated guarded keys, every `review-pr` value as a strict number (`prs`) and as every number it mentions (`prRefs`, tolerant: quotes, `PR`,
 * `#`, lists and trailing comments cannot hide a PR), every `type` value, and whether any `review-pr` line exists at all.
 */
function scanRecordKeys(text) {
  const lines = String(text).split(/\r?\n/);
  const seen = new Set(); const dups = new Set(); const prs = []; const prRefs = []; const types = [];
  let hasPr = false;
  if (lines[0]?.trim() !== '---') return { dups: [], prs, prRefs, types, hasPr };
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') break;
    const m = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/.exec(lines[i]);
    if (!m) continue;
    const k = m[1].toLowerCase();
    if (!guardedKey(k)) continue;
    if (k === 'review-pr') { hasPr = true; prs.push(Number(m[2])); for (const d of m[2].matchAll(/\d+/g)) prRefs.push(Number(d[0])); }
    if (k === 'type') types.push(m[2]);
    if (seen.has(k)) dups.add(k); else seen.add(k);
  }
  return { dups: [...dups], prs, prRefs, types, hasPr };
}
/** Duplicate guarded front-matter keys (PR 1089 review; Q-944 adds `type`): the parser is last-wins, so a record with a repeated key is invalid (fail closed). Returns the repeated key names and every review-pr value. */
export function reviewKeyDuplicates(text) {
  const { dups, prs } = scanRecordKeys(text);
  return { dups, prs };
}

const unquote = (v) => String(v ?? '').trim().replace(/^["'`]+|["'`]+$/g, '').trim();
/**
 * @param {{path:string,text:string}[]} files mailbox files read from origin/main
 * Record keys: type: ANSWER, review-repo, review-pr, review-head (40 hex), review-verdict (APPROVE|CHANGES_REQUESTED|REJECT),
 * review-reviewer, review-session, optional review-risk.
 */
export function parseVerdictRecords(files) {
  const records = [];
  for (const { path, text } of files) {
    const fm = parseFrontMatter(text);
    const d = scanRecordKeys(text);
    // Q-944: `type` is read tolerantly (quotes, any of several repeated values) and a record is any file that has a review-pr line AND is an ANSWER,
    // carries a review-verdict key, or repeats a guarded key (so the duplicate check can see it). A verdict-less REQUEST with review-pr is not a record.
    const isAnswer = d.types.some((t) => t.trim().toUpperCase() === 'ANSWER'); // strict: only this form can carry an approval
    const looksAnswer = isAnswer || d.types.some((t) => unquote(t).toUpperCase() === 'ANSWER');
    if (!d.hasPr || !(looksAnswer || 'review-verdict' in fm || d.dups.length)) continue;
    records.push({
      dupKeys: d.dups, prAll: d.prs, prRefs: d.prRefs, isAnswer,
      path,
      repo: fm['review-repo'] ?? '',
      pr: Number(fm['review-pr']),
      head: (fm['review-head'] ?? '').toLowerCase(),
      verdict: (fm['review-verdict'] ?? '').toUpperCase(),
      reviewer: (fm['review-reviewer'] ?? '').toLowerCase(),
      session: (fm['review-session'] ?? '').toLowerCase(),
      independence: (fm['review-independence'] ?? '').toUpperCase(),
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
/** Reviewer family when the identity is in the operational pool (and carries no ChatGPT/Codex/OpenAI token); otherwise null. */
const poolFamily = (id) => {
  const n = norm(id);
  if (!n || n.split('-').some((t) => EXCLUDED_REVIEWER_TOKENS.includes(t))) return null;
  return REVIEWER_FAMILIES.includes(familyOf(n)) ? familyOf(n) : null;
};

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
/** Repo words that qualify a PR reference in a subject (`Clinic PR 945`, `bc PR 211`, `Marketplace PR 685`, `Hub PR 26`). */
const REPO_ALIASES = new Map([
  ['clinic', 'clinic'], ['backend-components', 'backend-components'], ['bc', 'backend-components'], ['marketplace', 'marketplace'], ['mp', 'marketplace'],
  ['hub', 'migration-hub'], ['migration-hub', 'migration-hub'], ['workspace', 'workspace'], ['provider-services', 'provider-services'],
  ['provider-sites', 'provider-sites'], ['pharmacy', 'pharmacy'], ['lab', 'lab'], ['radiology', 'radiology'], ['dental', 'dental'],
  ['contracts', 'contracts'], ['account', 'account'], ['ui-components', 'ui-components'], ['pay-contract', 'pay-contract'],
]);
/** One repo token: URL form, wrapping brackets/parens/quotes/backticks, trailing punctuation, `.git`, `#<n>` and `@<sha>` are stripped. A token
 *  with `/` is known only as `mshall/<repo>` / `kiorex/<repo>` or a GitHub URL (IR B3); anything else is unknown and keeps the author. */
function repoToken(raw) {
  let v = String(raw ?? '').trim();
  const url = /^https?:\/\/[^/\s]+\/[^/\s]+\/([^/\s#?]+)(?:[/?#].*)?$/i.exec(v);
  if (url) return repoCanon(url[1]);
  v = v.replace(/^[`'"\[(<]+/, '').replace(/[`'"\])>,;.:]+$/, '');
  v = v.replace(/#\d+$/, '').replace(/@[0-9a-f]{6,}$/i, '').replace(/\.git$/i, '');
  if (v.includes('/')) {
    const m = /^([^/]+)\/([^/]+)$/.exec(v);
    if (!m || !/^(?:mshall|kiorex)$/i.test(m[1])) return '__unknown__';
    v = m[2];
  }
  return repoCanon(v);
}
/** Repo tokens of `review-repo`: parenthesised labels removed (unless the whole value is parenthesised), split on commas/semicolons/whitespace/plus. */
function repoListOf(v) {
  const raw = String(v ?? '');
  const unlabelled = raw.replace(/\([^)]*\)/g, ' ').trim();
  return (unlabelled || raw).split(/[\s,;+]+/).map(repoToken).filter(Boolean);
}
/**
 * Clean state of `review-repo`: a parenthesised label holding digits or a known repo makes it ambiguous; a token containing `/` is known only
 * as `mshall/<repo>` / `kiorex/<repo>` or a GitHub URL. `clean` is true only for a non-empty list of KNOWN repos.
 */
function repoState(rrRaw, mergingRepo) {
  if (rrRaw === undefined || String(rrRaw).trim() === '') return { present: false, clean: false, merging: false, tokens: [] };
  const raw = String(rrRaw);
  for (const m of raw.matchAll(/\(([^)]*)\)/g)) {
    if (/\d/.test(m[1])) return { present: true, clean: false, merging: false, tokens: [] };
    const words = m[1].toLowerCase().match(/[a-z][a-z0-9-]*/g) ?? [];
    if (words.some((w) => KNOWN_REPOS.has(w) || REPO_ALIASES.has(w) || /kiorly-|kiorex-/.test(w))) return { present: true, clean: false, merging: false, tokens: [] };
  }
  const tokens = repoListOf(raw);
  if (tokens.length === 0 || !tokens.every((t) => KNOWN_REPOS.has(t))) return { present: true, clean: false, merging: false, tokens };
  return { present: true, clean: true, merging: Boolean(mergingRepo) && tokens.includes(mergingRepo), tokens };
}
/**
 * PR numbers of `review-pr`, or null when the value is ambiguous/unparseable (IR B1/B3): a parenthesised label holding digits or a known repo,
 * a `#` not followed by a digit (`270, PR # 269`, `269 # note`), the `1,028` thousands form, a range (`267-270` names only 267 and 270, not 268/269), `Q-749`, `TBD`, or a
 * `mshall/...` path. For an ambiguous value the requester stays an author of a PR only when the raw value or the subject names it. Clean forms allowed: wrapping brackets/parens/quotes/backticks,
 * `PR`/`#` prefixes, `and`/`+`/`,`/`;` separators, a word-only parenthesised label, and `#269`.
 */
function prListOf(v) {
  let s = String(v ?? '').trim();
  s = s.replace(/^[`'"\[(]+/, '').replace(/[`'"\])]+$/, '');
  for (const m of s.matchAll(/\(([^)]*)\)/g)) {
    if (/\d/.test(m[1])) return null;
    const words = m[1].toLowerCase().match(/[a-z][a-z0-9-]*/g) ?? [];
    if (words.some((w) => KNOWN_REPOS.has(w) || REPO_ALIASES.has(w) || /kiorly-|kiorex-/.test(w))) return null;
  }
  s = s.replace(/\([^)]*\)/g, ' ').trim();
  if (!s) return null;
  if (/#(?![0-9])/.test(s)) return null; // `# ` / `#comment` is ambiguous
  if (/\d,\d{3}\b/.test(s)) return null; // `1,028` thousands form
  s = s.replace(/\bpr\b/gi, ' ').replace(/\band\b/gi, ' ');
  if (!/^[0-9\s,;+#]+$/.test(s)) return null;
  const nums = [...s.matchAll(/\d+/g)].map((m) => Number(m[0]));
  return nums.length ? nums : null;
}
/** Replace each matched balanced parenthesised group (nested included) with a non-word placeholder; a stray `(` or `)` stays (IR B3 0543Z). */
function stripBalancedParens(text) {
  const s = String(text ?? '');
  const out = [];
  const stack = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') { stack.push(out.length); out.push('('); continue; }
    if (ch === ')' && stack.length) {
      const at = stack.pop();
      out.length = at; // drop the '(' and everything inside; nested pairs already collapsed
      out.push('\uFFFC'); // placeholder: breaks whitespace-only adjacency for a repo qualifier (IR B2 0609Z)
      continue;
    }
    out.push(ch);
  }
  return out.join('');
}
const NUM_TOKEN = '(\\d{1,3}(?:,\\d{3})+|\\d+)';
const SUBJECT_PR = new RegExp(`\\b(prs?)\\s*#?\\s*${NUM_TOKEN}`, 'gi');
const parseNum = (t) => Number(String(t).replace(/,/g, ''));
/** Readings of a number token: a plain number is itself; a `d,ddd` token yields the joined number AND each comma-separated part (IR B1 0609Z). */
function numReadings(tok) {
  const raw = String(tok);
  if (!raw.includes(',')) return [Number(raw)];
  const out = new Set([Number(raw.replace(/,/g, ''))]);
  for (const part of raw.split(',')) out.add(Number(part));
  return [...out];
}
/**
 * PR references in a subject after removing matched parentheses (placeholders keep the gap): every `PR <n>` / `PRs <n>`, chains
 * `PRs <n> and <m>`, `PRs <n>, <m>, and <k>`, `PRs <n>/<m>`, `PRs #<n> and #<m>`, and a `d,ddd` token's readings. A repo qualifier counts
 * only when the alias is separated from `PR`/`PRs` by WHITESPACE ALONE (`Export results to the lab, PR 269` and `Review dental (new) PR 269`
 * are unqualified — IR B2 0609Z); a bare lowercase English word that is also an alias (`account`, `hub`, `lab`) is unqualified, while a
 * capitalised (`Clinic`, `Marketplace`) or hyphenated (`backend-components`) repo word and `bc`/`mp` qualify (RULING 0624Z item 3). The
 * measured 0410Z note still names 270 only (its `Q-749 PR 269` cross-reference is parenthesised).
 * `allowParens` is the IR 0623Z fallback: used only when there is no `review-pr` and no PR reference OUTSIDE parentheses in the subject.
 */
function subjectPrRefs(subject, allowParens = false) {
  const s = allowParens ? String(subject ?? '') : stripBalancedParens(subject);
  const refs = [];
  const chain = new RegExp(`^\\s*(?:,\\s*(?:and\\b\\s*)?|;|\\/|\\+|&|\\band\\b)\\s*(?:#\\s*)?${NUM_TOKEN}`, 'i');
  SUBJECT_PR.lastIndex = 0;
  let m;
  while ((m = SUBJECT_PR.exec(s))) {
    const before = s.slice(0, m.index);
    const wm = /([A-Za-z][A-Za-z0-9-]*)[ \t]+$/.exec(before);
    const word = wm ? wm[1] : '';
    const lower = word.toLowerCase();
    const canon = repoCanon(lower);
    // RULING 0624Z item 3: a bare lowercase English word (`account`, `hub`, `lab`) is not a repo qualifier; a single-word alias
    // qualifies only when capitalised (`Clinic`, `Marketplace`, `Hub`), plus the conventional short forms `bc`/`mp`; hyphenated repo
    // names (`backend-components`, `ui-components`, `kiorly-clinic`) always qualify. A review-repo naming the merging repo protects the
    // requester anyway. `named` is the repo the word names even when it cannot exclude (IR B1 0644Z: `clinic PR 269` / `kiorly-clinic
    // PR 269` must still override a clean review-repo naming another repo via `explicitMatch`, fail closed).
    const isAlias = REPO_ALIASES.has(canon);
    const qualifies = isAlias && (word !== lower || lower === 'bc' || lower === 'mp' || lower.includes('-'));
    const repo = qualifies ? REPO_ALIASES.get(canon) : null;
    const named = isAlias ? REPO_ALIASES.get(canon) : null;
    for (const n of numReadings(m[2])) refs.push({ n, repo, named });
    if (/^prs$/i.test(m[1])) {
      let rest = s.slice(m.index + m[0].length);
      for (;;) {
        const cm = chain.exec(rest);
        if (!cm) break;
        for (const n of numReadings(cm[1])) refs.push({ n, repo, named });
        rest = rest.slice(cm[0].length);
      }
    }
  }
  return refs;
}

/**
 * Mailbox author fields: `from` of REQUEST files asking for review of this PR.
 * ORDER 20261230T0432Z + IR B1/B2/B3 (0503Z, 0521Z): the author request is the UNION of (a) the clean `review-pr` number list and (b) every
 * `PR <n>` / `PRs <n>` reference (including `and` / `, and` / `/` / `#` chains and both readings of a `d,ddd` token) in the subject after
 * removing balanced parentheses (IR B1/B2; a union can only add authors, the
 * fail-closed direction, and the measured 0410Z note still names 270 only); when `review-pr` is absent/empty and the subject has no PR
 * reference outside parentheses, the parenthesised references are read too (IR B1 0623Z). A subject reference qualified with a repo (`Clinic PR 945`,
 * `Marketplace PR 685`) names that repo only; an unqualified one names the PR when `review-repo` does not cleanly name another known repo.
 * `review-repo` drops on repo only when it is a clean list of known repos and none is the merging repo; parenthesised labels holding digits
 * or a known repo, unknown tokens (including `clinic/backend-components`), a `#` followed by a space, the `1,028` form, `Q-749`, `267-270`
 * and other ambiguous values keep the requester as an author (fail closed). Branch and commit authorship exclusion are unchanged.
 */
export function authorIdsFromMailbox(files, pr, repo = '') {
  const mergingRepo = repoCanon(repo);
  const target = Number(pr);
  const ids = [];
  for (const { text } of files) {
    const fm = parseFrontMatter(text);
    if ((fm.type ?? '').toUpperCase() !== 'REQUEST' || !fm.from) continue;
    const rpRaw = fm['review-pr'];
    const rrRaw = fm['review-repo'];
    const refsOutside = subjectPrRefs(fm.subject ?? '');
    // IR B1 0623Z: when review-pr is absent/empty AND the subject has no PR reference outside parentheses, read the parenthesised
    // references too (a PR named only inside parentheses is then the request's subject). 0410Z has PR 270 outside, so no fallback.
    const rpEmpty = rpRaw === undefined || String(rpRaw).replace(/["'`\s]/g, '') === ''; // absent, empty or only quotes/whitespace
    const refs = (rpEmpty && refsOutside.length === 0) ? subjectPrRefs(fm.subject ?? '', true) : refsOutside;
    const rs = repoState(rrRaw, mergingRepo);
    const mismatch = rs.clean && Boolean(mergingRepo) && !rs.merging;
    const repoMatchesMerging = rs.clean && rs.merging;
    // a mention that NAMES the merging repo (even a lowercase or kiorly-* word that cannot exclude) overrides a review-repo naming another repo
    const explicitMatch = Boolean(mergingRepo) && refs.some((r) => r.n === target && (r.named === mergingRepo || r.repo === mergingRepo));
    // a subject reference counts when unqualified, qualified with this repo, or when a clean review-repo itself names this repo (IR B2)
    const subjectMatch = refs.some((r) => r.n === target && (r.repo === null || r.repo === mergingRepo || repoMatchesMerging));
    if (!rpEmpty) {
      const rps = prListOf(rpRaw);
      if (rps === null) {
        // Ambiguous/unparseable review-pr: keep the requester only when this PR is one of the numbers the raw value names (including a
        // `1,028` thousands form) or the subject names it; an ambiguous note about other PRs does not make its author an author here.
        const raw = String(rpRaw);
        const nums = new Set([...raw.matchAll(/\d+/g)].map((m) => Number(m[0])));
        for (const m of raw.matchAll(/\d{1,3}(?:,\d{3})+/g)) nums.add(parseNum(m[0]));
        if (nums.has(target) || explicitMatch || subjectMatch) ids.push(norm(fm.from));
        continue;
      }
      if (rps.includes(target)) {
        if (mismatch && !explicitMatch) continue;
        ids.push(norm(fm.from)); continue;
      }
      if (explicitMatch || (subjectMatch && !mismatch)) ids.push(norm(fm.from));
      continue;
    }
    if (explicitMatch || (subjectMatch && !mismatch)) ids.push(norm(fm.from));
  }
  return ids;
}
/** Is `reviewer` one of the author identities? Equal ids, same worker token (w604), or a bare family name (kimi, claude) against a family author. */
/** Q-944: `x-2` / `x-b` is the same identity as `x` (a session suffix), in either direction. The shorter id must itself be hyphenated, so a bare family author (`kimi`) does not claim `kimi-2`. */
const SESSION_SUFFIX = /^(?:[a-z]?\d{1,4}|[a-z])$/;
const plusSuffix = (longer, shorter) => shorter.includes('-') && longer.length > shorter.length && longer.startsWith(`${shorter}-`) && SESSION_SUFFIX.test(longer.slice(shorter.length + 1));
export function isAuthorIdentity(reviewer, authorIds) {
  const r = norm(reviewer);
  if (!r) return false;
  const rw = workerOf(r);
  return (authorIds ?? []).map(norm).filter(Boolean).some((a) => {
    if (a === r || plusSuffix(r, a) || plusSuffix(a, r)) return true;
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
  // PR 1089 review: a record with a repeated review-* key is invalid evidence for any PR it names (fail closed, whole gate).
  for (const r of records) {
    if (r.dupKeys?.length && (r.pr === pr || (r.prAll ?? []).includes(pr))) problems.push(`${r.path}: duplicate front-matter key(s) ${r.dupKeys.join(', ')}; the record is invalid (fail closed)`);
  }
  // W626 (PR 726 Low): review-repo is REQUIRED and must equal the PR's repository; a record without it is evidence for no repository (PR numbers repeat across repos).
  const noRepo = (r) => String(r.repo ?? '').trim() === '';
  const sameRepo = (r) => !noRepo(r) && String(r.repo).trim().toLowerCase() === String(repo ?? '').trim().toLowerCase();
  // Q-119: the missing review-repo only voids approvals; a non-APPROVE record without it still blocks on its review-pr and review-head (fail closed).
  // Q-944: a blocking (non-APPROVE) record is read tolerantly (any number the review-pr value mentions, a quoted or ambiguous review-repo, an abbreviated, empty or
  // decorated head); only an APPROVE has to be exact. Reject, never fail open.
  const mergingRepo = repoCanon(repo);
  const blockingRepoOk = (r) => noRepo(r) || !mergingRepo || sameRepo(r) || repoListOf(r.repo).includes(mergingRepo) || ((st) => st.merging || (st.present && !st.clean && st.tokens.length === 0))(repoState(r.repo, mergingRepo));
  const names = (r) => r.pr === pr || (r.verdict !== 'APPROVE' && (r.prRefs ?? []).includes(pr));
  const forPr = records.filter((r) => names(r) && (r.verdict === 'APPROVE' ? sameRepo(r) : blockingRepoOk(r)));
  const headBinding = (r) => {
    if (r.head === head) return 'exact';
    if (r.verdict === 'APPROVE') return 'other';
    const toks = String(r.head ?? '').match(/[0-9a-f]{7,40}/g);
    if (!toks) return 'unknown'; // empty or free text: cannot tell which head it is about, so it blocks
    return toks.some((t) => head.startsWith(t)) ? 'prefix' : 'other';
  };
  const onHead = forPr.filter((r) => (r.verdict !== 'APPROVE' || r.isAnswer !== false) && headBinding(r) !== 'other');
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
    if (r.verdict === 'APPROVE') {
      // Q-943: who committed or edited this record on the trusted base. A record the PR author (or a session of it) committed is a forgery risk and never counts.
      const forged = Array.isArray(r.touchedBy) ? r.touchedBy.filter((id) => isAuthorIdentity(id, authors)) : [];
      if (forged.length) { problems.push(`${r.path}: the record was committed or edited on the trusted base under PR author identity ${forged.join(', ')}; a reviewer record written by the PR author never counts`); continue; }
      const fam = poolFamily(r.reviewer);
      if (!fam) { problems.push(`${r.path}: reviewer ${r.reviewer} is not in the operational reviewer pool (claude, deepseek, kimi, cursor); ChatGPT/Codex/OpenAI and unlisted identities never count`); continue; }
      if (!INDEPENDENCE_LABELS.includes(r.independence)) { problems.push(`${r.path}: review-independence must be SAME_FAMILY_INDEPENDENT or CROSS_FAMILY_INDEPENDENT (found ${r.independence || 'none'}); a different session name alone is not independence`); continue; }
      if (r.independence === 'CROSS_FAMILY_INDEPENDENT' && blocked.some((a) => poolFamily(a) === fam)) { problems.push(`${r.path}: labelled CROSS_FAMILY_INDEPENDENT but reviewer family ${fam} is the author family; the label cannot override identity`); continue; }
      approvals.push(r);
    } else problems.push(`${r.path}: ${r.reviewer} latest verdict on this head is ${r.verdict || '(none)'}, not APPROVE` + (noRepo(r) ? ' (record has no review-repo; a blocking verdict still counts)' : '') + (headBinding(r) === 'exact' ? '' : ` (review-head recorded as "${r.head}": treated as bound to this head, a blocking verdict never fails open)`));
  }
  const need = requiredReviewCount(risk);
  if (approvals.length < need) {
    problems.push(`risk ${risk} needs ${need} APPROVE record(s) from an independent pool reviewer with a review-independence label (one voice per reviewer name, not per session) bound to head ${head.slice(0, 8)}; found ${approvals.length}` +
      (stale.length ? ` (${stale.length} approval(s) are for an older head and are void)` : ''));
  }
  return { ok: problems.length === 0, problems, approvals };
}

/** Blobs `baseRef:<path>` in one `git cat-file --batch` call; a missing blob or a malformed answer throws (exit 2, could not check). */
function readBlobs(root, baseRef, paths) {
  if (!paths.length) return [];
  const out = execFileSync('git', ['-C', root, 'cat-file', '--batch'], { input: paths.map((p) => `${baseRef}:${p}\n`).join(''), maxBuffer: 1024 * 1024 * 1024 });
  const files = []; let pos = 0;
  for (const path of paths) {
    const nl = out.indexOf(10, pos);
    const header = nl < 0 ? '' : out.subarray(pos, nl).toString('utf8');
    const m = /^[0-9a-f]{40,64} blob (\d+)$/.exec(header);
    if (!m) throw new Error(`cannot read ${baseRef}:${path} (${header || 'no answer'})`);
    const size = Number(m[1]);
    files.push({ path, text: out.subarray(nl + 1, nl + 1 + size).toString('utf8') });
    pos = nl + 1 + size + 1;
  }
  return files;
}
/**
 * Verdict records on the trusted base ref (never the PR branch, never the working tree). Q-944: the selector is a SUPERSET filter, every mailbox file that
 * mentions `review-pr` in any case or form; `parseVerdictRecords` and `evaluateReviews` decide, so a decorated `review-pr: "5"`, `Review-PR: 5` or a trailing comment can
 * no longer drop a CHANGES_REQUESTED. Any git failure other than "no match" throws (exit 2).
 */
function readVerdictFiles(root, baseRef) {
  if (!SAFE_REF.test(baseRef)) throw new Error('unsafe base ref');
  const run = (args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  let listed = '';
  try { listed = run(['grep', '-l', '-i', '-F', '-e', 'review-pr', baseRef, '--', MAILBOX_DIR]); } catch (e) { if (e.status !== 1) throw e; }
  return readBlobs(root, baseRef, listed.split('\n').filter(Boolean).map((line) => line.slice(baseRef.length + 1)));
}
/** Q-943: identities (author name, and the e-mail local part unless generic) of EVERY non-merge commit that added or edited `path` on the trusted base. Empty means unknown: throws. */
function touchedByOf(root, baseRef, path) {
  const out = execFileSync('git', ['-C', root, 'log', baseRef, '--no-merges', '--full-history', '--format=%an%x09%ae', '--', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const ids = new Set();
  for (const line of out.split('\n').filter(Boolean)) {
    const [name = '', email = ''] = line.split('\t');
    const local = email.split('@')[0].toLowerCase();
    for (const v of [name, GENERIC_EMAIL_LOCAL.has(local) ? '' : local]) { const n = norm(v); if (n) ids.add(n); }
  }
  if (!ids.size) throw new Error(`cannot tell who committed ${path} on ${baseRef}`);
  return [...ids];
}
const GENERIC_EMAIL_LOCAL = new Set(['noreply', 'no-reply', 'none', 'unknown', 'root']);

// REQUEST files: every REQUEST note on the trusted base is read and `authorIdsFromMailbox` decides (IR B1 0543Z: the old grep missed
// `PRs <n> and <n>`, later chain numbers and `1,028` forms, so a requester could be dropped before the function ever saw the note).
function readSubjectFiles(root, baseRef) {
  const run = (args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let listed = '';
  try { listed = run(['grep', '-l', '-i', '-E', '^type:[[:space:]]*request[[:space:]]*$', baseRef, '--', MAILBOX_DIR]); } catch (e) { if (e.status !== 1) throw e; }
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
      for (const id of authorIdsFromMailbox(readSubjectFiles(root, opt('--base') ?? 'origin/main'), pr, opt('--repo') ?? '')) ids.add(id);
      console.log([...ids].join(','));
      return 0;
    }
    case 'reviews': {
      const root = opt('--root'); const pr = Number(opt('--pr'));
      const base = opt('--base') ?? 'origin/main';
      const records = parseVerdictRecords(readVerdictFiles(root, base));
      for (const r of records) if (r.verdict === 'APPROVE' && r.pr === pr) r.touchedBy = touchedByOf(root, base, r.path);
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
