#!/usr/bin/env node
// Mailbox and queue provider-key hygiene scan (Q-049). Node >= 20, stdlib only, no external tools.
//
// CLI contract (modes are mutually exclusive; no mode flag selects the default full scan):
//   (default)              Recursively scan *.md under <root>/_docs/agent-mailbox/ and <root>/_docs/agent-queue/.
//   --files <paths...>     Scan exactly the listed files (any extension or location; relative paths resolve against <root>).
//                          Missing, unreadable, or non-regular files fail closed with exit 2 before any findings print.
//   --diff <base> <head>   Scan added lines of changed *.md files under _docs/agent-mailbox/ and _docs/agent-queue/ in
//                          `git diff --unified=0 base head`; line numbers are the new-file line numbers.
//   --range <base>..<head> Alias for --diff base head (also accepts base...head).
//   --diff-base <base>     Alias for --diff base HEAD.
//   --stdin-refs           Read pre-push refs from stdin: `<local ref> <local sha> <remote ref> <remote sha>` (or 3-field
//                          `<local sha> <remote ref> <remote sha>`). Lines with an all-zero local sha (branch deletes) are
//                          ignored. Existing remote sha: added lines of the net `<remote sha> <local sha>` diff AND of every pushed commit (add-then-redact is caught). New branch
//                          (all-zero remote sha): added lines against `git merge-base` of origin/main (fallback main)
//                          with the local sha, or against the empty tree when neither ref resolves. Malformed lines or
//                          missing commit objects fail closed with exit 2. Multiple refs deduplicate by file:line.
//
// Common option:
//   --root <dir>           Root directory for default scan, `-C` directory for git in diff/stdin-refs modes, and base for
//                          relative --files paths. Default: git top-level of cwd, else cwd. Displayed file paths are the
//                          exact --files argument or the repo-relative POSIX path for default/diff/stdin-refs modes.
//
// Output and exit codes:
//   0: clean. Prints a one-line OK summary on stdout.
//   1: provider-key shape found. Prints a table of `<file>:<line>  <rule>  <masked>` to stderr, where `<masked>` is only
//      the first 6 characters of the key value plus `...<redacted>`, plus a redaction hint naming `<REDACTED_KEY>` and
//      rotation. Raw line text, full secrets, and long contiguous fragments are never printed.
//   2: usage or operational error (unreadable/missing file, invalid flags/range, non-git root in diff/stdin-refs modes,
//      git diff failure, malformed ref line). Printed on stderr without file contents or environment values.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SK = ['s', 'k'].join('');
const SCOPED_DIRS = ['_docs/agent-mailbox/', '_docs/agent-queue/'];
const USAGE_TEXT = 'usage: mailbox-secret-scan.mjs [--root <dir>] [--files <paths...> | --diff <base> <head> | --range <base>..<head> | --diff-base <base> | --stdin-refs]';

export const RULES = [
  { name: 'openai-env-assignment', re: new RegExp(`OPENAI_API_KEY\\s*=\\s*(${SK}-(?!your-key-here)[^\\s#]+)`, 'g') },
  { name: 'openai-project-key', re: new RegExp(`(?<![A-Za-z0-9_])${SK}-proj-[A-Za-z0-9_-]{20,}`, 'g') },
  { name: 'anthropic-api-key', re: new RegExp(`(?<![A-Za-z0-9_])${SK}-ant-[A-Za-z0-9_-]{20,}`, 'g') },
  { name: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b/g },
  { name: 'npm-token', re: /\bnpm_[A-Za-z0-9]{36}\b/g },
  // AWS access key id shape (long-term and temporary prefixes). Prefix is split so this file never matches itself.
  { name: 'aws-key-id', re: new RegExp(`(?<![A-Za-z0-9])(?:${['AK', 'IA'].join('')}|${['AS', 'IA'].join('')})[A-Z0-9]{16}(?![A-Za-z0-9])`, 'g'), accept: (v) => !/EXAMPLE/.test(v) },
  // PEM private key header (a header quoted in backticks as prose is not a key block); the dashes and label are split so this file never matches itself.
  { name: 'private-key-header', re: new RegExp(`(?<!\`)${'-'.repeat(5)}${['BE', 'GIN'].join('')} (?:[A-Z0-9]+ )*${['PRI', 'VATE'].join('')} ${['K', 'EY'].join('')}(?:${' BLOCK'})?${'-'.repeat(5)}`, 'g') },
  // Bounded generic rule: only a value assigned to a secret-looking name, long, mixed-class and high entropy.
  // Hex-only digests (commit SHAs, hashes), placeholders such as <REDACTED_KEY> and prose never qualify.
  {
    name: 'high-entropy-secret',
    re: /(?:secret|token|passw(?:or)?d|passwd|api[_-]?key|access[_-]?key|private[_-]?key|credential)[A-Za-z0-9_-]*["']?\s*[:=]\s*["']?([A-Za-z0-9+/_=-]{32,})/gi,
    accept: isHighEntropyValue,
  },
];

export function shannonEntropy(value) {
  const counts = new Map();
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let h = 0;
  for (const n of counts.values()) { const p = n / value.length; h -= p * Math.log2(p); }
  return h;
}

export function isHighEntropyValue(value) {
  if (value.length < 32 || /^[0-9a-f]+$/i.test(value) || /EXAMPLE/.test(value)) return false;
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/].filter((c) => c.test(value)).length;
  return classes >= 3 && shannonEntropy(value) >= 4.0;
}

