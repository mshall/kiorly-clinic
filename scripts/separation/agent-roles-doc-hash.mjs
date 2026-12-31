#!/usr/bin/env node
/**
 * A7 review round 1: content fingerprint of every aws_ssm_document in the agent-roles stack, computed OFFLINE from the .tf sources
 * (no tofu, no AWS, no state). A document's fingerprint = sha256 over its resource block text, the text of every `local.*` entry it
 * references (transitively), and the bytes of every file it reads via file("${path.module}/...") (directly or through those locals).
 * Used to (a) generate a table against a baseline git revision and (b) let a test prove each add/change classification from content.
 * The fingerprint is textual: a comment-only edit counts as a change (conservative). It is not a plan.
 *
 *   node scripts/separation/agent-roles-doc-hash.mjs --baseline <rev> > scripts/separation/fixtures/agent-roles-doc-hashes.json   (head = working tree)
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const STACK_REL = 'infra/tofu/live/staging/frankfurt/agent-roles';
const sha = (s) => createHash('sha256').update(s).digest('hex');

/** Balanced block from an opening brace: aware of strings, nested ${...} templates, heredocs and # // comments. */
function block(text, open) {
  const modes = ['code']; let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i]; const m = modes[modes.length - 1];
    if (m === 'str') {
      if (c === '\\') i++;
      else if (c === '"') modes.pop();
      else if ((c === '$' || c === '%') && text[i + 1] === '{') { if (text[i - 1] === c) continue; modes.push('tpl'); i++; depth++; }
      continue;
    }
    if (c === '"') { modes.push('str'); continue; }
    if (c === '<' && text.startsWith('<<', i)) {
      const h = /^<<-?([A-Za-z_][A-Za-z0-9_]*)\n/.exec(text.slice(i, i + 80));
      if (h) { const re = new RegExp(`^\\s*${h[1]}\\s*$`, 'm'); const rest = text.slice(i + h[0].length); const e = re.exec(rest); if (!e) throw new Error('unterminated heredoc'); i += h[0].length + e.index + e[0].length - 1; continue; }
    }
    if (c === '#' || (c === '/' && text[i + 1] === '/')) { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (m === 'tpl') modes.pop(); if (depth === 0 && modes.length === 1) return text.slice(open, i + 1); }
  }
  throw new Error('unbalanced block');
}

/** fs: { list(): string[] of file names, read(name): Buffer|null } for one revision of the stack directory. */
export function hashDocs(fs) {
  const files = fs.list(); const tf = files.filter((f) => f.endsWith('.tf'));
  const locals = new Map(); const docs = new Map();
  for (const f of tf) {
    const t = fs.read(f).toString('utf8');
    for (const m of t.matchAll(/^resource "aws_ssm_document" "([a-z0-9_]+)" \{/gm)) docs.set(m[1], block(t, m.index + m[0].length - 1));
    for (const m of t.matchAll(/^locals \{/gm)) {
      const body = block(t, m.index + m[0].length - 1).slice(1, -1);
      const re = /^\s{2}([a-z0-9_]+)\s*=\s*/gm; let prev = null; let mm;
      const marks = [];
      while ((mm = re.exec(body))) {
        // Comment lines directly above an entry belong to that entry (not to the previous one), so a comment-only edit never marks a neighbour changed.
        let st = mm.index; const lines = body.slice(0, st).split('\n'); lines.pop();
        while (lines.length && /^ {2}#/.test(lines[lines.length - 1])) { st -= lines.pop().length + 1; }
        marks.push({ name: mm[1], start: st, vstart: mm.index + mm[0].length });
      }
      marks.forEach((k, i) => locals.set(k.name, body.slice(k.start, i + 1 < marks.length ? marks[i + 1].start : body.length).trim()));
      void prev;
    }
  }
  const out = {};
  for (const [name, text] of docs) {
    const seen = new Set(); const parts = [text]; const stack = [text]; const fileSet = new Set();
    while (stack.length) {
      const t = stack.pop();
      for (const m of t.matchAll(/\blocal\.([a-z0-9_]+)/g)) if (!seen.has(m[1]) && locals.has(m[1])) { seen.add(m[1]); parts.push(locals.get(m[1])); stack.push(locals.get(m[1])); }
      for (const m of t.matchAll(/\$\{path\.module\}\/([A-Za-z0-9_.\/-]+)/g)) fileSet.add(m[1]);
    }
    // Paths may climb out of the stack directory (../../scripts/...); the fs adapter resolves them against the stack dir (git adapter: at the same revision).
    for (const f of [...fileSet].sort()) { const b = fs.read(f); if (!b) throw new Error(`unreadable file referenced by document ${name}: ${f}`); parts.push(`FILE ${f} ${sha(b)}`); }
    out[name] = sha(parts.join('\n--\n'));
  }
  return out;
}

/** Strict fixture reader: JSON.parse keeps the last of two equal keys silently, so a duplicated document row would pass unnoticed. Any duplicate key at any level throws. */
export function parseFixtureStrict(text) {
  const seen = [new Set()]; const re = /"((?:[^"\\]|\\.)*)"\s*:|[{}]/g; let m; let depth = 0; const stack = [new Set()];
  while ((m = re.exec(text))) {
    if (m[0] === '{') { depth++; stack.push(new Set()); }
    else if (m[0] === '}') { depth--; stack.pop(); }
    else { const k = stack[stack.length - 1]; if (k.has(m[1])) throw new Error(`duplicate key "${m[1]}" in fixture`); k.add(m[1]); }
  }
  void seen; void depth;
  return JSON.parse(text);
}

export const workingTreeFs = (root) => ({ list: () => readdirSync(root), read: (n) => { try { return readFileSync(path.join(root, n)); } catch { return null; } } });
export const gitFs = (repo, rev) => ({
  list: () => execFileSync('git', ['-C', repo, 'ls-tree', '--name-only', `${rev}:${STACK_REL}`], { encoding: 'utf8' }).split('\n').filter(Boolean),
  read: (n) => { try { return execFileSync('git', ['-C', repo, 'show', `${rev}:${path.posix.normalize(`${STACK_REL}/${n}`)}`], { maxBuffer: 1 << 28 }); } catch { return null; } },
});

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const i = process.argv.indexOf('--baseline'); if (i < 0) { process.stderr.write('usage: --baseline <rev>\n'); process.exit(2); }
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const base = hashDocs(gitFs(repo, process.argv[i + 1])); const head = hashDocs(workingTreeFs(path.join(repo, STACK_REL)));
  const table = {}; for (const n of Object.keys(head).sort()) table[n] = { baseline: base[n] ?? null, head: head[n] };
  process.stdout.write(JSON.stringify({ baselineRev: process.argv[i + 1], note: 'baseline = last stack commit before the 26 Dec 2026 10:16Z state write (d9004ccba); regenerate with --baseline after any stack change', documents: table }, null, 1) + '\n');
}
