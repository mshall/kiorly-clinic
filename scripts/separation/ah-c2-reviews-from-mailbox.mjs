#!/usr/bin/env node
// Q-248 (AH-C2 C4 plan step S4): read-only producer that turns mailbox ANSWER files into the `--reviews` JSON read by
// scripts/separation/ah-c2-verify.mjs. It only reads: `git ls-tree` / `git show` on a ref (default origin/main), or a plain
// directory for tests. No network, no writes, no gate or manifest change, nothing is marked MET here; the verifier decides.
//
// Usage: node ah-c2-reviews-from-mailbox.mjs [--ref origin/main [--source label] | --dir path --source label] [--expect-head <40hex>] [--repo-root path]
// Output (stdout): {"records":[...]} deterministic (sorted by at, then file), plus a one-line skip summary on stderr.
// Record: { criterion, 'review-repo', 'review-head', 'review-verdict', 'review-reviewer', 'review-session', source, at, file }
//
// A file becomes a record only when ALL hold: type ANSWER; verdict exactly APPROVE or CHANGES_REQUESTED; head (`bound-head`, else
// `review-head`) is 40 lowercase hex; reviewer (`review-reviewer`, else `from`) and `review-session` present; `criterion` present as `4`
// or `C4` (case-insensitive, normalised to the integer 4 the verifier compares), or `N7` (the C15 prerequisite review, kept as the string 'N7') and `review-repo` present. REQUIRED front matter
// fields: type ANSWER, review-verdict, bound-head (or review-head), review-reviewer (or from), review-session, criterion,
// review-repo (the verifier matches on criterion, repo, reviewer and session). `source` is the git ref when read from git; a --dir read carries the
// given label (default `local-dir`), which the verifier rejects as UNTRUSTED_REVIEW_SOURCE unless it equals the trusted base.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const HEX40 = /^[0-9a-f]{40}$/;
const VERDICTS = new Set(['APPROVE', 'CHANGES_REQUESTED']);
const NAME = /^(\d{8})T(\d{4})Z-.+\.md$/;