export function maskValue(value) {
  return `${value.slice(0, Math.min(6, value.length))}...<redacted>`;
}

function isScopedMarkdown(file) {
  const p = file.split(sep).join('/');
  return SCOPED_DIRS.some((d) => p.startsWith(d)) && p.endsWith('.md');
}

function findOnLine(file, lineNo, text, hits) {
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(text)) !== null) {
      const value = m[1] ?? m[0];
      if (rule.accept && !rule.accept(value)) { if (m[0].length === 0) break; continue; }
      hits.push({ file, line: lineNo, rule: rule.name, masked: maskValue(value) });
      if (m[0].length === 0) break;
    }
  }
}

export function findInContent(file, content, onlyLines = null) {
  const hits = [];
  const lines = content.split(/\r?\n/);
  if (onlyLines) {
    for (const { line, text } of onlyLines) findOnLine(file, line, text, hits);
  } else {
    for (let i = 0; i < lines.length; i++) findOnLine(file, i + 1, lines[i], hits);
  }
  return hits;
}

const C_ESCAPES = { a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13 };

// git C-quotes a diff header path containing `"`, `\` or control characters even with core.quotepath=false,
// and `-z` does not change patch headers, so the quoted form is decoded back to the real path bytes.
export function unquoteGitPath(p) {
  if (!p.startsWith('"') || !p.endsWith('"') || p.length < 2) return p;
  const bytes = [];
  for (const m of p.slice(1, -1).matchAll(/\\([0-7]{3}|.)|[^\\]+/gsu)) {
    if (m[1] === undefined) bytes.push(...Buffer.from(m[0], 'utf8'));
    else if (/^[0-7]{3}$/.test(m[1])) bytes.push(parseInt(m[1], 8));
    else if (m[1] in C_ESCAPES) bytes.push(C_ESCAPES[m[1]]);
    else bytes.push(...Buffer.from(m[1], 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}

export function parseAddedLines(diffText) {
  const rows = [];
  let file = null, inHunk = false, newLine = 0;
  for (const raw of diffText.split('\n')) {
    if (raw.startsWith('diff --git ')) { file = null; inHunk = false; continue; }
    if (!inHunk && raw.startsWith('+++ ')) {
      const p = unquoteGitPath(raw.slice(4).split('\t')[0]);
      file = p === '/dev/null' ? null : (p.startsWith('b/') ? p.slice(2) : p);
      continue;
    }
    if (raw.startsWith('@@')) {
      const m = /@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
      inHunk = m !== null;
      if (m) newLine = Number(m[1]);
      continue;
    }
    if (!inHunk) continue;
    if (raw.startsWith('+')) {
      if (file && isScopedMarkdown(file)) rows.push({ file, line: newLine, text: raw.slice(1) });
      newLine++;
    } else if (raw.startsWith('-') || raw.startsWith('\\')) {
      continue;
    } else {
      newLine++;
    }
  }
  return rows;
}

class ScanError extends Error {
  constructor(message, code = 2) { super(message); this.code = code; }
}

function gitRun(root, args, input) {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', input, maxBuffer: 128 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new ScanError(`git ${args[0]} failed (verify root is a git work tree and refs exist locally; fetch first if needed)`);
  return r.stdout ?? '';
}

const DIFF_FLAGS = ['-c', 'core.quotepath=false', '-c', 'diff.noprefix=false', '-c', 'diff.mnemonicPrefix=false'];

// F2: every commit being pushed is scanned, so add-then-redact or add-then-delete in one push cannot leak history.
function perCommitAddedRows(root, revArgs) {
  const out = gitRun(root, [...DIFF_FLAGS, 'log', '-p', '--root', '--no-merges', '--format=', '--unified=0', '--no-color', '--no-ext-diff', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/', ...revArgs, '--']);
  return parseAddedLines(out);
}

function diffAddedRows(root, base, head) {
  const diff = gitRun(root, [...DIFF_FLAGS, 'diff', '--unified=0', '--no-color', '--no-ext-diff', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/', base, head, '--']);
  return parseAddedLines(diff);
}

function ensureCommit(root, sha) {
  gitRun(root, ['cat-file', '-e', `${sha}^{commit}`]);
}

function walkMarkdown(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { throw new ScanError(`cannot read directory ${dir}`); }
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walkMarkdown(p, out);
    else if (e.isFile() && e.name.endsWith('.md')) out.push(p);
  }
  return out;
}

function defaultRootFromGit(cwd) {
  const r = spawnSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : cwd;
}

function parseArgs(argv) {
  const opts = { mode: 'default', files: [], root: undefined, base: undefined, head: undefined, rootExplicit: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') {
      if (opts.rootExplicit || i + 1 >= argv.length) throw new ScanError(`--root needs one directory argument\n${USAGE_TEXT}`);
      opts.root = argv[++i]; opts.rootExplicit = true;
    } else if (a === '--files') {
      if (opts.mode !== 'default') throw new ScanError(`--files cannot combine with another scan mode\n${USAGE_TEXT}`);
      opts.mode = 'files';
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opts.files.push(argv[++i]);
      if (opts.files.length === 0) throw new ScanError(`--files needs at least one file path\n${USAGE_TEXT}`);
    } else if (a === '--diff') {
      if (opts.mode !== 'default' || i + 2 >= argv.length) throw new ScanError(`--diff needs <base> <head> and no other scan mode\n${USAGE_TEXT}`);
      opts.mode = 'diff'; opts.base = argv[++i]; opts.head = argv[++i];
    } else if (a === '--range') {
      if (opts.mode !== 'default' || i + 1 >= argv.length) throw new ScanError(`--range needs <base>..<head> and no other scan mode\n${USAGE_TEXT}`);
      const spec = argv[++i];
      const parts = spec.includes('...') ? spec.split('...') : spec.split('..');
      if (parts.length !== 2 || !parts[0] || !parts[1]) throw new ScanError(`invalid --range '${spec}' (expected base..head)`);
      opts.mode = 'diff'; opts.base = parts[0]; opts.head = parts[1];
    } else if (a === '--diff-base') {
      if (opts.mode !== 'default' || i + 1 >= argv.length) throw new ScanError(`--diff-base needs <base> and no other scan mode\n${USAGE_TEXT}`);
      opts.mode = 'diff'; opts.base = argv[++i]; opts.head = 'HEAD';
    } else if (a === '--stdin-refs') {
      if (opts.mode !== 'default') throw new ScanError(`--stdin-refs cannot combine with another scan mode\n${USAGE_TEXT}`);
      opts.mode = 'stdin-refs';
    } else {
      throw new ScanError(`unknown argument '${a}'\n${USAGE_TEXT}`);
    }
  }
  return opts;
}

function parseRefsInput(text) {
  const isZero = (s) => /^0+$/.test(s);
  const out = [];
  let idx = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    idx++;
    const f = line.split(/\s+/);
    const lsha = f.length === 4 ? f[1] : f.length === 3 ? f[0] : undefined;
    const rsha = f.length === 4 ? f[3] : f.length === 3 ? f[2] : undefined;
    if (!lsha || !rsha || !/^[0-9a-f]{40,64}$/i.test(lsha) || !/^[0-9a-f]{40,64}$/i.test(rsha)) {
      throw new ScanError(`malformed pre-push ref line ${idx} (expected 4-field ref/sha line with hex object ids)`);
    }
    if (isZero(lsha)) continue;
    out.push({ lsha, rsha, isNew: isZero(rsha) });
  }
  return out;
}

function rowsForRefs(root, stdinText) {
  const refs = parseRefsInput(stdinText);
  const all = [];
  const seenRef = new Set();
  const mergeBaseCandidates = ['origin/main', 'main'];
  const excludeMain = [];
  for (const cand of mergeBaseCandidates) {
    try { gitRun(root, ['rev-parse', '--verify', '--quiet', `${cand}^{commit}`]); excludeMain.push(`^${cand}`); break; } catch { /* next */ }
  }
  for (const r of refs) {
    const key = `${r.lsha}:${r.rsha}`;
    if (seenRef.has(key)) continue;
    seenRef.add(key);
    ensureCommit(root, r.lsha);
    if (!r.isNew) {
      ensureCommit(root, r.rsha);
      all.push(...diffAddedRows(root, r.rsha, r.lsha));
      all.push(...perCommitAddedRows(root, [r.lsha, `^${r.rsha}`, ...excludeMain]));
    } else {
      let base = null;
      for (const cand of mergeBaseCandidates) {
        try {
          const mb = gitRun(root, ['merge-base', cand, r.lsha]).trim();
          if (mb) { base = mb; break; }
        } catch { /* try next fallback ref */ }
      }
      if (!base) base = gitRun(root, ['hash-object', '-t', 'tree', '--stdin'], '').trim();
      all.push(...diffAddedRows(root, base, r.lsha));
      all.push(...perCommitAddedRows(root, [r.lsha, ...(base.startsWith('4b825dc') ? [] : [`^${base}`])]));
    }
  }
  return all;
}

export function runCli(argv, io = { stdin: () => '', stdout: (s) => process.stdout.write(s), stderr: (s) => process.stderr.write(s) }) {
  try {
    const opts = parseArgs(argv);
    const root = resolve(opts.root ?? defaultRootFromGit(process.cwd()));
    if (!existsSync(root) || !statSync(root).isDirectory()) throw new ScanError(`root directory is not accessible: ${root}`);
    const toRel = (p) => relative(root, p).split(sep).join('/');
    let hits = [];

    if (opts.mode === 'files') {
      const contents = [];
      for (const arg of opts.files) {
        const abs = isAbsolute(arg) ? arg : resolve(root, arg);
        try {
          if (!statSync(abs).isFile()) throw new Error('not a regular file');
          contents.push({ display: arg, text: readFileSync(abs, 'utf8') });
        } catch {
          throw new ScanError(`cannot read file (missing, unreadable, or not a regular file): ${arg}`);
        }
      }
      for (const c of contents) hits.push(...findInContent(c.display, c.text));
    } else if (opts.mode === 'default') {
      const files = [];
      for (const sub of SCOPED_DIRS) {
        const dir = join(root, sub);
        if (existsSync(dir)) files.push(...walkMarkdown(dir));
      }
      files.sort();
      for (const abs of files) {
        let text;
        try { text = readFileSync(abs, 'utf8'); } catch { throw new ScanError(`cannot read file ${toRel(abs)}`); }
        hits.push(...findInContent(toRel(abs), text));
      }
    } else if (opts.mode === 'diff') {
      gitRun(root, ['rev-parse', '--is-inside-work-tree']);
      const byFile = new Map();
      for (const row of diffAddedRows(root, opts.base, opts.head)) {
        if (!byFile.has(row.file)) byFile.set(row.file, []);
        byFile.get(row.file).push({ line: row.line, text: row.text });
      }
      for (const [file, lines] of byFile) hits.push(...findInContent(file, '', lines));
    } else if (opts.mode === 'stdin-refs') {
      gitRun(root, ['rev-parse', '--is-inside-work-tree']);
      const byFile = new Map();
      for (const row of rowsForRefs(root, io.stdin())) {
        const key = `${row.file}:${row.line}:${row.text}`;
        if (byFile.has(key)) continue;
        byFile.set(key, row);
      }
      const grouped = new Map();
      for (const row of byFile.values()) {
        if (!grouped.has(row.file)) grouped.set(row.file, []);
        grouped.get(row.file).push({ line: row.line, text: row.text });
      }
      for (const [file, lines] of grouped) hits.push(...findInContent(file, '', lines));
    }

    hits.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.rule.localeCompare(b.rule));
    if (hits.length > 0) {
      const out = [
        `mailbox-secret-scan: ${hits.length} provider-key hit(s) found — push/commit blocked`,
        ...hits.map((h) => `${h.file}:${h.line}  ${h.rule}  ${h.masked}`),
        'Redaction hint: replace the value with <REDACTED_KEY> (example: OPENAI_API_KEY=<REDACTED_KEY>) and rotate the key in the provider dashboard immediately if it is real.',
      ].join('\n');
      io.stderr(`${out}\n`);
      return 1;
    }
    io.stdout('mailbox-secret-scan: OK — no provider-key shapes found\n');
    return 0;
  } catch (err) {
    const msg = err instanceof ScanError ? err.message : `unexpected scanner error: ${err?.code ?? err?.name ?? 'failure'}`;
    io.stderr(`mailbox-secret-scan: ${msg}\n`);
    return err instanceof ScanError ? err.code : 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = runCli(process.argv.slice(2), { stdin: () => readFileSync(0, 'utf8'), stdout: (s) => process.stdout.write(s), stderr: (s) => process.stderr.write(s) });
}
