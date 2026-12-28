#!/usr/bin/env node
// Mailbox review-verdict front-matter lint (Q-429, follow-up of the Q-321 rule in mailbox README section 3d). Node >= 20,
// standard library only. Warn-first: it never blocks anything and is not wired into any gate. It never writes a file.
//
// A file is checked only when ALL hold: its name starts with `YYYYMMDDTHHMMZ` at or after 20261228T0000Z (the Q-321 rule;
// older files are never checked), its front matter has `type: ANSWER` (any case) and it has a `review-verdict` key.
// It mirrors what scripts/separation/ah-c2-reviews-from-mailbox.mjs accepts (front matter and criterion parsing are
// imported from it), so a verdict that a closure criterion relies on cannot silently yield 0 records:
//   criterion             `4`, `C4` or `c4` (1..999, one value; `C13-8` or `C9, C10` are not accepted)
//   review-repo           any non-empty value (the AH-C2 verifier then matches it to a manifest repo key such as `clinic`)
//   review-session        non-empty
//   review-head/bound-head `bound-head` if present, else `review-head`; 40 hex after lowercasing
//   review-reviewer/from  `review-reviewer`, else `from`, non-empty
//   review-verdict        APPROVE, CHANGES_REQUESTED or COMMENT (COMMENT is legal but never recorded as evidence)
//   front-matter-end      the closing `---` (the parser skips an unterminated front matter)
//
// Usage: node scripts/ci/mailbox-verdict-lint.mjs [--root <dir>] [--files <paths...>] [--now <YYYYMMDDTHHMMZ>] [--strict]
//   (default)        recursively check *.md under <root>/_docs/agent-mailbox/ (root: git top-level of cwd, else cwd)
//   --files          check exactly the listed files (relative paths resolve against <root>)
//   --now            reference time for the future-timestamp NOTE (default: current UTC time)
//   --strict         exit 1 when any WARN is printed, 2 on a usage or read error (for manual use only)
// Output: `WARN <file> missing <fields>` per failing file (a field is missing or holds a value the parser rejects),
// `NOTE <file> ...` for a future or impossible timestamp (still checked) and for a verdict ANSWER without a timestamp
// name prefix (not checked), then a one-line summary. Exit: always 0 without --strict.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseFrontMatter, parseCriterion } from '../separation/ah-c2-reviews-from-mailbox.mjs';

export const CUTOFF = '20261228T0000Z';
const MAILBOX_DIR = '_docs/agent-mailbox';
const NAME = /^(\d{8}T\d{4}Z)-.+\.md$/;
const STAMP = /^\d{8}T\d{4}Z$/;
const HEX40 = /^[0-9a-f]{40}$/;
const LEGAL_VERDICTS = new Set(['APPROVE', 'CHANGES_REQUESTED', 'COMMENT']);
const USAGE = 'usage: mailbox-verdict-lint.mjs [--root <dir>] [--files <paths...>] [--now <YYYYMMDDTHHMMZ>] [--strict]';

class LintError extends Error {}

