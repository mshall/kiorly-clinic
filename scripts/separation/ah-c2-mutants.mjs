#!/usr/bin/env node
// AH-C2 mutation harness (Q-901). Dev tool, NOT a test and NOT part of CI: it derives mutants MECHANICALLY (every operator,
// literal, branch and field of the touched logic) and runs the AH-C2 tests against each one in a SCRATCH COPY.
// Read-only toward the repository: it copies `scripts/separation` and `_docs/separation` to --scratch (an absolute path
// outside any git work tree) and only ever edits the copies. No network, no database, no secrets.
//
//   node scripts/separation/ah-c2-mutants.mjs --scratch /abs/dir [--workers 3] [--only manifest|code] [--base origin/main] [--rerun prior-report.json] [--list] [--out report.json]
//
// Mutant families
//   manifest: every leaf and field of rows 7, 11 and 13 and of candidate.repos (numbers +-1, string empty / suffix / digit
//             runs +-1 / clause deletion / token swaps, booleans, null, array element removed / added / swapped, object key
//             removed / renamed, check operator cycled).
//   code:     EVERY line that this change adds or edits in the three touched scripts (ah-c2-record-provenance.mjs,
//             ah-c2-verify.mjs, ah-c2-evidence-record.mjs), taken mechanically from `git diff -U0` against --base (default
//             origin/main's merge base); no line is picked by a text pattern, so none can be skipped. Operators per line:
//             comparison and logical operators, unary not, null/undefined, boolean and integer literals, string literals,
//             regex literals, the text AND the ${expressions} of template literals, every/some, sort removed, predicate calls
//             negated, ternary conditions forced, branch condition forced true/false, statement deletion, array element removal.
//             The report lists, per file, the picked lines and the picked lines that produced no mutant (comments, imports).
// Stages per mutant: A fast test set with the full-row pin tests skipped; B the full AH-C2 set with the pin tests skipped;
// C the full set with the pin tests. killedA / killedB are killed by behaviour or readable assertions; killedPinOnly only by
// the full-row pin; survived is reported with its description. Syntax-invalid mutants are counted separately, never as killed.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const SKIP_PIN = 'equals its full pin';
const FAST = ['ah-c2-open-definitions', 'ah-c2-verify-c07-db', 'ah-c2-verify-c07-bounds', 'ah-c2-verify', 'ah-c2-verify-class', 'ah-c2-verify-r7-unclassed-snapshot', 'ah-c2-evidence-record'];
const MANIFEST_ROWS = [7, 11, 13];
const CODE_FILES = ['ah-c2-record-provenance.mjs', 'ah-c2-verify.mjs', 'ah-c2-evidence-record.mjs'];
const CODE_TARGETS = CODE_FILES.map((file) => ({ file }));

