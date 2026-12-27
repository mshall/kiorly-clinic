#!/usr/bin/env node
// P12-03 STATIC caller count: exact PolicyService class (BC src/policy/policy.service.ts, barrel policy-public.ts, token PolicyModule)
// callers outside the policy module directory on backend-components and marketplace at exact git refs, read via git objects only.
// Word-boundary exact identifier matching never counts GrowthPolicyService, CommissionPolicyService, ActivityPolicyService, etc.
// Pure Node built-ins, deterministic JSON (no wall-clock field). --self-test runs synthetic checks without touching git.

import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const POLICY_MODULE_DIR_RES = [/(^|\/)src\/policy\//]; // module directory where PolicyService lives (BC src/policy; MP apps/api/src/policy also matches /src\/policy\//)
export const SPEC_RE = /\.(?:spec|test)\.ts$|\.d\.ts$/;

/** Strip // and block comments, keep line numbers and string literals. */
export function stripComments(src) {
  let out = '', i = 0, state = 'code';
  const n = src.length;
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
    if (state === 'line') { if (c === '\n') { state = 'code'; out += '\n'; } else out += ' '; i++; continue; }
    if (state === 'block') {
      if (c === '*' && c2 === '/') { state = 'code'; out += '  '; i += 2; continue; }
      out += c === '\n' ? '\n' : ' '; i++; continue;
    }
    if (c === '\\') { out += c + (c2 ?? ''); i += 2; continue; }
    if ((state === 'sq' && c === "'") || (state === 'dq' && c === '"') || (state === 'tpl' && c === '`')) { state = 'code'; out += c; i++; continue; }
    out += c; i++;
  }
  return out;
}

export function analyzePolicyFile(repoLabel, path, text) {
  const clean = stripComments(text);
  const lines = clean.split('\n');
  // exact whole-word identifier: \b boundaries exclude GrowthPolicyService / CommissionPolicyService / NamespacePolicyServiceX
  const tokenRe = /\bPolicyService\b/g;
  const tokenLines = [];
  for (let li = 0; li < lines.length; li++) {
    tokenRe.lastIndex = 0;
    if (tokenRe.test(lines[li])) tokenLines.push(li + 1);
  }
  // constructor parameter properties typed exact PolicyService (prop: PolicyService or prop?: PolicyService, multiline or inline)
  const props = new Map();
  const paramRe = /\b([A-Za-z_$][\w$]*)\s*\??\s*:\s*PolicyService\b/g;
  for (const m of clean.matchAll(paramRe)) {
    const p = m[1];
    if (['import', 'type', 'export'].includes(p)) continue;
    const ln = clean.slice(0, m.index).split('\n').length;
    if (!props.has(p)) props.set(p, ln);
  }
  // other DI/registration token references: inject(PolicyService), @Inject(PolicyService), useExisting/useClass: PolicyService, providers: [PolicyService]
  const tokenRefs = [];
  for (const ln of tokenLines) {
    const line = lines[ln - 1];
    const isImportExport = /^\s*(?:import|export)\b/.test(line) || /from\s+['"][^'"]*policy(?:-public|\.service)?['"]/.test(line);
    const isParamProp = [...props.values()].includes(ln) && /\b[A-Za-z_$][\w$]*\s*\??\s*:\s*PolicyService\b/.test(line);
    tokenRefs.push({ line: ln, kind: isImportExport ? 'import-export' : isParamProp ? 'constructor-param' : 'other-code' });
  }
  // member calls on injected props: this.<prop>.method( or this.<prop>?.method( or bare <prop>.method(
  const calls = [];
  for (const [prop] of props) {
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (!line.includes(prop)) continue;
      for (const m of line.matchAll(new RegExp(`this\\.\\s*${prop}(?:\\?\\.\\s*|\\.\\s*)([A-Za-z_$][\\w$]*)\\s*\\(`, 'g'))) {
        calls.push({ line: li + 1, col: (m.index ?? 0) + 1, method: m[1], receiver: `this.${prop}` });
      }
      for (const m of line.matchAll(new RegExp(`\\b${prop}(?:\\?\\.\\s*|\\.\\s*)([A-Za-z_$][\\w$]*)\\s*\\(`, 'g'))) {
        const st = m.index ?? 0;
        const before = st > 0 ? line[st - 1] : '';
        if (before === '.' || /[\w$]/.test(before)) continue;
        // dedupe any overlap with this.prop form (bare pattern starts at prop, after '.')
        if (calls.some((c) => c.line === li + 1 && c.method === m[1] && Math.abs(c.col - (st + 1)) < prop.length + 10 && line.slice(Math.max(0, st - 6), st).includes('.'))) continue;
        calls.push({ line: li + 1, col: st + 1, method: m[1], receiver: prop });
      }
    }
  }
  calls.sort((a, b) => a.line - b.line || a.col - b.col);
  const otherTokenLines = tokenRefs.filter((t) => t.kind === 'other-code').map((t) => t.line);
  const isCaller = props.size > 0 || calls.length > 0 || otherTokenLines.length > 0;

  // supplementary: direct Prisma policySetting delegate usage outside policy module (any casing delegate policySetting)
  const delegateLines = [];
  lines.forEach((l, i) => { if (/\.policySetting\b/.test(l)) delegateLines.push(i + 1); });

  return {
    repo: repoLabel, file: path, caller: isCaller,
    props: [...props.keys()].sort(),
    tokenLines,
    otherCodeTokenLines: otherTokenLines,
    callCount: calls.length,
    lineCountWithCalls: new Set(calls.map((c) => c.line)).size,
    methods: Object.fromEntries([...calls.reduce((m, c) => m.set(c.method, (m.get(c.method) ?? 0) + 1), new Map()).entries()].sort(([a], [b]) => a.localeCompare(b))),
    calls,
    policySettingDelegateLines: delegateLines,
  };
}

