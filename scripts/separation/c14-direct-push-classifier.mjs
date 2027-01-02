#!/usr/bin/env node
// AH-C2 criterion 14: auditable, content-aware classifier for direct pushes (founder decision AH-C2-C14-WINDOW, 1 Jan 2027).
// LOCAL and READ-ONLY. It never edits ci-gate-inventory.mjs or any declared file, never writes to a repository, never rewrites
// history. Status: BUILT + FIXTURE_TESTED; the real-history run is in the report, not claimed as a C14 result.
//
// Why: the C14 metric `new_direct_code_pushes` (ci-gate-inventory.mjs computeMetrics) counts every commit after the start commit
// with no merged-PR attribution that touches a path the W401 docs-only allowlist (scripts/ci/docs-only/allowlist.mjs) calls code.
// 1946 of the 1968 Clinic entries are counted only because `_docs/agent-queue`, `_docs/separation`, `_docs/governance` and similar
// are not on that allowlist. The allowlist is path-only. This module adds a CONTENT-AWARE three-class view and keeps the original
// number next to it, always.
//
//   A  operational documentation: a NEW mailbox record that carries no consumed machine field, a task-queue update, a progress
//      report. Provably non-executable coordination text.
//   B  governance / security-sensitive documentation: everything else under `_docs/` that is prose (policies, manifests' prose,
//      verifier-input documents, review and approval records, anything in doubt). DEFAULT for docs: A is an explicit narrow
//      allowlist, B is what is left.
//   C  executable or operationally significant: any path outside `_docs/` (except a root-level *.md, which is B), CI workflows,
//      scripts, infra, migrations, config, dependency files, any non-markdown data under `_docs/` that a script or workflow reads,
//      every file under `_docs/separation/` that is not prose, executable/symlink/submodule modes, binary content.
//
// A commit takes the HIGHEST class of its changed paths (old and new path of a rename are both judged; `--no-renames`, first
// parent, exactly as the collector does). Class A may be excluded from the direct-CODE-push metric only by the explicit rule
// below; class B and C are each listed with disposition UNVERIFIED and are NEVER auto-approved here.
//
// Hard refusals (tests prove each): a sensitive doc cannot be class A; wildcard or prefix exemptions are refused; thresholds cannot
// be raised or overridden; the original count is always in the output; git is read through an allowlist of read-only subcommands
// and gh through GET-only / read-only GraphQL, so history cannot be written.
//
// Usage:
//   node c14-direct-push-classifier.mjs --heads heads.json --starts starts.json --git-dirs gitdirs.json
//        [--declared _docs/separation/ah-c2-c14-declared.json] [--current current.json] [--attr-cache dir] [--no-gh]
//        [--dispositions d.json] --out report.json
//   d.json = { "historical": [...], "prospective": [...] } exact-sha dispositions {sha, verifier, evidence, ruling}; a prospective class C is never dispositionable. Absent = every B/C stays UNVERIFIED.
//   heads.json  = the candidate SHAs {clinic, marketplace, provider-services, backend-components} (the prospective baseline binds to them)
//   starts.json = the historical start commits (last commit before 2026-12-26T00:00Z per repo)
//   current.json (optional) = SHAs or refs to evaluate the prospective window up to; default `refs/heads/main` of each git dir.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify as classifyDocs } from '../ci/docs-only/allowlist.mjs';
import { INPUT_PREFIXES, INPUT_EXACT } from './ah-c2-registration-chain.mjs';
import { findInContent } from '../ci/mailbox-secret-scan.mjs';
import { REVIEWER_FAMILIES } from '../ci/safe-merge-lib.mjs';

export const CLASSIFIER_VERSION = 'c14-direct-push-classifier/0.2.0';
export const REPO_KEYS = Object.freeze(['clinic', 'marketplace', 'provider-services', 'backend-components']);
export const GITHUB_REPOS = Object.freeze({ clinic: 'mshall/kiorly-clinic', marketplace: 'mshall/kiorly-marketplace', 'provider-services': 'mshall/kiorly-provider-services', 'backend-components': 'mshall/kiorly-backend-components' });
export const HEX40 = /^[0-9a-f]{40}$/;
export const RANK = Object.freeze({ NONE: 0, A: 1, B: 2, C: 3 });
const rankToClass = ['NONE', 'A', 'B', 'C'];

/** The original (path-only) rule, imported from the canonical W401 classifier, never redefined. */
export const ORIGINAL_RULE = 'ci-gate-inventory.mjs computeMetrics: no merged-PR attribution AND some changed path (old and new) is not docs-only per scripts/ci/docs-only/allowlist.mjs classify() AND sha not in declared acceptedDirectPushes';
export const originalIsCodePath = (p) => classifyDocs([p]).code;

// ---------------------------------------------------------------- rules (digested into the baseline id, so a rule edit cannot go unnoticed)
// Front-matter keys that a CONSUMER reads and acts on (CODE-READ):
//  - scripts/separation/ah-c2-reviews-from-mailbox.mjs buildRecords: type, review-verdict, bound-head, review-head, review-reviewer, from,
//    review-session, criterion, review-repo  -> becomes C4/N7 review evidence for ah-c2-verify.mjs (grants).
//  - scripts/ci/safe-merge-lib.mjs parseVerdictRecords: type ANSWER + review-pr, review-repo, review-head, review-verdict, review-reviewer,
//    review-session, review-independence, review-risk -> the merge gate counts APPROVE records bound to PR and head (grants).
//  - scripts/ci/safe-merge-lib.mjs authorIdsFromMailbox: type REQUEST + from + review-pr / review-repo / subject PR references -> author ids
//    the merge gate excludes from independent review (tightens only).
//  - scripts/kimi-mailbox/lib.mjs classify: task, command, to -> agent task dispatch (routing, no gate or evidence effect).
export const GRANT_KEYS = Object.freeze(['review-verdict', 'bound-head', 'review-head', 'review-pr', 'review-reviewer', 'review-session', 'review-independence', 'review-risk', 'criterion']);
export const MACHINE_KEYS = Object.freeze([...GRANT_KEYS, 'review-repo', 'command']);
export const ROUTING_KEYS = Object.freeze(['from', 'to', 'type', 'task', 'subject', 'note', 'repo', 'cc']);
export const MAILBOX_DIR = '_docs/agent-mailbox/';
export const MAILBOX_NAME = /^\d{8}T\d{4}Z\d?-[A-Za-z0-9._-]+\.md$/;
export const QUEUE_RE = /^_docs\/agent-queue\/(?:[^/]+\/)*[^/]+\.md$/;
export const PROGRESS_RE = /^_docs\/(?:[^/]+\/)*PROGRESS[A-Za-z0-9_.-]*\.md$/;
export const MAX_RECORD_BYTES = 262144;
/** _docs/LLM_HANDOFF.md structural class A (coordinator ruling 1 Jan 2027, tightening only). A commit may add or change in place only rows of
 * the Active-claims table and dated list lines of section 12; everything else (standing rules in sections 0, 0b rules 1-8, 9, any heading,
 * header row, note, request line) stays B. Net growth is capped so a row cannot carry a long prose payload. */
export const HANDOFF_PATH = '_docs/LLM_HANDOFF.md';
export const HANDOFF_MAX_GROWTH_BYTES = 6000;
export const HANDOFF_MAX_BYTES = 4194304;
const HANDOFF_CLAIMS_MARKER = /^\*\*Active claims\b/;
const HANDOFF_LOG_HEADING = /^## 12\. /;
const HANDOFF_LOG_LINE = /^- (?:\d{1,2} [A-Z][a-z]{2,8} 20\d\d|20\d\d-\d\d-\d\d)\b/;
const HANDOFF_ROW = /^\|.*\|\s*$/;
export const MAX_QUEUE_BYTES = 33554432; // WORK_QUEUE.md is a large living table; the 256 KiB mailbox cap would misflag it
export const CODE_EXT_IN_DOCS = /\.(?:mjs|cjs|js|jsx|ts|tsx|sh|bash|zsh|py|rb|sql|prisma|ya?ml|toml|ini|env|tf|tfvars|gradle|swift|kt|java|go|rs|html?|css|plist|lock)$/i;
export const ALWAYS_CODE_RE = /^(?:\.github\/|scripts\/ci\/|\.husky\/|\.claude\/|CODEOWNERS$|\.github\/CODEOWNERS$)/;
/** Registration-only class R (C14 corrective integration, 2 Jan 2027). NOT a fourth threshold class: a direct push keeps its original class
 * (B) and gains an additional `registration` field. R exists because legitimate review and evidence registration are mailbox additions that
 * carry consumed review keys, and every one of them was a class B violation (the window could never reach zero). R is a closed, per-file rule set
 * (registrationFileCheck) plus per-commit rules (registrationOfCommit). It applies to the PROSPECTIVE window only; the historical window is
 * untouched. Every R row is listed one by one in the report and in the evidence notes; it is never dropped. */
