#!/usr/bin/env node
// Docs relative-link checker (Q-537). Read-only: it never writes, renames or edits anything,
// and it is NOT wired into CI. It reports relative Markdown links whose target does not exist.
//
// Usage: node scripts/docs/check-relative-links.mjs <file-or-dir> [<file-or-dir> ...] [--json] [--quiet]
//   A directory is walked recursively for *.md files. Paths are resolved relative to the current directory.
//   Only relative targets are checked: http(s)://, mailto:, tel:, data:, //host and root-absolute (/...)
//   targets, and pure #anchors, are skipped. Targets are resolved against the directory of the file that
//   links them; the #fragment / ?query part is stripped before the existence check; %XX escapes are decoded.
//   Links inside fenced code blocks and inline code spans are ignored.
// Exit: 0 no broken relative link, 1 at least one broken relative link, 2 usage or unreadable path.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP_SCHEME = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/** True when a link target is not a relative file reference (external, in-page anchor or root-absolute). */
export function isRelativeTarget(target) {
  const t = String(target ?? '').trim();
  if (!t || t.startsWith('#')) return false;
  if (t.startsWith('/')) return false;
  if (SKIP_SCHEME.test(t)) return false;
  return true;
}

/** Strip a trailing #fragment and ?query and decode %XX escapes. Angle brackets around the target are removed. */
export function normalizeTarget(raw) {
  let t = String(raw ?? '').trim();
  if (t.startsWith('<') && t.endsWith('>')) t = t.slice(1, -1).trim();
  t = t.replace(/[#?].*$/, '');
  try { t = decodeURIComponent(t); } catch { /* keep the raw text when the escape is malformed */ }
  return t;
}

/** Remove fenced code blocks and inline code spans so code examples do not count as links. */
export function stripCode(text) {
  const lines = String(text ?? '').split('\n');
  const out = [];
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fence === null) {
      if (m) { fence = m[1][0].repeat(m[1].length); out.push(''); continue; }
      out.push(line.replace(/`+[^`]*`+/g, ''));
    } else {
      out.push('');
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
    }
  }
  return out;
}

/** A reference definition value counts as a link path only when it looks like one; `[note]: n/a (prose)` is an annotation. */
export function pathLikeReferenceTarget(raw) {
  let t = String(raw ?? '').trim();
  if (t.startsWith('<') && t.endsWith('>')) t = t.slice(1, -1).trim();
  if (!isRelativeTarget(t)) return false;
  if (t.startsWith('./') || t.startsWith('../') || t.endsWith('/')) return true;
  const clean = t.replace(/[#?].*$/, '');
  if (/\.[A-Za-z0-9]{1,8}$/.test(clean)) return true;
  const first = clean.split('/')[0];
  return clean.includes('/') && first.length > 1; // reject prose like "n/a"; keep "sub/dir"
}

/** Extract inline and reference-definition link targets from markdown text, with 1-based line numbers. */
export function extractLinks(text) {
  const lines = stripCode(text);
  const links = [];
  const seen = new Set();
  const add = (lineNo, target) => {
    const t = String(target ?? '').trim();
    if (!t) return;
    const key = `${lineNo}\u0000${t}`;
    if (seen.has(key)) return;
    seen.add(key);
    links.push({ line: lineNo, target: t, relative: isRelativeTarget(t) });
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Inline links and images: [text](target "title") or [text](<target with spaces> "title").
    const re = /!?\[[^\]]*\]\(\s*(<[^>\n]*>|[^)\s]+)(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/g;
    let m;
    while ((m = re.exec(line)) !== null) add(i + 1, m[1]);
    // Reference definitions: [id]: target "title".
    const def = /^\s{0,3}\[(?!\^)[^\]]+\]:\s*(<[^>\n]*>|\S+)/.exec(line); // [^id]: is a footnote, not a link
    if (def && pathLikeReferenceTarget(def[1])) add(i + 1, def[1]);
  }
  return links;
}

/** Check one markdown file. Returns { file, linksChecked, links: [...], broken: [...] }. */
export function checkFile(file, displayFile = file) {
  const text = readFileSync(file, 'utf8');
  const base = dirname(resolve(file));
  const links = extractLinks(text).filter((l) => l.relative).map((l) => {
    const clean = normalizeTarget(l.target);
    const resolved = resolve(base, clean);
    return { line: l.line, target: l.target, resolved, ok: clean !== '' && existsSync(resolved) };
  });
  return {
    file: displayFile,
    linksChecked: links.length,
    links,
    broken: links.filter((l) => !l.ok).map((l) => ({ file: displayFile, line: l.line, target: l.target, resolved: l.resolved })),
  };
}

/** Expand a path argument (file or directory) to markdown files; regular files are accepted as given. */
export function collectMarkdown(paths, cwd = process.cwd()) {
  const files = [];
  const walk = (abs) => {
    if (statSync(abs).isDirectory()) {
      for (const entry of readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (entry.name.startsWith('.')) continue;
        walk(join(abs, entry.name));
      }
    } else if (abs.toLowerCase().endsWith('.md') || abs.toLowerCase().endsWith('.mdx')) {
      files.push(abs);
    }
  };
  for (const p of paths) walk(resolve(cwd, p));
  return [...new Set(files)];
}

/** Check all markdown files under the given paths. Returns the aggregate report. */
export function checkPaths(paths, cwd = process.cwd()) {
  const files = collectMarkdown(paths, cwd);
  const results = files.map((f) => checkFile(f, relative(cwd, f) || f));
  const broken = results.flatMap((r) => r.broken);
  return {
    filesChecked: results.length,
    linksChecked: results.reduce((n, r) => n + r.linksChecked, 0),
    broken,
    results,
  };
}

/** Print a human summary; or the JSON report when json is true. Returns nothing. */
export function formatReport(report, { json = false, quiet = false } = {}) {
  if (json) return JSON.stringify(report, null, 2);
  const lines = [];
  lines.push(`checked ${report.linksChecked} relative links in ${report.filesChecked} markdown file(s); broken ${report.broken.length}`);
  for (const b of report.broken) lines.push(`BROKEN ${b.file}:${b.line} -> ${b.target} (resolved: ${b.resolved})`);
  if (!quiet || report.broken.length > 0) return lines.join('\n');
  return '';
}

export function parseArgs(argv) {
  const args = { paths: [], json: false, quiet: false, bad: [] };
  for (const a of argv) {
    if (a === '--json') args.json = true;
    else if (a === '--quiet') args.quiet = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else if (a.startsWith('-')) args.bad.push(a);
    else args.paths.push(a);
  }
  return args;
}

export function main(argv = process.argv.slice(2), cwd = process.cwd()) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log('usage: node scripts/docs/check-relative-links.mjs <file-or-dir> [<file-or-dir> ...] [--json] [--quiet]');
    return 0;
  }
  if (args.bad.length > 0 || args.paths.length === 0) {
    console.error(`usage: node scripts/docs/check-relative-links.mjs <file-or-dir> [<file-or-dir> ...] [--json] [--quiet]${args.bad.length ? ` (unknown flag: ${args.bad[0]})` : ''}`);
    return 2;
  }
  let report;
  try {
    report = checkPaths(args.paths, cwd);
  } catch (e) {
    console.error(`error: ${e.message}`);
    return 2;
  }
  process.stdout.write(formatReport(report, args) + '\n');
  return report.broken.length > 0 ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
