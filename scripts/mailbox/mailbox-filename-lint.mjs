#!/usr/bin/env node
// Mailbox filename linter (Q-538). Node >= 20, standard library only. Read-only: it only reads directory entries and
// file metadata; it never opens, rewrites, renames or deletes a mailbox file, and it is not wired into any CI job or gate.
//
// Every `*.md` file directly or recursively under `<root>/_docs/agent-mailbox/` must be named
//   <UTC>-<from>-to-<to>-<TYPE>-<slug>.md
// where
//   <UTC>   YYYYMMDDTHHMMZ and a real calendar instant (for example 20261229T0100Z)
//   <from>  lowercase kebab agent name: [a-z0-9]+(-[a-z0-9]+)*
//   -to-    literal delimiter between sender and recipient list
//   <to>    one or more lowercase kebab recipients, joined with hyphens (for example kimi or kimi-deepseek)
//   <TYPE>  an uppercase message-type token, at least two characters: [A-Z][A-Z0-9_]+ (REQUEST, ANSWER, FYI, ORDER,
//           QUEUE, REVIEW, APPROVE, CHANGES_REQUESTED, ...); any new uppercase type is accepted, no frozen allowlist
//   <slug>  one or more hyphen-separated tokens of letters, digits or underscore: [A-Za-z0-9_]+(-[A-Za-z0-9_]+)*
//           (an uppercase review verdict such as -CHANGES_REQUESTED is allowed at the end of the slug)
//
// The parser finds the first `-to-` after the timestamp: everything before it is <from>, and the first uppercase token
// after it is <TYPE> (recipients before it, slug after it). This keeps multi-recipient names such as
// `...-to-kimi-deepseek-ANSWER-...` unambiguous.
//
// The three known non-message documents in the mailbox directory (README.md, COORDINATION_BOARD.md,
// CURSOR_REINTEGRATION.md) are exempt only in a directory scan and are counted as `exempt`; `--files` always checks
// exactly the paths it is given. Old off-pattern names are reported, never renamed (report only).
//
// Usage: node scripts/mailbox/mailbox-filename-lint.mjs [--root <dir>] [--files <paths...>] [--warn] [--quiet]
//   (default)     scan `<root>/_docs/agent-mailbox/**/*.md`; root is the git top-level of cwd, else cwd
//   --files       check exactly the listed files (relative paths resolve against <root>); exemptions do not apply
//   --warn        report off-pattern names but exit 0 (report-only mode)
//   --quiet       print only the summary line
// Output: `OFF-PATTERN <path> <reason>` per offending name, `EXEMPT <path> ...` for the exempt documents, then one
// summary line with the checked, on-pattern, off-pattern and exempt counts.
// Exit: 0 no off-pattern names (or --warn), 1 at least one off-pattern name, 2 usage or read error.

import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const MAILBOX_DIR = '_docs/agent-mailbox';
export const EXEMPT_NAMES = Object.freeze(['README.md', 'COORDINATION_BOARD.md', 'CURSOR_REINTEGRATION.md']);
const STAMP = /^\d{8}T\d{4}Z$/;
const HEAD = /^([0-9]{8}T[0-9]{4}Z)-(.+)\.md$/;
const PREFIX = /^[0-9]{8}T[0-9]{4}Z-/;
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TYPE = /^[A-Z][A-Z0-9_]+$/;
const SLUG_PART = /^[A-Za-z0-9_]+$/;
const USAGE = 'usage: mailbox-filename-lint.mjs [--root <dir>] [--files <paths...>] [--warn] [--quiet]';

class LintError extends Error {}

/** True when `stamp` is a YYYYMMDDTHHMMZ string naming a real UTC calendar instant. */
export function isValidUtcStamp(stamp) {
  if (typeof stamp !== 'string' || !STAMP.test(stamp)) return false;
  const [y, mo, d, h, mi] = [stamp.slice(0, 4), stamp.slice(4, 6), stamp.slice(6, 8), stamp.slice(9, 11), stamp.slice(11, 13)].map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d && t.getUTCHours() === h && t.getUTCMinutes() === mi;
}

/**
 * Check one mailbox file name (a basename, or any bare name) against the pattern.
 * @param {string} name file name, for example `20261229T0100Z-deepseek-to-kimi-REQUEST-review-pr-1.md`
 * @returns {{ok: true, fields: {stamp: string, from: string, to: string, type: string, slug: string}} | {ok: false, reason: string}}
 */