export const REGISTRATION_RULE_IDS = Object.freeze(['B_MAILBOX_REVIEW_RECORD', 'B_MAILBOX_AUTHOR_UNION', 'B_MAILBOX_REVIEW_KEYS_UNCONSUMED']);
export const REGISTRATION_SUBJECT = /^docs(?:\([a-z0-9][a-z0-9,._ -]*\))?: \S/;
export const REGISTRATION_MAX_FILES = 5;
export const REGISTRATION_VERDICTS = Object.freeze(['APPROVE', 'CHANGES_REQUESTED', 'REJECT', 'COMMENT']);
export const REGISTRATION_INERT_KEYS = Object.freeze(['review-pr', 'review-repo', 'review-head']);
export const REGISTRATION_RECORD_KEYS = Object.freeze(['review-verdict', 'bound-head', 'review-head', 'review-pr', 'review-reviewer', 'review-session', 'review-independence', 'review-risk', 'criterion', 'review-repo']);
export const EXCLUDED_REVIEWER_TOKENS = Object.freeze(['chatgpt', 'codex', 'openai', 'gpt']);
export const REPO_ALIASES = Object.freeze({ clinic: 'clinic', 'kiorly-clinic': 'clinic', marketplace: 'marketplace', 'kiorly-marketplace': 'marketplace', 'provider-services': 'provider-services', 'kiorly-provider-services': 'provider-services', 'backend-components': 'backend-components', 'kiorly-backend-components': 'backend-components' });
/** Informational labels only (a doc that is not class A is class B whether or not it matches). */
export const GOVERNANCE_PREFIXES = Object.freeze(['_docs/governance/', '_docs/architecture-hardening/', '_docs/ip-governance/', '_docs/launch-gates/', '_docs/release-rollback/', '_docs/service-separation/', '_docs/runbooks/', '_docs/v22/', '_docs/agent-access/', '_docs/founder-approvals/']);

/** Frozen, immutable. Prospective thresholds are zero for B and C and cannot be passed in. */
export const THRESHOLDS = Object.freeze({ prospective: Object.freeze({ B: 0, C: 0 }), historical: Object.freeze({ B: 0, C: 0 }) });

export const RULES_DESCRIPTOR = Object.freeze({
  version: CLASSIFIER_VERSION,
  grantKeys: GRANT_KEYS, machineKeys: MACHINE_KEYS, routingKeys: ROUTING_KEYS,
  mailboxName: MAILBOX_NAME.source, queue: QUEUE_RE.source, progress: PROGRESS_RE.source, maxRecordBytes: MAX_RECORD_BYTES, maxQueueBytes: MAX_QUEUE_BYTES,
  codeExtInDocs: CODE_EXT_IN_DOCS.source, alwaysCode: ALWAYS_CODE_RE.source,
  verifierInputPrefixes: INPUT_PREFIXES, verifierInputExact: INPUT_EXACT,
  registration: { ids: REGISTRATION_RULE_IDS, subject: REGISTRATION_SUBJECT.source, maxFiles: REGISTRATION_MAX_FILES, inertKeys: REGISTRATION_INERT_KEYS, recordKeys: REGISTRATION_RECORD_KEYS, excludedReviewerTokens: EXCLUDED_REVIEWER_TOKENS, reviewerFamilies: REVIEWER_FAMILIES, repoAliases: REPO_ALIASES,
    window: 'prospective only; the historical window is never reclassified',
    rule: 'commit: one parent, docs subject, at most 5 files, every change is class A or an R-eligible mailbox add (B_MAILBOX_REVIEW_RECORD, _AUTHOR_UNION, _REVIEW_KEYS_UNCONSUMED); file: status A, modes 000000 to 100644, mailbox name, UTF-8 text without shebang, closed front matter without a repeated key, no command key, no secret-like content, from and filename from-token equal and in the operational reviewer pool, verdict records also need a verdict of APPROVE, CHANGES_REQUESTED, REJECT or COMMENT and review-reviewer in the pool, a 40-hex review-head that is the named repo candidate or an existing commit associated with a numeric review-pr (never a bare local object; not another repo candidate) and a bound-head equal to it, inert records only the keys review-pr, review-repo, review-head; reported separately, never a violation, never dropped' },
  precedence: 'C > B > A; A is a narrow allowlist, docs default to B, non-docs default to C, root *.md is B',
  frontMatterScan: 'to closing --- with no line cap; unclosed block stays B (B_MAILBOX_FRONTMATTER_UNREADABLE); one pair of surrounding quotes stripped from values',
  thresholds: THRESHOLDS,
  handoffStructural: { path: HANDOFF_PATH, maxGrowthBytes: HANDOFF_MAX_GROWTH_BYTES, maxBytes: HANDOFF_MAX_BYTES, claimsMarker: HANDOFF_CLAIMS_MARKER.source, logHeading: HANDOFF_LOG_HEADING.source, logLine: HANDOFF_LOG_LINE.source, row: HANDOFF_ROW.source, rule: 'status M, modes 100644; only claims-table data rows (header and separator protected) and section 12 dated lines may be added or changed in place; every other line byte-identical and in order; no deletion without replacement; growth cap; no secret-like added line' },
});
const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const RULES_DIGEST = sha256(stable(RULES_DESCRIPTOR));

export class ClassifierRefusal extends Error { constructor(msg) { super(msg); this.name = 'ClassifierRefusal'; } }