export function utcStamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}${p(date.getUTCMonth() + 1)}${p(date.getUTCDate())}T${p(date.getUTCHours())}${p(date.getUTCMinutes())}Z`;
}

function validStamp(stamp) {
  const [y, mo, d, h, mi] = [stamp.slice(0, 4), stamp.slice(4, 6), stamp.slice(6, 8), stamp.slice(9, 11), stamp.slice(11, 13)].map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d && t.getUTCHours() === h && t.getUTCMinutes() === mi;
}

/** Lenient key scan for a front matter that opens with `---` but never closes (the parser returns null for it). */
function openFrontMatter(text) {
  const lines = String(text).split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return null;
  const out = {};
  for (const line of lines.slice(1)) {
    const m = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1].toLowerCase() in out)) out[m[1].toLowerCase()] = m[2];
  }
  return out;
}

/**
 * @param {string} file display path (the basename carries the timestamp)
 * @returns {{checked:boolean, missing:string[], notes:string[]}}
 */
export function lintText(file, text, { now = utcStamp() } = {}) {
  const result = { checked: false, missing: [], notes: [] };
  const fm = parseFrontMatter(text);
  const carrier = fm ?? openFrontMatter(text);
  if (!carrier || (carrier.type ?? '').toUpperCase() !== 'ANSWER' || carrier['review-verdict'] === undefined) return result;

  const m = NAME.exec(file.split(/[\\/]/).pop());
  if (!m) {
    result.notes.push('has no YYYYMMDDTHHMMZ name prefix: not checked (the parser skips it as NO_TIMESTAMP_IN_NAME)');
    return result;
  }
  const stamp = m[1];
  if (stamp < CUTOFF) return result;
  result.checked = true;
  if (!validStamp(stamp)) result.notes.push(`timestamp ${stamp} is not a valid UTC time`);
  else if (stamp > now) result.notes.push(`timestamp ${stamp} is in the future`);

  if (!fm) {
    result.missing.push('front-matter-end');
    return result;
  }
  if (parseCriterion(fm.criterion) === null) result.missing.push('criterion');
  if (!fm['review-repo']) result.missing.push('review-repo');
  if (!fm['review-session']) result.missing.push('review-session');
  if (!HEX40.test((fm['bound-head'] ?? fm['review-head'] ?? '').toLowerCase())) result.missing.push('review-head/bound-head');
  if (!(fm['review-reviewer'] ?? fm.from ?? '')) result.missing.push('review-reviewer/from');
  if (!LEGAL_VERDICTS.has(fm['review-verdict'])) result.missing.push('review-verdict');
  return result;
}

function parseArgs(argv) {
  const opts = { root: null, files: null, now: null, strict: argv.includes('--strict') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--strict') continue;
    if (a === '--root' || a === '--now') {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new LintError(`${a} needs a value. ${USAGE}`);
      if (a === '--now' && !STAMP.test(v)) throw new LintError(`--now must look like YYYYMMDDTHHMMZ. ${USAGE}`);
      opts[a.slice(2)] = v;
    } else if (a === '--files') {
      opts.files = [];
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opts.files.push(argv[++i]);
      if (opts.files.length === 0) throw new LintError(`--files needs at least one path. ${USAGE}`);
    } else {
      throw new LintError(`unknown argument ${a}. ${USAGE}`);
    }
  }
  return opts;
}

function defaultRoot() {
  const r = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : process.cwd();
}

function walkMarkdown(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkMarkdown(abs));
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(abs);
  }
  return out;
}

function readTarget(abs, display) {
  try {
    if (!statSync(abs).isFile()) throw new Error('not a regular file');
    return readFileSync(abs, 'utf8');
  } catch {
    throw new LintError(`cannot read file (missing, unreadable, or not a regular file): ${display}`);
  }
}

export function runCli(argv, io) {
  const strict = argv.includes('--strict');
  try {
    const opts = parseArgs(argv);
    const root = resolve(opts.root ?? defaultRoot());
    const now = opts.now ?? utcStamp();
    let targets;
    if (opts.files) {
      targets = opts.files.map((arg) => ({ display: arg, abs: isAbsolute(arg) ? arg : resolve(root, arg) }));
    } else {
      const dir = join(root, MAILBOX_DIR);
      const files = existsSync(dir) ? walkMarkdown(dir).sort() : [];
      targets = files.map((abs) => ({ display: relative(root, abs).split(sep).join('/'), abs }));
    }
    const texts = targets.map((t) => ({ ...t, text: readTarget(t.abs, t.display) }));

    let checked = 0;
    let warnings = 0;
    const lines = [];
    for (const { display, text } of texts) {
      const res = lintText(display, text, { now });
      if (res.checked) checked++;
      for (const note of res.notes) lines.push(`NOTE ${display} ${note}`);
      if (res.missing.length) {
        warnings++;
        lines.push(`WARN ${display} missing ${res.missing.join(', ')}`);
      }
    }
    lines.push(`mailbox-verdict-lint: ${checked} verdict file(s) checked since ${CUTOFF}, ${warnings} warning(s) (warn-only; --strict exits 1; old files are never rewritten, repeat a verdict that must count in a new ANSWER)`);
    io.stdout(`${lines.join('\n')}\n`);
    return strict && warnings > 0 ? 1 : 0;
  } catch (err) {
    const msg = err instanceof LintError ? err.message : `unexpected error: ${err?.code ?? err?.name ?? 'failure'}`;
    io.stderr(`mailbox-verdict-lint: ERROR ${msg}\n`);
    return strict ? 2 : 0;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = runCli(process.argv.slice(2), { stdout: (s) => process.stdout.write(s), stderr: (s) => process.stderr.write(s) });
}
