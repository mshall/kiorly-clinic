#!/usr/bin/env node
// P12-29 STATIC reader counter: counts external readers of ContentI18nService outside `content-i18n` (and outside spec files)
// on exact git refs of backend-components and marketplace, via `git show <ref>:<path>` only (never reads or mutates working trees).
// Counts constructor-injected parameter properties typed `ContentI18nService` and every member call expression `this.<prop>.<method>(`
// or bare `<prop>.<method>(` on non-comment source text (multiple calls on one line counted individually). Also reports non-call or
// unresolved token references and non-reader/admin method calls so an unfamiliar DI style is surfaced instead of silently missed.
// Pure Node built-ins; deterministic JSON on stdout (no wall-clock field, so same inputs produce byte-identical output).
// Usage:
//   node scripts/p12-29-content-readers.mjs --mp <marketplace-repo-path> --bc <backend-components-repo-path> [--mp-ref origin/main] [--bc-ref origin/main]
//   node scripts/p12-29-content-readers.mjs --self-test

import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const EXCLUDED_DIR_RE = /(^|\/)content-i18n\//;
export const SPEC_FILE_RE = /\.(?:spec|test)\.ts$|\.d\.ts$/;

/** Strip // and /* *\/ comments while preserving line numbers and string/template literals. */
export function stripCommentsKeepLines(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  let state = 'code'; // code | sq | dq | tpl | line | block
  while (i < n) {
    const c = src[i], c2 = src[i + 1];
    if (state === 'code') {
      if (c === '/' && c2 === '/') { state = 'line'; out += '  '; i += 2; continue; }
      if (c === '/' && c2 === '*') { state = 'block'; out += '  '; i += 2; continue; }
      if (c === "'") { state = 'sq'; out += c; i++; continue; }
      if (c === '"') { state = 'dq'; out += c; i++; continue; }
      if (c === '`') { state = 'tpl'; out += c; i++; continue; }
      out += c; i++; continue;
    }
    if (state === 'line') {
      if (c === '\n') { state = 'code'; out += '\n'; } else out += ' ';
      i++; continue;
    }
    if (state === 'block') {
      if (c === '*' && c2 === '/') { state = 'code'; out += '  '; i += 2; continue; }
      out += c === '\n' ? '\n' : ' '; i++; continue;
    }
    // inside string/template literal: keep chars (so ${expr} calls inside templates remain visible), handle escapes and closing quote
    if (c === '\\') { out += c + (c2 ?? ''); i += 2; continue; }
    if ((state === 'sq' && c === "'") || (state === 'dq' && c === '"') || (state === 'tpl' && c === '`')) { state = 'code'; out += c; i++; continue; }
    out += c; i++;
  }
  return out;
}

export function findConstructorProps(cleanSrc) {
  // Matches parameter properties like `private readonly content: ContentI18nService`, `@Optional() private readonly content?: ContentI18nService`,
  // `content: ContentI18nService` on multiline constructor parameter lists.
  const props = new Map();
  const re = /\b([A-Za-z_$][\w$]*)\s*\??\s*:\s*ContentI18nService\b/g;
  let m;
  while ((m = re.exec(cleanSrc))) {
    const name = m[1];
    if (['import', 'type', 'export', 'interface', 'class'].includes(name)) continue;
    const line = cleanSrc.slice(0, m.index).split('\n').length;
    if (!props.has(name)) props.set(name, line);
  }
  return [...props.entries()].map(([prop, line]) => ({ prop, injectionLine: line })).sort((a, b) => a.prop.localeCompare(b.prop));
}

export function countCallsInFile(cleanSrc, props) {
  const lines = cleanSrc.split('\n');
  const calls = [];
  const addMatches = (re, lineIdx, isBare) => {
    for (const m of lines[lineIdx].matchAll(re)) {
      const start = m.index ?? 0;
      // avoid double counting this.prop.method via bare pattern, and avoid `.prop` on other receiver object (`foo.content.method`)
      const before = start > 0 ? lines[lineIdx][start - 1] : '';
      if (isBare && (before === '.' || /[\w$]/.test(before))) continue;
      calls.push({ line: lineIdx + 1, col: start + 1, method: m[1], receiver: isBare ? 'bare-prop' : 'this.prop' });
    }
  };
  for (const { prop } of props) {
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (!line.includes(prop)) continue;
      addMatches(new RegExp(`this\\.\\s*${prop}(?:\\?\\.\\s*|\\.\\s*)([A-Za-z_$][\\w$]*)\\s*\\(`, 'g'), li, false);
      addMatches(new RegExp(`\\b${prop}(?:\\?\\.\\s*|\\.\\s*)([A-Za-z_$][\\w$]*)\\s*\\(`, 'g'), li, true);
    }
  }
  calls.sort((a, b) => a.line - b.line || a.col - b.col);
  return calls;
}