// ---------------------------------------------------------------- read-only runners
const GIT_READ = new Set(['rev-list', 'log', 'diff-tree', 'cat-file', 'rev-parse', 'ls-tree', 'merge-base', 'for-each-ref', 'show', 'cat-file']);
const GIT_DENY_ARG = /^(?:--output(?:=|$)|-c$|--exec-path|--git-dir|--work-tree|-o$|--ext-diff|--textconv)/;
/** git through an allowlist of read-only subcommands; anything that could write or run a helper is refused. */
export function makeGit(gitDir, exec = execFileSync) {
  return (args, { input } = {}) => {
    const sub = args[0];
    if (!GIT_READ.has(sub)) throw new ClassifierRefusal(`git ${String(sub)} is not a read-only subcommand allowed here`);
    for (const a of args.slice(1)) if (GIT_DENY_ARG.test(a)) throw new ClassifierRefusal(`git argument ${a} refused`);
    try {
      return exec('git', ['--no-pager', '-c', 'core.quotepath=off', `--git-dir=${gitDir}`, ...args], { maxBuffer: 1 << 30, input, env: { PATH: process.env.PATH, HOME: process.env.HOME, GIT_NO_REPLACE_OBJECTS: '1', GIT_CONFIG_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0' }, timeout: 120000 });
    } catch (e) {
      if (e && e.code === 'ENOBUFS') throw new ClassifierRefusal(`git ${args.slice(0, 3).join(' ')} (${gitDir}): output exceeded the spawn maxBuffer; the call must be split into smaller batches`);
      throw e;
    }
  };
}
/** Refuse a clone the collector (ci-gate-inventory.mjs localGitPaths) also refuses: shallow, info/grafts, refs/replace/*. A graft or a cut
 * parent would silently rewrite first-parent diffs. Throws ClassifierRefusal. */
export function refuseUnsafeClone(git, gitDir) {
  const txt = (x) => (Buffer.isBuffer(x) ? x.toString('utf8') : String(x));
  let shallow;
  try { shallow = txt(git(['rev-parse', '--is-shallow-repository'])).trim(); } catch (e) { throw new ClassifierRefusal(`${gitDir}: not a usable git repository (${String(e.message).split('\n')[0]})`); }
  if (shallow !== 'false') throw new ClassifierRefusal(`${gitDir}: shallow or unreadable clone refused (a cut parent would read as a root commit)`);
  let replaced;
  try { replaced = txt(git(['for-each-ref', '--count=1', '--format=%(refname)', 'refs/replace/'])).trim(); } catch (e) { throw new ClassifierRefusal(`${gitDir}: could not check replace refs (${String(e.message).split('\n')[0]})`); }
  if (replaced !== '') throw new ClassifierRefusal(`${gitDir}: refs/replace/* present, refused (it rewrites objects)`);
  let grafts;
  try { grafts = txt(git(['rev-parse', '--git-path', 'info/grafts'])).trim(); } catch (e) { throw new ClassifierRefusal(`${gitDir}: could not check info/grafts (${String(e.message).split('\n')[0]})`); }
  if (grafts && (existsSync(resolve(gitDir, grafts)) || existsSync(resolve(grafts)))) throw new ClassifierRefusal(`${gitDir}: info/grafts present, refused (it rewrites parents)`);
}

/** gh: REST GET of repos/... or a read-only GraphQL `query`. Everything else is refused. */
export function makeGh(exec = execFileSync) {
  return (args) => {
    if (args[0] !== 'api') throw new ClassifierRefusal('gh: only `gh api` is allowed');
    const rest = args.slice(1);
    if (rest[0] === 'graphql') {
      const q = rest.find((a) => a.startsWith('query='));
      if (rest.length !== 3 || rest[1] !== '-f' || !q || !/^query=\s*query\b/.test(q) || /\bmutation\b|\bsubscription\b/i.test(q)) throw new ClassifierRefusal('gh: only a read-only GraphQL query is allowed');
    } else {
      if (!/^repos\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\//.test(rest[0] ?? '') && rest[0] !== 'rate_limit') throw new ClassifierRefusal('gh: only repos/<owner>/<repo>/... GET reads allowed');
      if (rest.some((a) => /^(?:-X|--method|-f|-F|--field|--raw-field|--input)$/.test(a) || /^--method=/.test(a))) throw new ClassifierRefusal('gh: write flags refused (GET only)');
    }
    return exec('gh', args, { maxBuffer: 1 << 28, env: process.env, timeout: 120000 }).toString();
  };
}

// ---------------------------------------------------------------- content-aware classification
/** Keys of the FIRST front-matter block, lowercased, read to its closing `---` with NO line cap (every consumer reads the whole block; the
 * caller bounds the size with MAX_RECORD_BYTES). An unterminated block is read to the end of the text (conservative); the consumers do not
 * treat it as a record, but the caller keeps it B. Values have one pair of surrounding quotes stripped, as ah-c2-reviews-from-mailbox does. */
export function frontMatter(text) {
  const lines = String(text).split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return { present: false, keys: new Set(), values: {} };
  const keys = new Set(); const values = {}; const dups = new Set();
  let closed = false;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') { closed = true; break; }
    const m = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/.exec(lines[i]);
    if (m) { if (keys.has(m[1].toLowerCase())) dups.add(m[1].toLowerCase()); keys.add(m[1].toLowerCase()); values[m[1].toLowerCase()] = m[2].replace(/^(["'`])(.*)\1$/, '$2').trim(); }
  }
  return { present: true, closed, keys, values, dups };
}
const PR_REF = /\b(?:PR|MP|BC|pull)\s*#?\d+\b|#\d+\b/i;

function textOf(content, max = MAX_RECORD_BYTES) {
  if (content === null || content === undefined) return { ok: false, why: 'content unavailable' };
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
  if (buf.includes(0)) return { ok: false, binary: true, why: 'NUL byte (binary)' };
  if (buf.length > max) return { ok: false, why: `larger than ${max} bytes` };
  const text = buf.toString('utf8');
  if (text.includes('\uFFFD')) return { ok: false, why: 'not valid UTF-8' };
  return { ok: true, text };
}

const hit = (cls, rule, why) => ({ cls, rule, why });

function classifyMailboxAdd(path, content) {
  const base = path.slice(MAILBOX_DIR.length);
  if (base.includes('/') || !MAILBOX_NAME.test(base)) return hit('B', 'B_MAILBOX_NONCONFORMING', 'file name or location does not match the mailbox record convention');
  const t = textOf(content);
  if (!t.ok) return t.binary ? hit('C', 'C_BINARY', t.why) : hit('B', 'B_MAILBOX_NONCONFORMING', t.why);
  const fm = frontMatter(t.text);
  const type = (fm.values.type ?? '').toUpperCase();
  const grant = [...fm.keys].filter((k) => GRANT_KEYS.includes(k));
  // CONSUMED as a record: ah-c2-reviews-from-mailbox.buildRecords and safe-merge-lib.parseVerdictRecords both need type ANSWER AND review-verdict.
  if (type === 'ANSWER' && fm.keys.has('review-verdict')) return hit('B', 'B_MAILBOX_REVIEW_RECORD', 'ANSWER with review-verdict: a review/approval/evidence record read by the verifier and the merge gate');
  if (type === 'REQUEST' && fm.values.from && (fm.keys.has('review-pr') || PR_REF.test(fm.values.subject ?? ''))) return hit('B', 'B_MAILBOX_AUTHOR_UNION', 'REQUEST naming a PR feeds safe-merge authorIdsFromMailbox (tightens independence only; a ruling could treat it as A, this module does not)');
  if (fm.keys.has('command')) return hit('B', 'B_MAILBOX_MACHINE_FIELD', 'command is consumed by scripts/kimi-mailbox/lib.mjs as an agent steering command');
  if (grant.length || fm.keys.has('review-repo')) return hit('B', 'B_MAILBOX_REVIEW_KEYS_UNCONSUMED', `carries review-record key(s) ${[...grant, ...(fm.keys.has('review-repo') ? ['review-repo'] : [])].join(',')} but is not a consumed record today (not ANSWER with review-verdict); kept B so a consumer change cannot turn it into a grant unnoticed`);
  const sec = findInContent(path, t.text);
  if (sec.length) return hit('B', 'B_MAILBOX_SECRET_LIKE', `secret-like content (${sec.map((h) => h.rule).join(',')}); security-sensitive until reviewed`);
  if (fm.present && !fm.closed) return hit('B', 'B_MAILBOX_FRONTMATTER_UNREADABLE', 'front matter opens with --- but is never closed, so no consumer can be shown to ignore it (fail closed)');
  return hit('A', 'A_MAILBOX_ROUTING_ONLY', 'new mailbox record, no consumed grant or machine field');
}

/** Referenced `_docs/...` tokens of scripts and workflows. `consumed(path)` is true when a token equals the path or is a directory prefix of it. */
export function buildDocRefs(texts) {
  const tokens = new Set();
  const re = /_docs\/[A-Za-z0-9_./*{}@-]+/g;
  for (const t of texts) for (const m of String(t).matchAll(re)) {
    let tok = m[0].replace(/[*{}@].*$/, '').replace(/[.,]+$/, '');
    if (tok.split('/').filter(Boolean).length < 2) continue; // a bare `_docs` or `_docs/` would swallow everything
    tokens.add(tok);
  }
  const list = [...tokens];
  return { tokens: list, consumed: (p) => list.some((t) => p === t || p.startsWith(t.endsWith('/') ? t : `${t}/`)) };
}

/** Tag each line: edit=true for an EDITABLE line (claims-table data row, or dated section 12 log line), false for a protected line. */
function handoffLineTags(text) {
  let mode = 'none'; let tableLine = 0;
  return String(text).split('\n').map((l) => {
    if (/^#{1,6} /.test(l)) { mode = HANDOFF_LOG_HEADING.test(l) ? 'log' : 'none'; return { l, edit: false }; }
    if (HANDOFF_CLAIMS_MARKER.test(l)) { mode = 'claims'; tableLine = 0; return { l, edit: false }; }
    if (mode === 'claims' && /^\*\*[^*]/.test(l)) { mode = 'none'; return { l, edit: false }; }
    if (mode === 'claims' && HANDOFF_ROW.test(l)) { tableLine += 1; return { l, edit: tableLine > 2 }; }
    if (mode === 'log' && HANDOFF_LOG_LINE.test(l)) return { l, edit: true };
    return { l, edit: false };
  });
}
/** Pure. true only when newText differs from oldText solely by added or in-place changed EDITABLE lines (see HANDOFF_PATH). Every protected
 * line (standing rules, headings, table header and separator, notes, requests, all other sections) must be byte-identical and in order. */
export function handoffStructuralChange(oldText, newText) {
  if (typeof oldText !== 'string' || typeof newText !== 'string' || oldText === newText) return false;
  const grow = Buffer.byteLength(newText) - Buffer.byteLength(oldText);
  if (Buffer.byteLength(newText) > HANDOFF_MAX_BYTES || grow > HANDOFF_MAX_GROWTH_BYTES) return false;
  const o = handoffLineTags(oldText); const n = handoffLineTags(newText);
  const po = o.filter((x) => !x.edit).map((x) => x.l); const pn = n.filter((x) => !x.edit).map((x) => x.l);
  if (po.length !== pn.length || po.some((l, i) => l !== pn[i])) return false;
  const tally = (a) => { const m = new Map(); for (const x of a) if (x.edit) m.set(x.l, (m.get(x.l) ?? 0) + 1); return m; };
  const mo = tally(o); const mn = tally(n);
  let removed = 0; const addedLines = [];
  for (const [k, c] of mo) removed += Math.max(0, c - (mn.get(k) ?? 0));
  for (const [k, c] of mn) for (let i = 0; i < Math.max(0, c - (mo.get(k) ?? 0)); i++) addedLines.push(k);
  if (addedLines.length === 0 || removed > addedLines.length) return false; // nothing structural added, or a line deleted without a replacement
  if (findInContent(HANDOFF_PATH, addedLines.join('\n')).length) return false;
  return true;
}

/** One changed path. ch = { path, status: A|M|D|T, oldMode, newMode, content? (Buffer|string|null for the new blob) }, ctx = { docRefs? }. Returns { cls, rule, why, all }. */
export function classifyChange(ch, ctx = {}) {
  const hits = [];
  const { path, status } = ch;
  if (typeof path !== 'string' || path === '') return { cls: 'C', rule: 'C_UNREADABLE_PATH', why: 'empty path', all: [hit('C', 'C_UNREADABLE_PATH', 'empty path')] };
  if (path.includes('\uFFFD')) hits.push(hit('C', 'C_UNREADABLE_PATH', 'path is not valid UTF-8'));
  for (const m of [ch.oldMode, ch.newMode]) {
    if (m === '120000') hits.push(hit('C', 'C_SYMLINK', 'symlink'));
    else if (m === '160000') hits.push(hit('C', 'C_SUBMODULE', 'submodule'));
  }
  if (ch.newMode === '100755') hits.push(hit('C', 'C_MODE_EXEC', 'executable bit'));
  if (!path.startsWith('_docs/')) {
    if (ALWAYS_CODE_RE.test(path)) hits.push(hit('C', 'C_ALWAYS_CODE', 'workflow, CI script, hook, agent config or code owners'));
    else if (/\.md$/i.test(path) && !path.includes('/')) hits.push(hit('B', 'B_ROOT_MARKDOWN', 'root-level markdown (README, AGENTS, CLAUDE...) is documentation but may steer agents and reviewers'));
    else hits.push(hit('C', 'C_NON_DOCS_PATH', 'outside _docs/: application code, config, infra, migration, dependency or other executable material'));
  } else {
    const verifierInput = INPUT_EXACT.includes(path) || INPUT_PREFIXES.some((p) => path.startsWith(p));
    const isMd = /\.md$/i.test(path);
    if (CODE_EXT_IN_DOCS.test(path)) hits.push(hit('C', 'C_EXECUTABLE_IN_DOCS', 'script, workflow-like, config or markup file under _docs/'));
    if (verifierInput) hits.push(isMd ? hit('B', 'B_VERIFIER_INPUT_DOC', 'under _docs/separation (verifier input set, ah-c2-registration-chain INPUT_PREFIXES): bound to heads and freeze') : hit('C', 'C_VERIFIER_INPUT_DATA', 'non-prose file in the verifier input set'));
    if (!isMd) {
      const consumed = ctx.docRefs?.consumed?.(path) ?? null;
      if (consumed === null) hits.push(hit('B', 'B_DOC_DATA_UNKNOWN_CONSUMER', 'non-markdown data under _docs/ and no consumer scan supplied (fail closed)'));
      else hits.push(consumed ? hit('C', 'C_DOCS_DATA_CONSUMED', 'non-markdown data under _docs/ referenced by a script or workflow') : hit('B', 'B_DOC_DATA_UNCONSUMED', 'non-markdown data under _docs/ with no literal consumer found (dynamic paths cannot be excluded)'));
    } else if (!verifierInput) {
      if (path.startsWith(MAILBOX_DIR)) {
        if (status === 'A') hits.push(classifyMailboxAdd(path, ch.content));
        else hits.push(hit('B', 'B_MAILBOX_MUTATION', `mailbox record ${status === 'D' ? 'deleted' : 'modified'} after creation (evidence integrity; additions only)`));
      } else if ((QUEUE_RE.test(path) || PROGRESS_RE.test(path)) && (status === 'A' || status === 'M')) {
        const t = textOf(ch.content, MAX_QUEUE_BYTES);
        const wired = ctx.docRefs?.workflowConsumed?.(path) ?? false;
        if (!t.ok) hits.push(t.binary ? hit('C', 'C_BINARY', t.why) : hit('B', 'B_QUEUE_NONCONFORMING', t.why));
        else if (wired) hits.push(hit('B', 'B_WIRED_INTO_WORKFLOW', 'a workflow references this record'));
        else hits.push(hit('A', QUEUE_RE.test(path) ? 'A_AGENT_QUEUE_RECORD' : 'A_PROGRESS_REPORT', 'task-queue or progress record; consumers are advisory lint/index scripts that no workflow runs'));
      } else if (QUEUE_RE.test(path) || PROGRESS_RE.test(path)) hits.push(hit('B', 'B_QUEUE_DELETED', 'queue or progress record deleted or retyped'));
      else if (path === HANDOFF_PATH && status === 'M' && ch.oldMode === '100644' && ch.newMode === '100644' && ch.oldContent != null && ch.content != null
        && handoffStructuralChange(String(ch.oldContent), String(ch.content))) hits.push(hit('A', 'A_HANDOFF_STRUCTURAL', 'LLM_HANDOFF: only claims-table rows or dated section 12 log lines added or changed in place; standing rules untouched'));
      else hits.push(hit('B', GOVERNANCE_PREFIXES.some((p) => path.startsWith(p)) ? 'B_GOVERNANCE_DOC' : 'B_DOC_DEFAULT', 'documentation not on the explicit class A list'));
    }
  }
  if (!hits.length) hits.push(hit('C', 'C_UNCLASSIFIED', 'no rule matched (fail closed)'));
  const top = hits.reduce((a, b) => (RANK[b.cls] > RANK[a.cls] ? b : a));
  return { cls: top.cls, rule: top.rule, why: top.why, all: hits };
}

/** A commit takes the highest class of its changes. No changes -> NONE (empty diff, not counted by the original rule either). */
export function classifyCommit(changes, ctx = {}) {
  if (!changes.length) return { cls: 'NONE', rules: [], perFile: [] };
  const perFile = changes.map((c) => ({ path: c.path, status: c.status, ...pick(classifyChange(c, ctx), ['cls', 'rule', 'why']) }));
  const top = perFile.reduce((a, b) => (RANK[b.cls] > RANK[a.cls] ? b : a));
  return { cls: top.cls, rules: [...new Set(perFile.map((f) => f.rule))].sort(), topRule: top.rule, topPath: top.path, perFile };
}
const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));

// ---------------------------------------------------------------- registration-only class R (prospective window, additional field)
const normId = (v) => String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** Reviewer pool family, the same rule as scripts/ci/safe-merge-lib.mjs poolFamily (which is not exported; a parity test pins both). */
export function poolFamily(id) {
  const n = normId(id);
  if (!n || n.split('-').some((t) => EXCLUDED_REVIEWER_TOKENS.includes(t))) return null;
  const fam = n.split('-')[0];
  return REVIEWER_FAMILIES.includes(fam) ? fam : null;
}
/** `review-repo` value -> { keys, unknown } over the four repos; a comma or space list is allowed; `mshall/` prefix allowed. */
export function repoKeysOf(value) {
  const parts = String(value ?? '').split(/[,\s]+/).map((x) => x.trim().toLowerCase().replace(/^mshall\//, '')).filter(Boolean);
  const keys = []; const unknown = [];
  for (const x of parts) { const k = REPO_ALIASES[x]; if (k) { if (!keys.includes(k)) keys.push(k); } else unknown.push(x); }
  return { keys, unknown };
}
const PR_LIST = /^(?:none|\d{1,6}(?:\s*,\s*\d{1,6})*)$/;

/** One R-eligible mailbox add. ch = classifyChange input, rule = its class B rule, reg = { heads, resolveHead(repoKey, sha, pr) -> { ok, via } }.
 * Returns { ok, reasons: [code...], info }. Pure apart from resolveHead. */
export function registrationFileCheck(ch, rule, reg = {}) {
  const reasons = []; const no = (c) => { reasons.push(c); };
  const info = { path: ch.path, rule };
  if (!REGISTRATION_RULE_IDS.includes(rule)) no('R_RULE_NOT_ELIGIBLE');
  if (ch.status !== 'A' || ch.oldMode !== '000000' || ch.newMode !== '100644') no('R_NOT_PLAIN_ADD');
  if (!ch.path.startsWith(MAILBOX_DIR) || ch.path.slice(MAILBOX_DIR.length).includes('/') || !MAILBOX_NAME.test(ch.path.slice(MAILBOX_DIR.length))) no('R_NAME');
  const t = textOf(ch.content);
  if (!t.ok) { no('R_CONTENT_UNREADABLE'); return { ok: false, reasons, info }; }
  if (t.text.startsWith('#!')) no('R_SHEBANG');
  const fm = frontMatter(t.text);
  if (!fm.present || !fm.closed) { no('R_FRONTMATTER'); return { ok: false, reasons, info }; }
  if (fm.keys.has('command')) no('R_COMMAND_KEY');
  if (fm.dups.size) no('R_DUPLICATE_KEY');
  if (findInContent(ch.path, t.text).length) no('R_SECRET_LIKE');
  const v = fm.values; const type = (v.type ?? '').toUpperCase();
  const from = v.from ?? ''; info.from = from;
  if (!poolFamily(from)) no('R_FROM_NOT_IN_POOL');
  const rest = ch.path.slice(MAILBOX_DIR.length).replace(/^\d{8}T\d{4}Z\d?-/, '').toLowerCase();
  if (!from || !rest.startsWith(`${from.toLowerCase()}-to-`)) no('R_FROM_NAME_MISMATCH');
  const grant = [...fm.keys].filter((k) => REGISTRATION_RECORD_KEYS.includes(k));
  const repos = repoKeysOf(v['review-repo']);
  const head = v['review-head'] ?? '';
  const needHead = rule === 'B_MAILBOX_REVIEW_RECORD' || rule === 'B_MAILBOX_AUTHOR_UNION';
  if (rule === 'B_MAILBOX_REVIEW_RECORD') {
    if (type !== 'ANSWER' || !v['review-verdict']) no('R_NOT_A_VERDICT_RECORD');
    if (v['review-verdict'] && !REGISTRATION_VERDICTS.includes(v['review-verdict'].toUpperCase())) no('R_VERDICT_VALUE');
    info.reviewer = v['review-reviewer'] ?? '';
    if (!poolFamily(info.reviewer)) no('R_REVIEWER_NOT_IN_POOL');
    if (v['bound-head'] !== undefined && v['bound-head'].toLowerCase() !== head.toLowerCase()) no('R_BOUND_HEAD_DIFFERS');
    if (v.criterion !== undefined && !/^\d{1,2}$/.test(v.criterion)) no('R_CRITERION');
  } else if (rule === 'B_MAILBOX_AUTHOR_UNION') {
    if (type !== 'REQUEST') no('R_NOT_A_REQUEST');
    for (const k of grant) if (!REGISTRATION_INERT_KEYS.includes(k)) no(`R_KEY_${k.toUpperCase().replace(/-/g, '_')}`);
  } else {
    if (fm.keys.has('review-verdict')) no('R_UNCONSUMED_HAS_VERDICT');
    for (const k of grant) if (!REGISTRATION_INERT_KEYS.includes(k)) no(`R_KEY_${k.toUpperCase().replace(/-/g, '_')}`);
  }
  if (fm.keys.has('review-pr') && !PR_LIST.test(v['review-pr'] ?? '')) no('R_REVIEW_PR_VALUE');
  if (needHead || fm.keys.has('review-head')) {
    if (!HEX40.test(head)) no('R_HEAD_NOT_40HEX');
    if (!repos.keys.length || repos.unknown.length) no('R_REPO_UNKNOWN');
    if (HEX40.test(head) && repos.keys.length && !repos.unknown.length) {
      info.head = head; info.repos = repos.keys;
      const otherCand = Object.keys(reg.heads ?? {}).filter((k) => reg.heads[k] === head && !repos.keys.includes(k));
      if (otherCand.length) no('R_HEAD_IS_OTHER_REPO_CANDIDATE');
      else {
        const pr = /^\d/.test(v['review-pr'] ?? '') ? v['review-pr'].split(',')[0].trim() : null;
        const res = typeof reg.resolveHead === 'function' ? repos.keys.map((k) => ({ k, r: reg.resolveHead(k, head, pr) })).find((x) => x.r?.ok) : null;
        if (!res) no('R_HEAD_UNRESOLVED'); else info.via = `${res.k}:${res.r.via}`;
      }
    }
  }
  return { ok: reasons.length === 0, reasons, info };
}

/** Commit-level R decision. commit = { parentCount, subject }; changes = classifyCommit inputs (with content), perFile = classifyCommit(...).perFile. Only a commit whose every change
 * is class A or an R-eligible mailbox add can be R. Returns { ok, reasons, files }. */
export function registrationOfCommit(commit, changes, perFile, reg = {}) {
  const reasons = []; const files = [];
  if (commit.parentCount !== 1) reasons.push('R_PARENTS');
  if (!REGISTRATION_SUBJECT.test(commit.subject ?? '')) reasons.push('R_SUBJECT');
  if (changes.length > REGISTRATION_MAX_FILES) reasons.push('R_TOO_MANY_FILES');
  let eligible = 0;
  changes.forEach((ch, i) => {
    const pf = perFile[i];
    if (/^(?:scripts\/|\.github\/|tools\/)/.test(ch.path) || INPUT_EXACT.includes(ch.path) || INPUT_PREFIXES.some((x) => ch.path.startsWith(x))) { reasons.push(`R_FORBIDDEN_PATH ${ch.path}`); return; }
    if (pf.cls === 'A') return;
    if (pf.cls !== 'B' || !REGISTRATION_RULE_IDS.includes(pf.rule)) { reasons.push(`R_CHANGE_NOT_ELIGIBLE ${ch.path} ${pf.cls}/${pf.rule}`); return; }
    const r = registrationFileCheck(ch, pf.rule, reg);
    eligible += 1; files.push({ ...r.info, ok: r.ok, reasons: r.reasons });
    for (const c of r.reasons) reasons.push(`${c} ${ch.path}`);
  });
  if (eligible === 0) reasons.push('R_NO_ELIGIBLE_FILE');
  return { ok: reasons.length === 0, reasons, files };
}

// ---------------------------------------------------------------- the original metric, reproduced exactly
export function originalCounted(commit, acceptedShas = new Set()) {
  if (commit.prNumbers.length > 0) return false;
  if (acceptedShas.has(commit.sha)) return false;
  const paths = new Set(commit.changes.map((c) => c.path));
  return [...paths].some(originalIsCodePath);
}

// ---------------------------------------------------------------- git data collection (read-only)
export function listRange(git, start, head) {
  const out = git(['log', '--format=%H%x1f%P%x1f%an%x1f%ae%x1f%cn%x1f%ce%x1f%cI%x1f%s%x1e', `${start}..${head}`]).toString('utf8');
  return out.split('\x1e').map((r) => r.replace(/^\n/, '')).filter(Boolean).map((r) => {
    const [sha, parents, an, ae, cn, ce, at, subject] = r.split('\x1f');
    return { sha, parents: parents ? parents.split(' ') : [], author: { name: an, email: ae }, committer: { name: cn, email: ce }, at, subject };
  });
}
/** Raw first-parent diff, renames split into delete + add (same as the collector's `--no-renames`). */
export function changesOf(git, commit) {
  const args = commit.parents.length === 0
    ? ['diff-tree', '-r', '--no-renames', '--no-commit-id', '--raw', '-z', '--root', commit.sha]
    : ['diff-tree', '-r', '--no-renames', '--raw', '-z', commit.parents[0], commit.sha];
  const t = git(args).toString('utf8').split('\0');
  const out = [];
  for (let i = 0; i < t.length; i++) {
    const m = /^:(\d{6}) (\d{6}) ([0-9a-f]{40}) ([0-9a-f]{40}) ([A-Z])\d*$/.exec(t[i]);
    if (!m) continue;
    out.push({ path: t[++i], status: m[5], oldMode: m[1], newMode: m[2], newBlob: m[4], oldBlob: m[3] });
  }
  return out;
}
/** `git cat-file --batch` for a list of blob ids -> Map(oid -> Buffer). */
/** Upper bound of one `cat-file --batch` answer. The spawn buffer is 1 GiB; the historical window batch measured 1,048,400,382 bytes at the candidate head
 * and grows with every commit, so the oids are split by their sizes (`--batch-check`) into answers of at most this many bytes (a single larger blob is its own batch). */
export const MAX_BATCH_BYTES = 256 * 1024 * 1024;
export function readBlobs(git, oids, { maxBatchBytes = MAX_BATCH_BYTES } = {}) {
  const uniq = [...new Set(oids)].filter((o) => HEX40.test(o) && !/^0+$/.test(o));
  const map = new Map();
  if (!uniq.length) return map;
  const sizes = new Map();
  for (const l of git(['cat-file', '--batch-check'], { input: `${uniq.join('\n')}\n` }).toString('utf8').split('\n')) {
    const [oid, type, size] = l.split(' ');
    if (oid && type !== 'missing' && size !== undefined) sizes.set(oid, Number(size));
  }
  const batches = []; let cur = []; let curBytes = 0;
  for (const o of uniq) {
    if (!sizes.has(o)) continue;
    const n = sizes.get(o) + 128; // blob plus its header line
    if (cur.length && curBytes + n > maxBatchBytes) { batches.push(cur); cur = []; curBytes = 0; }
    cur.push(o); curBytes += n;
  }
  if (cur.length) batches.push(cur);
  for (const batch of batches) {
    const buf = git(['cat-file', '--batch'], { input: `${batch.join('\n')}\n` });
    let p = 0;
    while (p < buf.length) {
      const nl = buf.indexOf(10, p); if (nl < 0) break;
      const [oid, type, size] = buf.subarray(p, nl).toString('utf8').split(' ');
      if (type === 'missing' || size === undefined) { p = nl + 1; continue; }
      const n = Number(size); map.set(oid, buf.subarray(nl + 1, nl + 1 + n)); p = nl + 1 + n + 1;
    }
  }
  return map;
}
/** Merged-PR attribution as the collector does it: a MERGED PR into main whose merge commit is this very commit. */
export function attributePrs(repoKey, shas, gh) {
  const [owner, name] = GITHUB_REPOS[repoKey].split('/');
  const out = {};
  for (let i = 0; i < shas.length; i += 50) {
    const batch = shas.slice(i, i + 50);
    const q = `query { repository(owner:"${owner}", name:"${name}") { ${batch.map((s, j) => `c${j}: object(oid:"${s}") { ... on Commit { associatedPullRequests(first:20) { nodes { number state baseRefName mergeCommit { oid } } } } }`).join(' ')} } }`;
    const res = JSON.parse(gh(['api', 'graphql', '-f', `query=${q}`]));
    batch.forEach((s, j) => {
      const nodes = res.data.repository[`c${j}`]?.associatedPullRequests?.nodes;
      if (!Array.isArray(nodes)) throw new Error(`${repoKey}: no PR association data for ${s.slice(0, 8)}`);
      out[s] = nodes.filter((n) => n.state === 'MERGED' && n.baseRefName === 'main' && n.mergeCommit?.oid === s).map((n) => n.number);
    });
  }
  return out;
}

/** Scan scripts/ and .github/ at a commit for `_docs/` references. */
export function scanDocRefs(git, rev) {
  const names = git(['ls-tree', '-r', '--name-only', '-z', rev, '--', 'scripts', '.github', 'tools']).toString('utf8').split('\0').filter((n) => /\.(?:mjs|cjs|js|ts|sh|ya?ml|json)$/.test(n));
  const oidLines = git(['ls-tree', '-r', '-z', rev, '--', ...new Set(names.map((n) => n.split('/')[0]))]).toString('utf8').split('\0').filter(Boolean);
  const want = new Set(names); const oids = []; const byOid = new Map();
  for (const l of oidLines) { const m = /^\d+ blob ([0-9a-f]{40})\t(.+)$/.exec(l); if (m && want.has(m[2])) { oids.push(m[1]); byOid.set(m[1], m[2]); } }
  const blobs = readBlobs(git, oids);
  const all = []; const wf = [];
  for (const [oid, buf] of blobs) { const s = buf.toString('utf8'); all.push(s); if (byOid.get(oid).startsWith('.github/')) wf.push(s); }
  const refs = buildDocRefs(all); const wfRefs = buildDocRefs(wf);
  return { tokens: refs.tokens, consumed: refs.consumed, workflowConsumed: wfRefs.consumed, files: names.length };
}


/** Attach blob contents to a change. LLM_HANDOFF blobs are megabytes each, so they are read per change (two blobs), never in the shared batch
 * (one batch of every handoff revision of a range exceeds the 1 GiB buffer). Only a plain M of the handoff path ever needs them. */
function withContent(git, ch, blobs) {
  if (ch.path !== HANDOFF_PATH) return { ...ch, content: blobs.get(ch.newBlob) ?? null };
  if (ch.status !== 'M' || ch.oldMode !== '100644' || ch.newMode !== '100644') return { ...ch, content: null };
  const two = readBlobs(git, [ch.oldBlob, ch.newBlob]);
  return { ...ch, content: two.get(ch.newBlob) ?? null, oldContent: two.get(ch.oldBlob) ?? null };
}

/** Integration hook (proposal for ci-gate-inventory.mjs collectRepo): sets `directClass` ('A'|'B'|'C'|'NONE') on every collected commit that has no merged PR,
 * from local git and the same rules. commits = [{ sha, prNumbers, paths }] as collectCommits returns them. Pure read; returns the same array. */
export function attachDirectClasses(commits, git, docRefs) {
  const direct = commits.filter((c) => c.prNumbers.length === 0);
  const rows = direct.map((c) => {
    const toks = git(['rev-list', '--parents', '-n', '1', c.sha]).toString().trim().split(/\s+/);
    return { c, commit: { sha: c.sha, parents: toks.slice(1) } };
  });
  const changes = rows.map((r) => changesOf(git, r.commit));
  const blobs = readBlobs(git, changes.flatMap((cs) => cs.filter((ch) => (ch.status === 'A' || ch.status === 'M') && (ch.path.startsWith(MAILBOX_DIR) || QUEUE_RE.test(ch.path) || PROGRESS_RE.test(ch.path))).map((ch) => ch.newBlob)));
  rows.forEach((r, i) => { r.c.directClass = classifyCommit(changes[i].map((ch) => (withContent(git, ch, blobs))), { docRefs }).cls; });
  return commits;
}

/** Review-head resolver for class R. Order: the named repo candidate; otherwise a numeric review-pr is required and the recorded cache, then (online only) GitHub GET (a GitHub answer is cached with its via label, so an offline re-run reproduces the same report): the commit exists and, when review-pr is numeric, is associated with that pull request. Offline with no cache
 * entry the head is NOT resolved (fail closed). Every decision is kept for the report (`audit()`), so the report hash binds them. */
export function makeHeadResolver({ heads, gitDirs, gh = null, cache = {}, makeGitFn = makeGit }) {
  const audit = new Map(); const fresh = { ...cache };
  const fn = (repoKey, sha, pr = null) => {
    const key = `${repoKey}:${sha}:${pr ?? '-'}`;
    if (audit.has(key)) return audit.get(key);
    let r;
    if (heads?.[repoKey] === sha) r = { ok: true, via: 'candidate' };
    else {
      // A head that is not the repo candidate must be tied to a numeric review-pr: a bare local object (or a commit with no PR) is never enough.
      if (!pr) r = { ok: false, via: 'no-review-pr' };
      else if (cache[key] && typeof cache[key] === 'object' && Object.hasOwn(cache, key)) r = { ok: cache[key].ok === true, via: String(cache[key].via) };
      else if (!gh) r = { ok: false, via: 'unresolved-offline' };
      else {
        try {
          const repoPath = GITHUB_REPOS[repoKey];
          const c = JSON.parse(gh(['api', `repos/${repoPath}/commits/${sha}`]));
          let ok = c?.sha === sha;
          if (ok && pr) { const ps = JSON.parse(gh(['api', `repos/${repoPath}/commits/${sha}/pulls`])); ok = ok && Array.isArray(ps) && ps.some((x) => String(x?.number) === String(pr)); }
          r = { ok, via: 'github' };
        } catch (e) {
          // only a definitive "not found" is a recorded answer; a rate limit or network error is not cached and never resolves
          r = /HTTP (404|422)|No commit found|Not Found/i.test(String(e?.message ?? e) + String(e?.stderr ?? '')) ? { ok: false, via: 'github' } : { ok: false, via: 'github-error' };
        }
        if (r.via !== 'github-error') fresh[key] = { ok: r.ok, via: r.via };
      }
    }
    audit.set(key, r); return r;
  };
  fn.audit = () => [...audit].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([key, v]) => ({ key, ok: v.ok, via: v.via }));
  fn.cache = () => fresh;
  return fn;
}

/** Full per-repo analysis of the direct (no merged PR) commits of start..head. */
export function analyzeRange({ repo, git, start, head, prAttribution, accepted = [], docRefs = null, registration = null }) {
  const commits = listRange(git, start, head);
  const acceptedShas = new Set(accepted);
  const rows = [];
  const needBlobs = [];
  for (const c of commits) {
    const prNumbers = prAttribution[c.sha] ?? null;
    if (prNumbers === null) throw new Error(`${repo}: no PR attribution for ${c.sha.slice(0, 8)} (fail closed)`);
    const row = { sha: c.sha, subject: c.subject, author: c.author, committer: c.committer, at: c.at, prNumbers, parents: c.parents.length, changes: [] };
    if (prNumbers.length === 0) {
      row.changes = changesOf(git, c);
      for (const ch of row.changes) if ((ch.status === 'A' || ch.status === 'M') && (ch.path.startsWith(MAILBOX_DIR) || QUEUE_RE.test(ch.path) || PROGRESS_RE.test(ch.path))) needBlobs.push(ch.newBlob);
    }
    rows.push(row);
  }
  const blobs = readBlobs(git, needBlobs);
  for (const row of rows) {
    if (row.prNumbers.length > 0) { row.direct = false; row.originalCounted = false; row.cls = null; continue; }
    row.direct = true;
    const withC = row.changes.map((ch) => (withContent(git, ch, blobs)));
    const res = classifyCommit(withC, { docRefs });
    // registration-only class R: an ADDITIONAL field on a class B row of the prospective window (registration != null); the class itself is never changed
    row.registration = registration && res.cls === 'B' ? registrationOfCommit({ parentCount: row.parents, subject: row.subject }, withC, res.perFile, registration) : null;
    row.originalCounted = originalCounted(row, acceptedShas);
    row.acceptedByDeclared = acceptedShas.has(row.sha);
    row.cls = res.cls; row.rules = res.rules; row.topRule = res.topRule ?? null; row.topPath = res.topPath ?? null;
    row.pathCount = row.changes.length;
    row.perFile = res.perFile.filter((f) => f.cls === res.cls).slice(0, 5); // evidence for the top class only (full list is recomputable)
  }
  return { repo, start, head, totalCommits: rows.length, rows };
}

// ---------------------------------------------------------------- reconciliation (historical) with the original count ALWAYS present
const ALLOWED_RECONCILE_OPTS = new Set(['dispositions']);
const WILD = /[*?\[\]{}]/;
/** Dispositions of class B/C commits: exact 40-hex sha, a verifier that is not the commit author, evidence text. Never a wildcard, never a prefix. */
export function validateDispositions(list, rows) {
  const bySha = new Map(rows.map((r) => [r.sha, r]));
  const out = new Map();
  for (const d of list ?? []) {
    if (!d || typeof d !== 'object') throw new ClassifierRefusal('disposition must be an object');
    if (typeof d.sha !== 'string' || WILD.test(d.sha) || !HEX40.test(d.sha)) throw new ClassifierRefusal(`disposition sha must be an exact 40-hex sha (no wildcard, no prefix): ${String(d.sha)}`);
    const row = bySha.get(d.sha);
    if (!row) throw new ClassifierRefusal(`disposition names a commit that is not in the window: ${d.sha}`);
    if (!['B', 'C'].includes(row.cls)) throw new ClassifierRefusal(`disposition only applies to class B or C commits, ${d.sha} is ${row.cls}`);
    for (const f of ['verifier', 'evidence', 'ruling']) if (typeof d[f] !== 'string' || !d[f].trim() || WILD.test(d[f].trim()) && f === 'verifier') throw new ClassifierRefusal(`disposition ${d.sha} needs a non-empty ${f}`);
    const authorIds = [row.author.name, row.author.email, row.committer.name, row.committer.email].map((x) => String(x).toLowerCase());
    if (authorIds.includes(d.verifier.trim().toLowerCase())) throw new ClassifierRefusal(`disposition ${d.sha}: the verifier is the author or committer (independence)`);
    if (out.has(d.sha)) throw new ClassifierRefusal(`duplicate disposition for ${d.sha}`);
    out.set(d.sha, { verifier: d.verifier, evidence: d.evidence, ruling: d.ruling });
  }
  return out;
}

/** analysis = { repos: { <key>: analyzeRange result } }. Always returns `original` (the unmodified count) beside the reconciled result. */
export function reconcileHistorical(analysis, opts = {}) {
  for (const k of Object.keys(opts)) if (!ALLOWED_RECONCILE_OPTS.has(k)) throw new ClassifierRefusal(`option ${k} refused (thresholds, exemptions, omit-original and similar overrides do not exist)`);
  const original = { rule: ORIGINAL_RULE, count: 0, byRepo: {}, shas: {} };
  const classes = { total: { A: 0, B: 0, C: 0, NONE: 0 }, byRepo: {} };
  const crossing = { originalCountedNowA: 0, originalCountedNowB: 0, originalCountedNowC: 0, originalNotCountedNowB: 0, originalNotCountedNowC: 0, originalNotCountedNowBC: 0, escalatedByRule: {} };
  const verify = [];
  const allRows = []; const everyDirect = [];
  for (const k of REPO_KEYS) {
    const a = analysis.repos[k];
    if (!a) throw new ClassifierRefusal(`analysis missing repo ${k}`);
    const direct = a.rows.filter((r) => r.direct);
    const oc = direct.filter((r) => r.originalCounted);
    original.byRepo[k] = oc.length; original.count += oc.length; original.shas[k] = oc.map((r) => r.sha);
    const bucket = { A: 0, B: 0, C: 0, NONE: 0, directCommits: direct.length, mergedPrCommits: a.rows.length - direct.length, acceptedByDeclared: direct.filter((r) => r.acceptedByDeclared).length };
    for (const r of direct) {
      everyDirect.push(r); bucket[r.cls] += 1; classes.total[r.cls] += 1;
      if (r.originalCounted && r.cls === 'A') crossing.originalCountedNowA += 1;
      if (r.originalCounted && (r.cls === 'B' || r.cls === 'C')) crossing[`originalCountedNow${r.cls}`] += 1;
      if (!r.originalCounted && (r.cls === 'B' || r.cls === 'C')) { crossing.originalNotCountedNowBC += 1; crossing[`originalNotCountedNow${r.cls}`] += 1; crossing.escalatedByRule[r.topRule] = (crossing.escalatedByRule[r.topRule] ?? 0) + 1; }
      if (r.cls === 'B' || r.cls === 'C') allRows.push({ repo: k, ...r });
    }
    classes.byRepo[k] = bucket;
  }
  const disp = validateDispositions(opts.dispositions, everyDirect);
  for (const r of allRows) {
    verify.push({ repo: r.repo, sha: r.sha, cls: r.cls, author: `${r.author.name} <${r.author.email}>`, committer: r.committer.name, at: r.at, topRule: r.topRule, topPath: r.topPath, paths: r.pathCount, subject: r.subject, originalCounted: r.originalCounted, acceptedByDeclared: r.acceptedByDeclared === true, disposition: disp.has(r.sha) ? { status: 'DISPOSITIONED', ...disp.get(r.sha) } : { status: 'UNVERIFIED' } });
  }
  const reconciledBC = verify.length;
  const unverified = verify.filter((v) => v.disposition.status === 'UNVERIFIED').length;
  return {
    classifier: CLASSIFIER_VERSION, rulesDigest: RULES_DIGEST,
    original,                       // ALWAYS present, never replaced
    classes, crossing,
    reconciled: {
      note: 'class A is excluded from the direct-CODE-push count only by the explicit A rules (RULES_DESCRIPTOR); class B and C stay counted until each has an independent disposition',
      originalCountedNowClass: { A: crossing.originalCountedNowA, B: crossing.originalCountedNowB, C: crossing.originalCountedNowC },
      escalatedFromOriginalExcluded: { B: crossing.originalNotCountedNowB, C: crossing.originalNotCountedNowC, byRule: crossing.escalatedByRule, note: 'direct pushes the original path-only rule did NOT count (docs-only allowlist) that content shows to be B or C; they widen the scope relative to the original metric and are reported separately' },
      direct_push_B_plus_C: reconciledBC, class_A_excluded: classes.total.A, B_or_C_unverified: unverified,
      thresholds: THRESHOLDS.historical, met: unverified === 0,
    },
    verify,
  };
}

// ---------------------------------------------------------------- prospective baseline
/** Immutable baseline bound to the candidate SHAs. The id is a hash of version, rules digest and heads, so a changed rule or head is a different baseline. */
export function buildBaseline(heads) {
  if (!heads || typeof heads !== 'object') throw new ClassifierRefusal('heads required');
  const h = {};
  for (const k of REPO_KEYS) { if (typeof heads[k] !== 'string' || !HEX40.test(heads[k])) throw new ClassifierRefusal(`baseline head for ${k} must be a 40-hex candidate SHA`); h[k] = heads[k]; }
  const body = { kind: 'c14-prospective-baseline', classifier: CLASSIFIER_VERSION, rulesDigest: RULES_DIGEST, heads: h, thresholds: THRESHOLDS.prospective, authorIndependent: true };
  return Object.freeze({ ...body, heads: Object.freeze(h), baselineId: sha256(stable(body)) });
}
export function verifyBaseline(b) {
  try { const again = buildBaseline(b.heads); return again.baselineId === b.baselineId && again.rulesDigest === b.rulesDigest; } catch { return false; }
}
/** observed = { repos: { <key>: { rows } } } = analyzeRange of (candidate head .. current). Authors are never read: whatever the author, class B or C
 * without a merged PR is a violation. There is no accepted list and no threshold option. */
export function evaluateProspective(baseline, observed, opts = {}) {
  for (const k of Object.keys(opts)) if (k !== 'dispositions') throw new ClassifierRefusal(`prospective evaluation takes no option ${k}: thresholds are fixed at zero, there are no exemptions, no author list`);
  if (!verifyBaseline(baseline)) throw new ClassifierRefusal('baseline does not verify (edited or built by another rule set)');
  const per = {}; const violations = []; const classA = []; const dispositioned = []; const registrationRecords = [];
  const everyRow = REPO_KEYS.flatMap((k) => (observed.repos[k]?.rows ?? []).filter((r) => r.direct));
  const disp = validateDispositions(opts.dispositions, everyRow);
  for (const [sha] of disp) if (everyRow.find((r) => r.sha === sha).cls === 'C') throw new ClassifierRefusal(`prospective class C direct push ${sha} cannot be dispositioned: zero, no exemption`);
  for (const k of REPO_KEYS) {
    const o = observed.repos[k]; if (!o) throw new ClassifierRefusal(`observed missing ${k}`);
    if (o.start !== baseline.heads[k]) throw new ClassifierRefusal(`${k}: window does not start at the baseline head ${baseline.heads[k].slice(0, 12)}`);
    const direct = o.rows.filter((r) => r.direct);
    per[k] = { commits: o.rows.length, direct: direct.length, A: 0, B: 0, C: 0, R: 0, NONE: 0, originalRuleCount: direct.filter((r) => r.originalCounted).length };
    for (const r of direct) {
      // every direct row lands in exactly one of: dispositionedB, registrationRecords (class B rows that meet the R rules), violations, classA
      const registered = r.cls === 'B' && r.registration?.ok === true && !disp.has(r.sha);
      if (registered) per[k].R += 1; else per[k][r.cls] += 1;
      if (disp.has(r.sha)) dispositioned.push({ repo: k, sha: r.sha, cls: r.cls, topRule: r.topRule, topPath: r.topPath, subject: r.subject, ...disp.get(r.sha) });
      else if (registered) registrationRecords.push({ repo: k, sha: r.sha, cls: r.cls, topRule: r.topRule, topPath: r.topPath, subject: r.subject, files: r.registration.files.map((f) => pick(f, ['path', 'rule', 'from', 'reviewer', 'head', 'repos', 'via'])) });
      else if (r.cls === 'B' || r.cls === 'C') violations.push({ repo: k, sha: r.sha, cls: r.cls, topRule: r.topRule, topPath: r.topPath, subject: r.subject, ...(r.registration ? { registrationRefused: r.registration.reasons.slice(0, 8) } : {}) });
      else if (r.cls === 'A') classA.push({ repo: k, sha: r.sha, topRule: r.topRule });
    }
  }
  const count = violations.length;
  return { baselineId: baseline.baselineId, heads: baseline.heads, per, prospective_unauthorized_direct_code_pushes: count, definition: 'class C direct pushes (never exemptable) plus class B direct pushes that are neither an independent exact-sha disposition nor a registration-only record (class R, listed in registrationRecords); class A reported separately; author never read', threshold: 0, met: count === 0, violations, dispositionedB: dispositioned, registration_records: registrationRecords.length, registrationRecords, classA_visible: classA.length, classA };
}

// ---------------------------------------------------------------- CLI
/** `--dispositions file`: { historical: [...], prospective: [...] }, each entry an exact-sha disposition (validated later by validateDispositions). */
export function loadDispositions(file) {
  if (!file) return { historical: [], prospective: [] };
  const j = JSON.parse(readFileSync(file, 'utf8'));
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new ClassifierRefusal('dispositions file must be an object { historical, prospective }');
  for (const k of Object.keys(j)) if (k !== 'historical' && k !== 'prospective') throw new ClassifierRefusal(`dispositions file: unknown key ${k}`);
  for (const k of ['historical', 'prospective']) if (j[k] !== undefined && !Array.isArray(j[k])) throw new ClassifierRefusal(`dispositions file: ${k} must be an array`);
  return { historical: j.historical ?? [], prospective: j.prospective ?? [] };
}
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const arg = (n, argv) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
export function main(argv) {
  const heads = readJson(arg('--heads', argv)); const starts = readJson(arg('--starts', argv)); const gitDirs = readJson(arg('--git-dirs', argv));
  const out = arg('--out', argv); if (!out) { console.error('--out required'); return 2; }
  const declared = arg('--declared', argv) ? readJson(arg('--declared', argv)) : null;
  const cacheDir = arg('--attr-cache', argv);
  const gh = argv.includes('--no-gh') ? null : makeGh();
  const baseline = buildBaseline(heads);
  const headCacheFile = cacheDir ? join(cacheDir, 'review-heads.json') : null;
  const resolveHead = makeHeadResolver({ heads, gitDirs, gh, cache: headCacheFile && existsSync(headCacheFile) ? readJson(headCacheFile) : {} });
  const hist = { repos: {} }; const prosp = { repos: {} }; const meta = { refs: {} };
  for (const k of REPO_KEYS) {
    const git = makeGit(gitDirs[k]);
    refuseUnsafeClone(git, gitDirs[k]);
    const docRefs = scanDocRefs(git, heads[k]);
    const accepted = (declared?.repos?.[k]?.acceptedDirectPushes ?? []).map((e) => e.sha);
    const cur = (arg('--current', argv) ? readJson(arg('--current', argv))[k] : null) ?? 'refs/heads/main';
    const current = git(['rev-parse', '--verify', `${cur}^{commit}`]).toString().trim();
    meta.refs[k] = { candidate: heads[k], start: starts[k], current, docRefTokens: docRefs.tokens.length, scriptFilesScanned: docRefs.files };
    const wins = [[starts[k], heads[k], 'hist'], [heads[k], current, 'prosp']];
    for (const [s, h, which] of wins) {
      if (s === h) { (which === 'hist' ? hist : prosp).repos[k] = { repo: k, start: s, head: h, totalCommits: 0, rows: [] }; continue; }
      if (which === 'prosp') { try { git(['merge-base', '--is-ancestor', heads[k], current]); } catch { throw new ClassifierRefusal(`${k}: candidate head is not an ancestor of ${cur} (history rewritten?)`); } }
      if (which === 'hist') { try { git(['merge-base', '--is-ancestor', s, h]); } catch { throw new ClassifierRefusal(`${k}: historical start ${s.slice(0, 12)} is not an ancestor of the candidate head (a side-line start would hide commits)`); } }
      const shas = git(['rev-list', `${s}..${h}`]).toString().split('\n').filter(Boolean);
      const cacheFile = cacheDir ? join(cacheDir, `attr-${k}-${s.slice(0, 12)}-${h.slice(0, 12)}.json`) : null;
      let attr;
      if (cacheFile && existsSync(cacheFile)) attr = readJson(cacheFile);
      else { if (!gh) throw new ClassifierRefusal('no cache and --no-gh given'); attr = attributePrs(k, shas, gh); if (cacheFile) { mkdirSync(cacheDir, { recursive: true }); writeFileSync(cacheFile, JSON.stringify(attr)); } }
      (which === 'hist' ? hist : prosp).repos[k] = analyzeRange({ repo: k, git, start: s, head: h, prAttribution: attr, accepted: which === 'hist' ? accepted : [], docRefs, registration: which === 'prosp' ? { heads, resolveHead } : null });
    }
  }
  const rowsOut = arg('--rows-out', argv);
  if (rowsOut) writeFileSync(rowsOut, JSON.stringify(Object.fromEntries(REPO_KEYS.map((k) => [k, { historical: hist.repos[k].rows.map((r) => ({ sha: r.sha, at: r.at, direct: r.direct, oc: r.originalCounted, cls: r.cls, rule: r.topRule ?? null, pr: r.prNumbers })), prospective: prosp.repos[k].rows.map((r) => ({ sha: r.sha, at: r.at, direct: r.direct, cls: r.cls, rule: r.topRule ?? null })) }]))));
  const disp = loadDispositions(arg('--dispositions', argv));
  const historical = reconcileHistorical(hist, { dispositions: disp.historical });
  const prospective = evaluateProspective(baseline, prosp, { dispositions: disp.prospective });
  meta.registration = { window: 'prospective', resolvedHeads: resolveHead.audit() };
  if (headCacheFile) { mkdirSync(cacheDir, { recursive: true }); writeFileSync(headCacheFile, JSON.stringify(resolveHead.cache())); }
  const report = { generatedBy: CLASSIFIER_VERSION, note: 'LOCAL read-only measurement, not C14 evidence, not an acceptance of any commit', baseline, meta, historical, prospective };
  writeFileSync(out, JSON.stringify(report, null, 1));
  console.error(`original ${historical.original.count} ${JSON.stringify(historical.original.byRepo)}; classes ${JSON.stringify(historical.classes.total)}; reconciled B+C ${historical.reconciled.direct_push_B_plus_C}; prospective ${prospective.prospective_unauthorized_direct_code_pushes}; registration-only ${prospective.registration_records}`);
  return 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error(`${e.name}: ${e.message}`); process.exitCode = e instanceof ClassifierRefusal ? 2 : 3; } }