export function lintFilename(name) {
  if (typeof name !== 'string' || name === '') return { ok: false, reason: 'empty name' };
  if (!name.endsWith('.md')) return { ok: false, reason: 'does not end with .md' };
  const head = HEAD.exec(name);
  if (!head) {
    if (!PREFIX.test(name)) return { ok: false, reason: 'missing YYYYMMDDTHHMMZ- prefix' };
    return { ok: false, reason: 'does not fit <UTC>-<from>-to-<to>-<TYPE>-<slug>.md' };
  }
  const stamp = head[1];
  if (!isValidUtcStamp(stamp)) return { ok: false, reason: `${stamp} is not a valid UTC timestamp` };

  const rest = head[2];
  const delimiter = rest.indexOf('-to-');
  if (delimiter < 0) return { ok: false, reason: 'missing -to- delimiter' };
  const from = rest.slice(0, delimiter);
  if (!KEBAB.test(from)) return { ok: false, reason: `invalid from "${from}" (expected lowercase kebab)` };

  const parts = rest.slice(delimiter + 4).split('-');
  const typeIndex = parts.findIndex((p) => TYPE.test(p));
  if (typeIndex < 0) return { ok: false, reason: 'missing <TYPE> (uppercase token) after -to-' };
  const recipients = parts.slice(0, typeIndex);
  if (recipients.length === 0) return { ok: false, reason: 'missing <to> recipient' };
  const to = recipients.join('-');
  if (!KEBAB.test(to)) return { ok: false, reason: `invalid to "${to}" (expected lowercase kebab)` };

  const type = parts[typeIndex];
  const slugParts = parts.slice(typeIndex + 1);
  if (slugParts.length === 0) return { ok: false, reason: 'missing <slug> after <TYPE>' };
  const slug = slugParts.join('-');
  if (!slugParts.every((p) => SLUG_PART.test(p))) {
    return { ok: false, reason: `invalid slug "${slug}" (expected tokens of letters, digits or underscore)` };
  }
  return { ok: true, fields: { stamp, from, to, type, slug } };
}

function parseArgs(argv) {
  const opts = { root: null, files: null, warn: false, quiet: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--warn') opts.warn = true;
    else if (a === '--quiet') opts.quiet = true;
    else if (a === '--root') {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new LintError(`--root needs a value. ${USAGE}`);
      opts.root = v;
    } else if (a === '--files') {
      opts.files = [];
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opts.files.push(argv[++i]);
      if (opts.files.length === 0) throw new LintError(`--files needs at least one path. ${USAGE}`);
    } else throw new LintError(`unknown argument ${a}. ${USAGE}`);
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

/** Run the CLI; exported so tests can call it in-process with captured io. */
export function runCli(argv, io) {
  if (argv.includes('--help') || argv.includes('-h')) {
    io.stdout(`${USAGE}\n`);
    io.stdout('Check every *.md name under _docs/agent-mailbox/ against <UTC>-<from>-to-<to>-<TYPE>-<slug>.md.\n');
    io.stdout('Read-only: reports names, never renames. Exit 0 clean, 1 off-pattern names, 2 usage or read error; --warn exits 0.\n');
    return 0;
  }
  try {
    const opts = parseArgs(argv);
    const root = resolve(opts.root ?? defaultRoot());
    if (opts.root !== null && (!existsSync(root) || !statSync(root).isDirectory())) throw new LintError(`root directory not found: ${opts.root}`);

    const targets = [];
    let exempted = 0;
    const lines = [];
    if (opts.files) {
      for (const arg of opts.files) {
        const abs = isAbsolute(arg) ? arg : resolve(root, arg);
        let regular = false;
        try { regular = statSync(abs).isFile(); } catch { regular = false; }
        if (!regular) throw new LintError(`cannot read file (missing, unreadable, or not a regular file): ${arg}`);
        targets.push({ display: arg, name: basename(abs) });
      }
    } else {
      const dir = join(root, MAILBOX_DIR);
      if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new LintError(`mailbox directory not found: ${MAILBOX_DIR} under ${root}`);
      for (const abs of walkMarkdown(dir).sort()) {
        const display = relative(root, abs).split(sep).join('/');
        if (dirname(abs) === dir && EXEMPT_NAMES.includes(basename(abs))) {
          exempted++;
          if (!opts.quiet) lines.push(`EXEMPT ${display} known non-message mailbox document`);
          continue;
        }
        targets.push({ display, name: basename(abs) });
      }
    }

    let checked = 0;
    let offPattern = 0;
    for (const t of targets) {
      checked++;
      const res = lintFilename(t.name);
      if (!res.ok) {
        offPattern++;
        if (!opts.quiet) lines.push(`OFF-PATTERN ${t.display} ${res.reason}`);
      }
    }
    lines.push(`mailbox-filename-lint: checked ${checked} name(s), on-pattern ${checked - offPattern}, off-pattern ${offPattern}, exempt ${exempted} (report only: no file is renamed)`);
    io.stdout(`${lines.join('\n')}\n`);
    return offPattern > 0 && !opts.warn ? 1 : 0;
  } catch (err) {
    const msg = err instanceof LintError ? err.message : `unexpected error: ${err?.code ?? err?.name ?? 'failure'}`;
    io.stderr(`mailbox-filename-lint: ERROR ${msg}\n`);
    return 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = runCli(process.argv.slice(2), { stdout: (s) => process.stdout.write(s), stderr: (s) => process.stderr.write(s) });
}