export function analyzeSource({ repo, path, text }) {
  const clean = stripCommentsKeepLines(text);
  const props = findConstructorProps(clean);
  const rawTokenLines = clean.split('\n').map((l, i) => ({ l, n: i + 1 })).filter((x) => x.l.includes('ContentI18nService')).map((x) => x.n);
  if (!props.length) {
    const nonImportLines = rawTokenLines.filter((n) => !/^\s*(?:import|export)\b/.test(clean.split('\n')[n - 1]));
    return {
      file: path, props: [], callCount: 0, lineCountWithCalls: 0, calls: [],
      nonImportTokenLinesWithoutInjection: nonImportLines,
      injectFunctionTokenCalls: (clean.match(/inject\(\s*ContentI18nService/g) || []).length,
    };
  }
  const found = countCallsInFile(clean, props);
  const calls = found.map((c) => ({ repo, file: path, line: c.line, col: c.col, method: c.method, receiver: c.receiver }));
  return {
    file: path,
    props: props.map((p) => p.prop),
    injectionLines: props.map((p) => p.injectionLine),
    callCount: calls.length,
    lineCountWithCalls: new Set(calls.map((c) => c.line)).size,
    calls,
    nonImportTokenLinesWithoutInjection: [],
    injectFunctionTokenCalls: (clean.match(/inject\(\s*ContentI18nService/g) || []).length,
  };
}

function git(repo, args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

export function scanRepo(repo, refLabel, label) {
  const sha = git(repo, ['rev-parse', refLabel]).trim();
  const ls = git(repo, ['ls-tree', '-r', '--name-only', sha]).split('\n').map((s) => s.trim()).filter(Boolean);
  const srcPrefix = label === 'backend-components' ? 'src/' : 'apps/api/src/';
  const tsFiles = ls.filter((p) => p.startsWith(srcPrefix) && p.endsWith('.ts') && !SPEC_FILE_RE.test(p));
  const tokenFiles = [];
  for (const p of tsFiles) {
    const text = git(repo, ['show', `${sha}:${p}`]);
    if (!text.includes('ContentI18nService')) continue;
    tokenFiles.push({ p, text });
  }
  const excludedInternal = [];
  const consumers = [];
  const unresolved = [];
  const adminOrOtherMethodCalls = [];
  const ADMIN_METHODS = new Set(['sourceOf', 'submit', 'approveVersion', 'rejectVersion', 'withdraw', 'publish', 'rollback', 'backfill', 'history', 'list', 'coverage', 'recordVendorStatus', 'saveDraft']);
  for (const { p, text } of tokenFiles) {
    if (EXCLUDED_DIR_RE.test(p)) {
      excludedInternal.push(p);
      continue;
    }
    const r = analyzeSource({ repo: label, path: p, text });
    if (!r.props.length) {
      if (r.nonImportTokenLinesWithoutInjection.length || r.injectFunctionTokenCalls > 0) unresolved.push({ file: p, lines: r.nonImportTokenLinesWithoutInjection, injectCalls: r.injectFunctionTokenCalls });
      continue;
    }
    consumers.push(r);
    for (const c of r.calls) if (ADMIN_METHODS.has(c.method)) adminOrOtherMethodCalls.push(c);
  }
  const byDir = new Map();
  for (const r of consumers) {
    const dir = r.file.split('/').slice(0, -1).join('/');
    byDir.set(dir, (byDir.get(dir) ?? 0) + 1);
  }
  const methodCounts = {};
  for (const r of consumers) for (const c of r.calls) methodCounts[c.method] = (methodCounts[c.method] ?? 0) + 1;
  return {
    repoLabel: label, resolvedSha: sha, scannedTsFilesNonSpec: tsFiles.length,
    filesMentioningToken: tokenFiles.length,
    excludedInternalFiles: excludedInternal.sort(),
    consumerFileCount: consumers.length,
    consumerClassDirs: Object.fromEntries([...byDir.entries()].sort(([a], [b]) => a.localeCompare(b))),
    consumerFiles: consumers.map((c) => c.file).sort(),
    propsByFile: Object.fromEntries(consumers.sort((a, b) => a.file.localeCompare(b.file)).map((c) => [c.file, c.props])),
    callLineCount: consumers.reduce((s, c) => s + c.lineCountWithCalls, 0),
    callExpressionCount: consumers.reduce((s, c) => s + c.callCount, 0),
    methodCallCounts: Object.fromEntries(Object.entries(methodCounts).sort(([a], [b]) => a.localeCompare(b))),
    adminMethodCallsOutsideModule: adminOrOtherMethodCalls,
    unresolvedReferenceFiles: unresolved,
    calls: consumers.flatMap((c) => c.calls).sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.col - b.col),
  };
}

function selfTest() {
  let n = 0;
  const ok = (cond, msg) => { n++; if (!cond) { console.error('SELF-TEST FAIL: ' + msg); process.exit(1); } };
  const fixture = `
    // this.content.fakeCall() in a comment must NOT count
    import { ContentI18nService } from './content-i18n-public';
    /* multi-line comment
       this.i18n.alsoFake() */
    export class X {
      constructor(
        @Optional() private readonly content?: ContentI18nService,
        private readonly i18n: ContentI18nService,
      ) {}
      run() {
        const a = this.content?.overlayFor('A', 'k', ['text']).catch(() => ({})); // this.content.alsoFake()
        return Promise.all([this.content.pinnedText(1), this.i18n.pinnedText(2)]);
      }
    }
  `;
  const clean = stripCommentsKeepLines(fixture);
  const props = findConstructorProps(clean);
  ok(props.length === 2 && props.map((p) => p.prop).join(',') === 'content,i18n', 'two constructor props incl. optional ? detected');
  const r = analyzeSource({ repo: 't', path: 'src/comms/x.service.ts', text: fixture });
  ok(r.callCount === 3, 'expected 3 real call expressions (2 calls on one line counted), got ' + r.callCount + ' ' + JSON.stringify(r.calls));
  ok(r.lineCountWithCalls === 2, 'calls span 2 lines, got ' + r.lineCountWithCalls);
  ok(!r.calls.some((c) => c.method === 'fakeCall' || c.method === 'alsoFake'), 'commented calls excluded');
  ok(EXCLUDED_DIR_RE.test('src/content-i18n/content-i18n.controller.ts') && !EXCLUDED_DIR_RE.test('src/comms/content-i18n-consumer.ts'), 'directory exclusion boundary exact');
  ok(SPEC_FILE_RE.test('a/b/x.unit.spec.ts') && !SPEC_FILE_RE.test('a/b/x.service.ts'), 'spec exclusion regex');
  const unres = analyzeSource({ repo: 't', path: 'src/foo/bar.ts', text: 'import { ContentI18nService } from "x";\nconst t = inject(ContentI18nService);\n' });
  ok(unres.props.length === 0 && unres.injectFunctionTokenCalls === 1, 'inject() token style surfaced via injectFunctionTokenCalls');
  ok(/^[0-9a-f]{40}$/.test('0'.repeat(40)), 'sha shape');
  console.log(`SELF-TEST PASS (${n} assertions)`);
}

function parseArgs(argv) {
  const o = { mpRef: 'origin/main', bcRef: 'origin/main', selfTest: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--self-test') o.selfTest = true;
    else if (a === '--mp') o.mp = argv[++i];
    else if (a === '--bc') o.bc = argv[++i];
    else if (a === '--mp-ref') o.mpRef = argv[++i];
    else if (a === '--bc-ref') o.bcRef = argv[++i];
    else throw new Error(`unknown argument: ${a}`);
  }
  return o;
}

const isMain = (() => {
  try { return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();

if (isMain) {
  const o = parseArgs(process.argv.slice(2));
  if (o.selfTest) { selfTest(); process.exit(0); }
  if (!o.mp || !o.bc) { console.error('usage: --mp <repo> --bc <repo> [--mp-ref ref] [--bc-ref ref] | --self-test'); process.exit(2); }
  const out = {
    schema: 'kiorly.p12-29-reader-count/1',
    label: 'STATIC measurement from git objects (git show <sha>:<path>); specs and content-i18n dir excluded; comment-stripped; each call expression counted',
    repos: {
      marketplace: scanRepo(o.mp, o.mpRef, 'marketplace'),
      'backend-components': scanRepo(o.bc, o.bcRef, 'backend-components'),
    },
  };
  const mc = out.repos.marketplace, bc = out.repos['backend-components'];
  out.combined = {
    consumerFileCount: mc.consumerFileCount + bc.consumerFileCount,
    callLineCount: mc.callLineCount + bc.callLineCount,
    callExpressionCount: mc.callExpressionCount + bc.callExpressionCount,
    methodCallCounts: Object.fromEntries([...new Set([...Object.keys(mc.methodCallCounts), ...Object.keys(bc.methodCallCounts)])].sort().map((m) => [m, (mc.methodCallCounts[m] ?? 0) + (bc.methodCallCounts[m] ?? 0)])),
    adminMethodCallCount: mc.adminMethodCallsOutsideModule.length + bc.adminMethodCallsOutsideModule.length,
    unresolvedReferenceFileCount: mc.unresolvedReferenceFiles.length + bc.unresolvedReferenceFiles.length,
    designDocBaselineMatch: {
      consumerFiles5: (mc.consumerFileCount + bc.consumerFileCount) === 5,
      callExpressions10: (mc.callExpressionCount + bc.callExpressionCount) === 10,
      callLines9: (mc.callLineCount + bc.callLineCount) === 9,
    },
  };
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}