// New-side line numbers added or changed in `file` since the merge base with `base` (working tree included), from git itself.
export function changedLines(file, base) {
  const mb = spawnSync('git', ['merge-base', base, 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  if (mb.status !== 0) throw new Error(`git merge-base ${base} HEAD failed`);
  const d = spawnSync('git', ['diff', '-U0', mb.stdout.trim(), '--', `scripts/separation/${file}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (d.status !== 0) throw new Error(`git diff failed for ${file}`);
  const set = new Set();
  for (const m of d.stdout.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1]); const n = m[2] === undefined ? 1 : Number(m[2]);
    for (let i = 0; i < n; i += 1) set.add(start + i);
  }
  return set;
}

// ------------------------------------------------------------------ manifest mutants
const clone = (o) => JSON.parse(JSON.stringify(o));
const HEXSHA = 'a'.repeat(40);
const TOKEN_SWAPS = [[/\bnever\b/, 'always'], [/\bno\b/, 'any'], [/\bat least\b/, 'at most'], [/\bat most\b/, 'at least'], [/\bonly\b/, 'also'], [/\bLOCAL\b/, 'LIVE'], [/\bTEST\b/, 'LIVE'], [/\bshrink\b/, 'grow'], [/\bnot\b/, 'now'], [/\bUNVERIFIED\b/, 'VERIFIED'], [/\bOPEN\b/, 'CLOSED']];

function stringVariants(s) {
  const out = new Map();
  const put = (label, v) => { if (v !== s) out.set(`${label}`, v); };
  put('empty', '');
  put('suffix', `${s}X`);
  [...s.matchAll(/\d+/g)].forEach((m, i) => {
    put(`digits#${i}+1`, s.slice(0, m.index) + String(Number(m[0]) + 1) + s.slice(m.index + m[0].length));
    put(`digits#${i}-1`, s.slice(0, m.index) + String(Math.max(0, Number(m[0]) - 1)) + s.slice(m.index + m[0].length));
  });
  TOKEN_SWAPS.forEach(([re, to], i) => { if (re.test(s)) put(`swap#${i}`, s.replace(re, to)); });
  if (s.length > 30) {
    const parts = s.split(/(; |, )/);
    for (let i = 0; i < parts.length; i += 2) {
      const rest = parts.filter((_, j) => j !== i && j !== i + 1 && !(i === parts.length - 1 && j === i - 1));
      put(`clause#${i / 2}-deleted`, rest.join(''));
    }
  }
  return out;
}
const OPS = ['==', '>=', '<=', '!=', '<', '>'];

export function manifestMutants(manifest) {
  const mutants = [];
  const add = (id, desc, fn) => mutants.push({ family: 'manifest', id, desc, apply: (m) => { fn(m); return m; } });
  const at = (m, path) => path.reduce((o, k) => o[k], m);
  const rowIdx = (m, id) => m.rows.findIndex((r) => r.id === id);
  function visit(path, node, rid) {
    const label = path.join('.');
    const set = (m, v) => { const parent = at(m, path.slice(0, -1)); parent[path[path.length - 1]] = v; };
    if (typeof node === 'number') {
      add(`${label}+1`, `${label} ${node} -> ${node + 1}`, (m) => set(m, node + 1));
      add(`${label}-1`, `${label} ${node} -> ${node - 1}`, (m) => set(m, node - 1));
    } else if (typeof node === 'string') {
      const isOp = path[path.length - 1] === 'op';
      if (isOp) OPS.filter((o) => o !== node).forEach((o) => add(`${label}=>${o}`, `${label} op ${node} -> ${o}`, (m) => set(m, o)));
      else for (const [k, v] of stringVariants(node)) add(`${label}:${k}`, `${label} string ${k}`, (m) => set(m, v));
    } else if (typeof node === 'boolean') {
      add(`${label}!`, `${label} ${node} -> ${!node}`, (m) => set(m, !node));
    } else if (node === null) {
      add(`${label}:null->x`, `${label} null -> "x"`, (m) => set(m, 'x'));
    } else if (Array.isArray(node)) {
      node.forEach((_, i) => add(`${label}[${i}]-removed`, `${label} element ${i} removed`, (m) => set(m, node.filter((__, j) => j !== i))));
      const extra = node.length === 0 ? { agent: 'x', session: 'y' } : typeof node[0] === 'string' ? 'LIVE' : clone(node[0]);
      add(`${label}+elem`, `${label} element added`, (m) => set(m, [...node, extra]));
      if (node.length > 1) add(`${label}-swap`, `${label} first two swapped`, (m) => set(m, [node[1], node[0], ...node.slice(2)]));
      if (node.length > 0 && typeof node[0] === 'string') for (const v of ['LOCAL', 'TEST', 'MEASURED', 'FIXTURE_TESTED', 'DEPLOYED']) if (!node.includes(v)) add(`${label}+${v}`, `${label} adds ${v}`, (m) => set(m, [...node, v]));
      node.forEach((v, i) => visit([...path, i], v, rid));
    } else if (node && typeof node === 'object') {
      for (const k of Object.keys(node)) {
        add(`${label}.${k}-key-removed`, `${label} key ${k} removed`, (m) => { delete at(m, path)[k]; });
        add(`${label}.${k}-key-renamed`, `${label} key ${k} renamed`, (m) => { const o = at(m, path); o[`${k}X`] = o[k]; delete o[k]; });
        visit([...path, k], node[k], rid);
      }
    }
  }
  for (const id of MANIFEST_ROWS) {
    const i = rowIdx(manifest, id);
    visit(['rows', i], manifest.rows[i], id);
    add(`row${id}.evidence+ref`, `row ${id} evidence gains a reference`, (m) => { m.rows[i].evidence.push({ file: 'evidence/x.json', sha256: 'b'.repeat(64) }); });
    add(`row${id}.verifiers+one`, `row ${id} verifiers gains one`, (m) => { m.rows[i].verifiers.push({ agent: 'kimi', session: 'kimi-x' }); });
    add(`row${id}.id-swapped`, `row ${id} id changed`, (m) => { m.rows[i].id = 99; });
  }
  for (const repo of Object.keys(manifest.candidate.repos)) add(`candidate.${repo}.sha-set`, `candidate ${repo} sha set`, (m) => { m.candidate.repos[repo].sha = HEXSHA; });
  return mutants;
}

// ------------------------------------------------------------------ code mutants
// Protected spans (string, template and regex literals) found by a small scanner that honours nesting: a template literal
// may contain ${expressions} that contain further strings and templates.
const REGEX_LITERAL = /(?<=[=(,:]\s*)\/(?:\\.|[^/\\\n])+\/[a-z]*/y;
function endOfQuoted(s, i, q) { for (let j = i + 1; j < s.length; j += 1) { if (s[j] === '\\') j += 1; else if (s[j] === q) return j; } return -1; }
function endOfBraces(s, open) { // s[open] is '{' of a ${ ; returns the index of the matching '}'
  let d = 0;
  for (let j = open; j < s.length; j += 1) {
    const c = s[j];
    if (c === '\'') { const e = endOfQuoted(s, j, '\''); if (e < 0) return -1; j = e; }
    else if (c === '`') { const e = endOfTemplate(s, j); if (e < 0) return -1; j = e; }
    else if (c === '{') d += 1;
    else if (c === '}') { d -= 1; if (d === 0) return j; }
  }
  return -1;
}
function endOfTemplate(s, i) { // s[i] is the opening backtick; returns the index of the closing one
  for (let j = i + 1; j < s.length; j += 1) {
    if (s[j] === '\\') j += 1;
    else if (s[j] === '`') return j;
    else if (s[j] === '$' && s[j + 1] === '{') { const e = endOfBraces(s, j + 1); if (e < 0) return -1; j = e; }
  }
  return -1;
}
function protectedSpans(code) {
  const out = [];
  for (let i = 0; i < code.length; i += 1) {
    const c = code[i]; let e = -1;
    if (c === '\'') e = endOfQuoted(code, i, '\'');
    else if (c === '`') e = endOfTemplate(code, i);
    else if (c === '/') { REGEX_LITERAL.lastIndex = i; const m = REGEX_LITERAL.exec(code); if (m) e = i + m[0].length - 1; }
    if (e >= 0) { out.push([i, e + 1]); i = e; }
  }
  return out;
}
function segments(line) {
  const commentAt = (() => { let inS = null; for (let i = 0; i < line.length; i += 1) { const c = line[i]; if (inS) { if (c === '\\') i += 1; else if (c === inS) inS = null; } else if (c === '\'' || c === '`') inS = c; else if (c === '/' && line[i + 1] === '/' && !/[=(,:]\s*$/.test(line.slice(0, i))) return i; } return -1; })();
  const code = commentAt >= 0 ? line.slice(0, commentAt) : line;
  const tail = commentAt >= 0 ? line.slice(commentAt) : '';
  const parts = []; let last = 0;
  for (const [from, to] of protectedSpans(code)) { if (from > last) parts.push({ t: code.slice(last, from), prot: false }); parts.push({ t: code.slice(from, to), prot: true }); last = to; }
  if (last < code.length) parts.push({ t: code.slice(last), prot: false });
  return { parts, tail };
}
const join2 = ({ parts, tail }) => parts.map((p) => p.t).join('') + tail;
function balancedParen(s, open) { let d = 0; for (let i = open; i < s.length; i += 1) { if (s[i] === '(') d += 1; else if (s[i] === ')') { d -= 1; if (d === 0) return i; } } return -1; }

// Split a template literal (with its backticks) into literal chunks and ${...} expressions, with absolute offsets.
function templateSpans(t) {
  const out = []; let i = 1; let chunkStart = 1;
  while (i < t.length - 1) {
    if (t[i] === '\\') { i += 2; continue; }
    if (t[i] === '$' && t[i + 1] === '{') {
      const j = endOfBraces(t, i + 1);
      if (j < 0) break;
      out.push({ expr: false, start: chunkStart, end: i, text: t.slice(chunkStart, i) });
      out.push({ expr: true, start: i + 2, end: j, text: t.slice(i + 2, j) });
      i = j + 1; chunkStart = i; continue;
    }
    i += 1;
  }
  out.push({ expr: false, start: chunkStart, end: t.length - 1, text: t.slice(chunkStart, t.length - 1) });
  return out;
}

export function lineMutants(line) {
  const out = [];
  const seg = segments(line);
  const trimmed = line.trim();
  if (trimmed === '' || trimmed.startsWith('//') || /^import\b/.test(trimmed) || /^export \{/.test(trimmed)) return out;
  const push = (desc, text) => { if (text !== line) out.push({ desc, text }); };
  seg.parts.forEach((p, pi) => {
    const rebuild = (nt) => join2({ parts: seg.parts.map((q, qi) => (qi === pi ? { ...q, t: nt } : q)), tail: seg.tail });
    if (p.prot) {
      if (p.t.startsWith('`')) {
        const spans = templateSpans(p.t);
        for (const sp of spans) {
          if (sp.expr) lineMutants(sp.text).forEach((m) => push(`template expr \`${sp.text}\`: ${m.desc}`, rebuild(p.t.slice(0, sp.start) + m.text + p.t.slice(sp.end))));
          else if (sp.text.length > 0) {
            push(`template text "${sp.text.slice(0, 24)}" -> suffixed`, rebuild(p.t.slice(0, sp.end) + 'X' + p.t.slice(sp.end)));
            push(`template text "${sp.text.slice(0, 24)}" -> emptied`, rebuild(p.t.slice(0, sp.start) + p.t.slice(sp.end)));
          }
        }
      }
      if (p.t.startsWith('\'') && !/^'node:|^'\.\//.test(p.t)) { push(`string ${p.t} -> suffixed`, rebuild(`${p.t.slice(0, -1)}X'`)); if (p.t.length > 2) push(`string ${p.t} -> empty`, rebuild('\'\'')); }
      if (p.t.startsWith('\'') && p.t === '\'BLOCKED\'') push('BLOCKED -> NOT_MET', rebuild('\'NOT_MET\''));
      if (p.t.startsWith('\'') && p.t === '\'NOT_MET\'') push('NOT_MET -> BLOCKED', rebuild('\'BLOCKED\''));
      if (p.t.startsWith('/')) {
        [...p.t.matchAll(/\d+/g)].forEach((m, i) => { push(`regex digit#${i} +1`, rebuild(p.t.slice(0, m.index) + String(Number(m[0]) + 1) + p.t.slice(m.index + m[0].length))); push(`regex digit#${i} -1`, rebuild(p.t.slice(0, m.index) + String(Math.max(0, Number(m[0]) - 1)) + p.t.slice(m.index + m[0].length))); });
        if (p.t.includes('^')) push('regex ^ removed', rebuild(p.t.replace('^', '')));
        if (p.t.includes('$/')) push('regex $ removed', rebuild(p.t.replace('$/', '/')));
      }
      return;
    }
    const t = p.t;
    const reps = [
      [/===/g, '!==', '=== -> !=='], [/!==/g, '===', '!== -> ==='],
      [/>=/g, '>', '>= -> >'], [/>=/g, '<', '>= -> <'], [/<=/g, '<', '<= -> <'], [/<=/g, '>', '<= -> >'],
      [/(?<![=!<>])>(?![=>])/g, '>=', '> -> >='], [/(?<![=!<>])<(?![=<])/g, '<=', '< -> <='],
      [/&&/g, '||', '&& -> ||'], [/\|\|/g, '&&', '|| -> &&'],
      [/\btrue\b/g, 'false', 'true -> false'], [/\bfalse\b/g, 'true', 'false -> true'],
      [/\.every\(/g, '.some(', 'every -> some'], [/\.some\(/g, '.every(', 'some -> every'],
      [/\bNumber\.isInteger\(/g, 'Number.isFinite(', 'isInteger -> isFinite'],
      [/\.sort\(\)/g, '', 'sort removed'], [/\+=/g, '-=', '+= -> -='], [/\bnull\b/g, 'undefined', 'null -> undefined'],
    ];
    for (const [re, to, d] of reps) { let k = 0; for (const m of t.matchAll(re)) { push(`${d} (#${k})`, rebuild(t.slice(0, m.index) + to + t.slice(m.index + m[0].length))); k += 1; } }
    let k = 0;
    for (const m of t.matchAll(/(?<!function )(?<![A-Za-z0-9_.$])(?:Object\.hasOwn|Array\.isArray|Number\.isInteger|isObj|isStr|sameKeys|withinBounds|checkProvenance|HEX64\.test)\(/g)) { push(`predicate negated (#${k})`, rebuild(`${t.slice(0, m.index)}!${t.slice(m.index)}`)); k += 1; }
    k = 0;
    for (const m of t.matchAll(/(?<![A-Za-z0-9_.$!])([A-Za-z_][\w.]*) \? /g)) { push(`ternary condition ${m[1]} -> true (#${k})`, rebuild(t.slice(0, m.index) + 'true ? ' + t.slice(m.index + m[0].length))); push(`ternary condition ${m[1]} -> false (#${k})`, rebuild(t.slice(0, m.index) + 'false ? ' + t.slice(m.index + m[0].length))); k += 1; }
    k = 0;
    for (const m of t.matchAll(/(?<![A-Za-z0-9_.$])!(?!=)/g)) { push(`unary ! removed (#${k})`, rebuild(t.slice(0, m.index) + t.slice(m.index + 1))); k += 1; }
    k = 0;
    for (const m of t.matchAll(/(?<![A-Za-z0-9_.$])(\d+)(?![A-Za-z0-9_.$])/g)) { const n = Number(m[1]); push(`int ${n} -> ${n + 1} (#${k})`, rebuild(t.slice(0, m.index) + (n + 1) + t.slice(m.index + m[1].length))); push(`int ${n} -> ${n - 1} (#${k})`, rebuild(t.slice(0, m.index) + (n - 1) + t.slice(m.index + m[1].length))); k += 1; }
  });
  // branch condition forced (on the unprotected view of the whole line)
  const whole = line;
  for (const m of whole.matchAll(/\b(if|while) \(/g)) {
    const open = m.index + m[0].length - 1; const close = balancedParen(whole, open);
    if (close > open) { push('if condition -> true', whole.slice(0, open + 1) + 'true' + whole.slice(close)); push('if condition -> false', whole.slice(0, open + 1) + 'false' + whole.slice(close)); }
  }
  for (const m of whole.matchAll(/ \? /g)) { void m; }
  // statement deleted
  if (/;\s*$/.test(line) && /^\s*(if \(|add\(|c07Measured|return|const |let |assertBounds\(|seen |for \(|errs\.push|throw |else if \(|\} else )/.test(line)) push('statement deleted', `${line.match(/^\s*/)[0]}`);
  // array literal elements removed
  for (const m of whole.matchAll(/\[((?:'[^']*'(?:, )?)+)\]/g)) {
    const items = [...m[1].matchAll(/'[^']*'/g)].map((x) => x[0]);
    items.forEach((_, i) => push(`array element ${i} removed`, whole.slice(0, m.index) + `[${items.filter((__, j) => j !== i).join(', ')}]` + whole.slice(m.index + m[0].length)));
  }
  return out;
}

export function codeMutants(srcDir, base = 'origin/main', coverage = null) {
  const mutants = [];
  for (const target of CODE_TARGETS) {
    const lines = readFileSync(join(srcDir, target.file), 'utf8').split('\n');
    const picked = changedLines(target.file, base);
    const cov = { picked: [...picked].sort((a, b) => a - b).length, withMutants: 0, noMutant: [] };
    lines.forEach((line, i) => {
      if (!picked.has(i + 1)) return;
      const ms = lineMutants(line);
      if (ms.length > 0) cov.withMutants += 1; else cov.noMutant.push(i + 1);
      ms.forEach((m, j) => mutants.push({ family: 'code', id: `${target.file}:${i + 1}#${j}`, desc: `${target.file}:${i + 1} ${m.desc}`, file: target.file, apply: (src) => { const l = src.split('\n'); l[i] = m.text; return l.join('\n'); } }));
    });
    if (coverage) coverage[target.file] = cov;
  }
  return mutants;
}

// ------------------------------------------------------------------ running
function testRun(dir, files, skipPin) {
  const args = ['node', '--test', ...(skipPin ? ['--test-skip-pattern', SKIP_PIN] : []), ...files];
  return new Promise((done) => {
    const child = spawn('nice', args, { cwd: join(dir, 'scripts', 'separation'), stdio: 'ignore' });
    const timer = setTimeout(() => child.kill('SIGKILL'), 600_000);
    child.on('close', (code) => { clearTimeout(timer); done(code === 0); });
    child.on('error', () => { clearTimeout(timer); done(false); });
  });
}
const allTests = (dir) => readdirSync(join(dir, 'scripts', 'separation')).filter((f) => /^(ah-c2-.*|c13-heads|h0-m-blocking.*)\.test\.mjs$/.test(f));
const fastTests = () => FAST.map((n) => `${n}.test.mjs`);

async function evaluateMutant(dir, mutant, base, fastOnly = false) {
  const manifestPath = join(dir, '_docs', 'separation', 'ah-c2-manifest.json');
  const filePath = mutant.family === 'code' ? join(dir, 'scripts', 'separation', mutant.file) : manifestPath;
  const original = mutant.family === 'code' ? base.code[mutant.file] : base.manifestText;
  try {
    if (mutant.family === 'code') {
      const mutated = mutant.apply(original);
      writeFileSync(filePath, mutated);
      const chk = spawnSync('node', ['--check', filePath], { encoding: 'utf8' });
      if (chk.status !== 0) return 'invalid';
    } else writeFileSync(filePath, `${JSON.stringify(mutant.apply(clone(JSON.parse(original))), null, 2)}\n`);
    if (!(await testRun(dir, fastTests(), true))) return 'killedA';
    if (fastOnly) return 'survivedA';
    if (!(await testRun(dir, allTests(dir), true))) return 'killedB';
    if (!(await testRun(dir, allTests(dir), false))) return 'killedPinOnly';
    return 'survived';
  } finally { writeFileSync(filePath, original); }
}

export async function main(argv = process.argv.slice(2)) {
  const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const scratch = arg('--scratch');
  if (!scratch || !isAbsolute(scratch)) { console.error('--scratch <absolute dir> is required'); return 2; }
  if (resolve(scratch) === ROOT || resolve(scratch).startsWith(ROOT + sep)) { console.error('--scratch must be outside the repository'); return 2; }
  const only = arg('--only');
  const manifestText = readFileSync(join(ROOT, '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8');
  const coverage = {};
  const mutants = [...(only === 'code' ? [] : manifestMutants(JSON.parse(manifestText))), ...(only === 'manifest' ? [] : codeMutants(HERE, arg('--base', 'origin/main'), coverage))];
  if (argv.includes('--list')) { for (const m of mutants) console.log(`${m.family}\t${m.id}\t${m.desc}`); console.log(`coverage ${JSON.stringify(coverage)}`); console.log(`total ${mutants.length}`); return 0; }
  // --rerun <report.json>: keep only the mutants that are new relative to that report or that survived or were invalid in it
  // (the earlier kills stay valid because tests were only added). Without it every mutant runs.
  let selected = mutants;
  const prior = arg('--rerun');
  if (prior) {
    const old = new Map(JSON.parse(readFileSync(prior, 'utf8')).results.map((r) => [r.desc, r.verdict]));
    selected = mutants.filter((m) => !old.has(m.desc) || ['survived', 'survivedA', 'invalid'].includes(old.get(m.desc)));
    console.error(`rerun: ${selected.length} of ${mutants.length} mutants (new, survived or invalid before)`);
  }
  const workers = Math.max(1, Number(arg('--workers', '3')));
  const dirs = [];
  for (let w = 0; w < workers; w += 1) {
    const d = join(scratch, `w${w}`); rmSync(d, { recursive: true, force: true });
    mkdirSync(join(d, 'scripts'), { recursive: true }); mkdirSync(join(d, '_docs'), { recursive: true });
    cpSync(HERE, join(d, 'scripts', 'separation'), { recursive: true }); cpSync(join(ROOT, '_docs', 'separation'), join(d, '_docs', 'separation'), { recursive: true });
    dirs.push(d);
  }
  const baseOf = (d) => ({ manifestText, code: Object.fromEntries(CODE_TARGETS.map((t) => [t.file, readFileSync(join(d, 'scripts', 'separation', t.file), 'utf8')])) });
  // control: the unmutated copy must be green in all three stages, and a manifest rewrite alone must stay green
  if (!(await testRun(dirs[0], allTests(dirs[0]), false))) { console.error('control run is not green; refusing to mutate'); return 2; }
  writeFileSync(join(dirs[0], '_docs', 'separation', 'ah-c2-manifest.json'), `${JSON.stringify(JSON.parse(manifestText), null, 2)}\n`);
  const rewriteGreen = await testRun(dirs[0], allTests(dirs[0]), false);
  writeFileSync(join(dirs[0], '_docs', 'separation', 'ah-c2-manifest.json'), manifestText);
  if (!rewriteGreen) { console.error('control manifest rewrite is not green; refusing to mutate'); return 2; }
  const results = []; let next = 0;
  await Promise.all(dirs.map(async (d) => {
    const base = baseOf(d);
    while (next < selected.length) { const m = selected[next]; next += 1; const verdict = await evaluateMutant(d, m, base, argv.includes('--fast-only')); results.push({ family: m.family, id: m.id, desc: m.desc, verdict }); if (results.length % 50 === 0) console.error(`${results.length}/${selected.length}`); await new Promise((r) => setImmediate(r)); }
  }));
  const tally = (f) => { const rs = results.filter((r) => !f || r.family === f); const c = (v) => rs.filter((r) => r.verdict === v).length; return { total: rs.length, invalid: c('invalid'), run: rs.length - c('invalid'), killedA: c('killedA'), killedB: c('killedB'), killedPinOnly: c('killedPinOnly'), survived: c('survived') + c('survivedA') }; };
  const report = { coverage, all: tally(), manifest: tally('manifest'), code: tally('code'), survivors: results.filter((r) => r.verdict === 'survived' || r.verdict === 'survivedA'), pinOnly: results.filter((r) => r.verdict === 'killedPinOnly').map((r) => r.desc) };
  const out = arg('--out'); if (out) writeFileSync(out, `${JSON.stringify({ ...report, results }, null, 2)}\n`);
  console.log(JSON.stringify({ coverage, all: report.all, manifest: report.manifest, code: report.code, survivors: report.survivors.map((s) => s.desc) }, null, 2));
  return report.survivors.length === 0 ? 0 : 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((c) => { process.exitCode = c; });