function git(repo, args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

export function scanRepo(repo, refLabel, label, mzPath) {
  const sha = git(repo, ['rev-parse', refLabel]).trim();
  const ls = git(repo, ['ls-tree', '-r', '--name-only', sha]).split('\n').map((s) => s.trim()).filter(Boolean);
  const srcPrefix = label === 'backend-components' ? 'src/' : 'apps/api/src/';
  const files = ls.filter((p) => p.startsWith(srcPrefix) && p.endsWith('.ts') && !SPEC_RE.test(p));
  const results = [];
  let filesWithExactToken = 0;
  const internalFiles = [];
  for (const p of files) {
    const text = git(repo, ['show', `${sha}:${p}`]);
    if (!/\bPolicyService\b/.test(stripComments(text))) continue; // comment-stripped exact token prefilter
    filesWithExactToken++;
    if (POLICY_MODULE_DIR_RES.some((re) => re.test(p))) { internalFiles.push(p); continue; }
    results.push(analyzePolicyFile(label, p, text));
  }
  const callers = results.filter((r) => r.caller);
  const nonCallerMentions = results.filter((r) => !r.caller);
  const policySettingDelegateFiles = [];
  for (const p of files) {
    if (POLICY_MODULE_DIR_RES.some((re) => re.test(p))) continue;
    const text = git(repo, ['show', `${sha}:${p}`]);
    if (/\.policySetting\b/.test(stripComments(text))) policySettingDelegateFiles.push(p);
  }
  let zoneInfo = null;
  if (mzPath && label === 'marketplace') {
    try {
      const mz = JSON.parse(git(repo, ['show', `${sha}:${mzPath}`]));
      const appMod = git(repo, ['show', `${sha}:apps/api/src/app.module.ts`]);
      zoneInfo = { moduleZones: mz.PolicyModule ?? null, inMpAppModuleImports: /\bPolicyModule\b/.test(stripComments(appMod)) };
    } catch (e) { zoneInfo = { error: String(e.message) }; }
  }
  const methodTotals = {};
  for (const c of callers) for (const [m, n] of Object.entries(c.methods)) methodTotals[m] = (methodTotals[m] ?? 0) + n;
  return {
    repoLabel: label, resolvedSha: sha,
    scannedNonSpecTsFiles: files.length,
    filesWithExactTokenOutsideComments: filesWithExactToken,
    internalPolicyDirFilesWithToken: internalFiles.sort(),
    externalCallerFileCount: callers.length,
    externalCallExpressionCount: callers.reduce((s, c) => s + c.callCount, 0),
    externalCallLineCount: callers.reduce((s, c) => s + c.lineCountWithCalls, 0),
    methodCallCounts: methodTotals,
    externalCallers: callers.sort((a, b) => a.file.localeCompare(b.file)),
    nonCallerTokenFilesOutsidePolicy: nonCallerMentions.map((r) => ({ file: r.file, tokenLines: r.tokenLines, reason: 'comment-stripped token outside src/policy not classified as caller — inspect (0 expected or only string-literal/comment text)' })),
    policySettingDelegateFilesOutsidePolicy: policySettingDelegateFiles.sort(),
    zoneInfo,
  };
}

function selfTest() {
  let n = 0;
  const ok = (c, m) => { n++; if (!c) { console.error('FAIL: ' + m); process.exit(1); } };
  const sample = `
    // const x: PolicyService; this.p.get('a') in comment
    import { PolicyService } from '@kiorly/platform/policy/policy-public';
    export class Caller {
      constructor(private readonly p: PolicyService, @Optional() content?: ContentI18nService, other: GrowthPolicyService = null as never) {}
      run() {
        this.p.get('k');
        return [this.p.get('a'), this.p.list()].length + this.p?.set('k', 1).catch(() => null);
      }
    }
  `;
  const r = analyzePolicyFile('t', 'src/comms/caller.ts', sample);
  ok(r.props.join(',') === 'p', 'only exact PolicyService param prop p captured, got ' + JSON.stringify(r.props));
  ok(r.callCount === 4, 'expected 4 calls (get, get, list, set) got ' + r.callCount + ' ' + JSON.stringify(r.calls));
  ok(r.lineCountWithCalls === 2, '2 lines with calls');
  const suffixOnly = analyzePolicyFile('t', 'src/growth/policy/policy.service.ts', 'export class GrowthPolicyService {}\n// PolicyService in comment\nimport { PolicyService } from "../x";\nexport const y: GrowthPolicyService = 1 as never;\n');
  ok(!suffixOnly.caller, 'GrowthPolicyService and import-only/comment are not callers');
  ok(POLICY_MODULE_DIR_RES[0].test('src/policy/policy.service.ts') && POLICY_MODULE_DIR_RES[0].test('apps/api/src/policy/policy.controller.ts') && !POLICY_MODULE_DIR_RES[0].test('src/growth/policy/policy.service.ts'), 'policy module dir exclusion exact (not growth/policy)');
  ok(SPEC_RE.test('src/policy/x.unit.spec.ts') && !SPEC_RE.test('src/policy/policy.service.ts'), 'spec regex');
  console.log(`SELF-TEST PASS (${n} assertions)`);
}

const isMain = (() => { try { return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) { selfTest(); process.exit(0); }
  const arg = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const mp = arg('--mp'), bc = arg('--bc');
  if (!mp || !bc) { console.error('usage: --mp <repo> --bc <repo> [--mp-ref origin/main] [--bc-ref origin/main] | --self-test'); process.exit(2); }
  const out = {
    schema: 'kiorly.p12-03-policy-callers/1',
    label: 'STATIC from git objects; exact PolicyService identifier (not Growth/Commission/Activity/LifecyclePolicyService); content comments stripped; src/policy module dir and spec files excluded; supplementary policySetting delegate list',
    repos: {
      marketplace: scanRepo(mp, arg('--mp-ref', 'origin/main'), 'marketplace', 'apps/api/boundaries/generated/module-zones.json'),
      'backend-components': scanRepo(bc, arg('--bc-ref', 'origin/main'), 'backend-components', null),
    },
  };
  const m = out.repos.marketplace, b = out.repos['backend-components'];
  out.combined = {
    externalCallerFileCount: m.externalCallerFileCount + b.externalCallerFileCount,
    externalCallExpressionCount: m.externalCallExpressionCount + b.externalCallExpressionCount,
    externalCallLineCount: m.externalCallLineCount + b.externalCallLineCount,
    decisionRuleResult: (m.externalCallerFileCount + b.externalCallerFileCount) === 0 ? 'S5 (0 external PolicyService callers)' : 'S3 (>0 external PolicyService callers)',
    policySettingDelegateFilesOutsidePolicyCount: m.policySettingDelegateFilesOutsidePolicy.length + b.policySettingDelegateFilesOutsidePolicy.length,
  };
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}