export function parseFrontMatter(text) {
  const lines = String(text).split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return null;
  const out = {};
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') return out;
    const m = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/.exec(lines[i]);
    if (m) out[m[1].toLowerCase()] = m[2].replace(/^(["'`])(.*)\1$/, '$2').trim();
  }
  return null; // unterminated front matter is not a record
}

/** `4`, `C4`, `c4` -> 4; `N7`/`n7` -> 'N7' (the C15 prerequisite, SEP-N7-H0 Option 2); anything else (empty, `C 4`, `C14x`, `C0`, `N8`) -> null.
 *  Whole-string match, so C14 is 14, never 1. */
export function parseCriterion(v) {
  if (/^[Nn]7$/.test(String(v ?? '').trim())) return 'N7';
  const m = /^[Cc]?([1-9]\d{0,2})$/.exec(String(v ?? '').trim());
  return m ? Number(m[1]) : null;
}

function atFromName(file) {
  const m = NAME.exec(file.split('/').pop());
  if (!m) return null;
  const d = m[1], t = m[2];
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}:00Z`;
}

/** @param {{file:string,text:string}[]} files @returns {{records:object[], skipped:{file:string,reason:string}[]}} */
export function buildRecords(files, { source, expectHead = null } = {}) {
  const skipped = [];
  const found = [];
  for (const { file, text } of files) {
    const fm = parseFrontMatter(text);
    const skip = (reason) => skipped.push({ file, reason });
    if (!fm) { skip('NO_FRONT_MATTER'); continue; }
    if ((fm.type ?? '').toUpperCase() !== 'ANSWER') continue; // not a verdict carrier, not worth reporting
    if (fm['review-verdict'] === undefined) continue;
    const verdict = fm['review-verdict'];
    if (!VERDICTS.has(verdict)) { skip('VERDICT_NOT_RECORDED'); continue; }
    const head = (fm['bound-head'] ?? fm['review-head'] ?? '').toLowerCase();
    if (!HEX40.test(head)) { skip('NO_VALID_BOUND_HEAD'); continue; }
    const reviewer = fm['review-reviewer'] ?? fm.from ?? ''; // verbatim: the verifier compares them to the manifest strings
    const session = fm['review-session'] ?? '';
    if (!reviewer) { skip('NO_REVIEWER'); continue; }
    if (!session) { skip('NO_SESSION'); continue; }
    const criterion = parseCriterion(fm.criterion);
    if (criterion === null) { skip('NO_CRITERION'); continue; }
    if (!fm['review-repo']) { skip('NO_REPO'); continue; }
    const at = atFromName(file);
    if (!at) { skip('NO_TIMESTAMP_IN_NAME'); continue; }
    if (expectHead && head !== expectHead.toLowerCase()) { skip('HEAD_MISMATCH'); continue; }
    found.push({
      criterion, 'review-repo': fm['review-repo'], 'review-head': head, 'review-verdict': verdict,
      'review-reviewer': reviewer, 'review-session': session, source, at, file,
    });
  }
  found.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  // exact duplicates (same reviewer, session, repo, criterion, head, verdict and time) collapse onto the last file; a later or
  // different verdict is kept so the verifier's "latest wins" rule still sees the whole history
  const keyOf = (r) => [r.criterion, r['review-repo'], r['review-reviewer'], r['review-session'], r['review-head'], r['review-verdict'], r.at].join('|');
  const byKey = new Map();
  for (const r of found) { if (byKey.has(keyOf(r))) skipped.push({ file: byKey.get(keyOf(r)).file, reason: 'DUPLICATE_SUPERSEDED' }); byKey.set(keyOf(r), r); }
  const records = [...byKey.values()];
  skipped.sort((a, b) => (a.file + a.reason < b.file + b.reason ? -1 : 1));
  return { records, skipped };
}

function readGit(ref, cwd) {
  const git = (...a) => execFileSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const names = git('ls-tree', '-r', '--name-only', ref, '--', '_docs/agent-mailbox/').split('\n').filter((n) => /\/[^/]+\.md$/.test(n));
  // one `git cat-file --batch` process instead of one `git show` per file (thousands of mailbox files)
  const input = names.map((n) => `${ref}:${n}`).join('\n') + '\n';
  const buf = execFileSync('git', ['cat-file', '--batch'], { cwd, input, maxBuffer: 1024 * 1024 * 1024 });
  const files = [];
  let pos = 0;
  for (const file of names) {
    const nl = buf.indexOf(0x0a, pos);
    const [, type, size] = buf.toString('utf8', pos, nl).split(' ');
    if (type !== 'blob') { pos = nl + 1; continue; }
    const n = Number(size);
    files.push({ file, text: buf.toString('utf8', nl + 1, nl + 1 + n) });
    pos = nl + 1 + n + 1;
  }
  return files;
}

function readDir(dir) {
  return readdirSync(dir).filter((n) => n.endsWith('.md')).sort().map((n) => ({ file: n, text: readFileSync(join(dir, n), 'utf8') }));
}

function main(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const dir = arg('--dir');
  const ref = arg('--ref') ?? 'origin/main';
  const expectHead = arg('--expect-head');
  if (expectHead !== undefined && !HEX40.test(expectHead.toLowerCase())) { console.error('--expect-head must be 40 hex'); return 2; }
  let files, source;
  try {
    if (dir) { files = readDir(dir); source = arg('--source') ?? 'local-dir'; }
    else { files = readGit(ref, arg('--repo-root') ?? process.cwd()); source = arg('--source') ?? ref; } // --source (B1): label only; the verifier's trusted-source rule is unchanged
  } catch (e) { console.error(`cannot read mailbox: ${e.message}`); return 2; }
  const { records, skipped } = buildRecords(files, { source, expectHead });
  process.stdout.write(`${JSON.stringify({ records }, null, 2)}\n`);
  console.error(`records ${records.length}, skipped ${skipped.length}${skipped.length ? ` (${[...new Set(skipped.map((s) => s.reason))].join(', ')})` : ''}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
