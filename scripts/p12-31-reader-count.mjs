#!/usr/bin/env node
// P12-31 STATIC reader counter (preparation only; NOT product code): counts Prisma delegate calls to
// `providerHealth` and `inboundEventInbox` (plus auxiliary `communication` calls in `src/ops/` and `auditChainCheckpoint`
// refs as boundary checks) from git objects via `git ls-tree` and `git show <sha>:<path>` (never reads or mutates worktrees).
// Counts individual call expressions on comment-stripped text (any receiver identifier before `.model.method(`, so `this.prisma.`,
// `tx.`, `db.` and alias `p.` are all caught), classifies read vs write by method name (unknown methods go to `unknownMethods`,
// never silently into read/write), and reports non-call delegate handle references so passing a delegate handle is not hidden.
// Buckets sites by exact repo-relative file path (`src/providers/`, `src/webhooks/`, store file, `src/ops/`, other) and reports
// the `ops` 8 + 2 = 10 read-site arithmetic check. Pure Node built-ins; deterministic JSON on stdout (no wall-clock field).
// Usage:
//   node scripts/p12-31-reader-count.mjs --mp <marketplace-repo-path> --bc <backend-components-repo-path> [--mp-ref ref] [--bc-ref ref] [--clinic <clinic-repo-path> [--clinic-ref ref]]
//   node scripts/p12-31-reader-count.mjs --self-test

import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SPEC_FILE_RE = /\.(?:spec|test)\.ts$|\.d\.ts$/;
export const READ_METHODS = new Set(['findMany', 'findFirst', 'findUnique', 'findUniqueOrThrow', 'count', 'groupBy', 'aggregate']);
export const WRITE_METHODS = new Set(['create', 'createMany', 'createManyAndReturn', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany']);
export const TARGET_PROPS = { ProviderHealth: 'providerHealth', InboundEventInbox: 'inboundEventInbox' };

/** Strip // and block comments while preserving line numbers and string/template literals (same semantics as the P12-29 counter). */
export function stripCommentsKeepLines(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  let state = 'code';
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
    if (state === 'line') { out += c === '\n' ? '\n' : ' '; if (c === '\n') state = 'code'; i++; continue; }
    if (state === 'block') { if (c === '*' && c2 === '/') { state = 'code'; out += '  '; i += 2; continue; } out += c === '\n' ? '\n' : ' '; i++; continue; }
    if (c === '\\') { out += c + (c2 ?? ''); i += 2; continue; }
    if ((state === 'sq' && c === "'") || (state === 'dq' && c === '"') || (state === 'tpl' && c === '`')) { state = 'code'; out += c; i++; continue; }
    out += c; i++;
  }
  return out;
}

export function kindOfMethod(method) {
  if (READ_METHODS.has(method)) return 'read';
  if (WRITE_METHODS.has(method)) return 'write';
  return 'unknown';
}

/** Path bucket rules (explicit and deterministic; never based on receiver variable names). */
export function pathBucket(path) {
  if (path.startsWith('src/providers/')) return 'src/providers/';
  if (path === 'src/webhooks/webhook-inbox.store.ts') return 'src/webhooks/webhook-inbox.store.ts';
  if (path.startsWith('src/webhooks/')) return 'src/webhooks/other';
  if (path.startsWith('src/ops/')) return 'src/ops/';
  return 'other';
}

const CALL_RE = /\b(providerHealth|inboundEventInbox|communication)\s*\.\s*([A-Za-z_$][\w$]*)\s*\(/g;
const HANDLE_RE = /\.\s*(providerHealth|inboundEventInbox|communication)\b(?!\s*\.\s*[A-Za-z_$][\w$]*)/g;

/** Pure static analysis of one file's text: returns every matched delegate call site and non-call delegate handle refs. */
export function analyzeSource({ path, text }) {
  const clean = stripCommentsKeepLines(text);
  const lines = [];
  for (let pos = 0, n = clean.length; pos <= n;) {
    const nl = clean.indexOf('\n', pos);
    const end = nl < 0 ? n : nl;
    lines.push({ start: pos, end, text: clean.slice(pos, end) });
    if (nl < 0) break;
    pos = nl + 1;
  }
  const lineOf = (idx) => {
    let lo = 0, hi = lines.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lines[mid].start <= idx) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };
  const calls = [];
  for (const m of clean.matchAll(CALL_RE)) {
    const modelProp = m[1], method = m[2];
    const ln = lineOf(m.index);
    const col = m.index - lines[ln - 1].start;
    const kind = kindOfMethod(method);
    calls.push({ path, line: ln, column: col, modelProp, method, kind, bucket: pathBucket(path) });
  }
  const handles = [];
  for (const m of clean.matchAll(HANDLE_RE)) {
    handles.push({ path, line: lineOf(m.index), modelProp: m[1] });
  }
  return { calls, handles };
}

/** Aggregate a list of call records (pure). */
export function summarizeCalls(calls) {
  const readCalls = calls.filter((c) => c.kind === 'read').length;
  const writeCalls = calls.filter((c) => c.kind === 'write').length;
  const unknownMethodCalls = calls.filter((c) => c.kind === 'unknown').length;
  const byMethod = {};
  for (const c of calls) byMethod[c.method] = (byMethod[c.method] ?? 0) + 1;
  const byBucket = {};
  for (const c of calls) byBucket[c.bucket] = (byBucket[c.bucket] ?? 0) + 1;
  const sortedByMethod = Object.fromEntries(Object.entries(byMethod).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const sortedByBucket = Object.fromEntries(Object.entries(byBucket).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const sortedSites = [...calls].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line || a.column - b.column));
  return { callExpressions: calls.length, readCalls, writeCalls, unknownMethodCalls, callLines: new Set(calls.map((c) => `${c.path}:${c.line}`)).size, byMethod: sortedByMethod, byBucket: sortedByBucket, sites: sortedSites };
}

function git(repo, args, allowStatus1 = false) {
  try { return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { if (allowStatus1 && e.status === 1) return e.stdout ?? ''; throw e; }
}

/** Read many blobs in ONE `git cat-file --batch` process (binary-safe Buffer offsets; no per-file process spawn). */
export function parseCatFileBatch(buf, expectedCount) {
  const out = [];
  let off = 0;
  for (let i = 0; i < expectedCount; i++) {
    const nl = buf.indexOf(0x0a, off);
    if (nl < 0) throw new Error('cat-file --batch header missing');
    const header = buf.subarray(off, nl).toString('utf8');
    const parts = header.split(' ');
    if (parts.length < 3 || parts[1] !== 'blob') throw new Error('unexpected cat-file --batch header: ' + header.slice(0, 40));
    const size = Number(parts[2]);
    const start = nl + 1;
    out.push(buf.subarray(start, start + size).toString('utf8'));
    off = start + size + 1;
  }
  return out;
}

export function scanRepo(repo, ref, label) {
  const sha = git(repo, ['rev-parse', `${ref}^{commit}`]).trim();
  const prefix = label === 'backend-components' ? 'src/' : label === 'marketplace' ? 'apps/api/src/' : null;
  const all = git(repo, ['ls-tree', '-r', '--name-only', sha]).split('\n').map((s) => s.trim()).filter(Boolean);
  const files = all.filter((p) => (label === 'clinic' ? (p.startsWith('apps/') || p.startsWith('src/') || p.startsWith('packages/')) : p.startsWith(prefix)) && p.endsWith('.ts') && !SPEC_FILE_RE.test(p));
  const specs = files.map((p) => `${sha}:${p}\n`).join('');
  const blobs = files.length ? parseCatFileBatch(execFileSync('git', ['-C', repo, 'cat-file', '--batch'], { input: specs, maxBuffer: 512 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] }), files.length) : [];
  const allCalls = [], allHandles = [];
  files.forEach((p, idx) => {
    const r = analyzeSource({ path: p, text: blobs[idx] });
    allCalls.push(...r.calls); allHandles.push(...r.handles);
  });
  const ph = allCalls.filter((c) => c.modelProp === 'providerHealth');
  const ie = allCalls.filter((c) => c.modelProp === 'inboundEventInbox');
  const comm = allCalls.filter((c) => c.modelProp === 'communication');
  const commOps = comm.filter((c) => c.bucket === 'src/ops/');
  const countAcp = (sub) => git(repo, ['grep', '-n', '-E', '\\.auditChainCheckpoint\\.', sha, '--', sub, ':(exclude)*.spec.ts', ':(exclude)*.test.ts'], true).trim().split('\n').filter(Boolean).length;
  const acpRoot = label === 'backend-components' ? 'src' : 'apps/api/src';
  const acpRefs = { allSrc: countAcp(acpRoot), opsDir: label === 'backend-components' ? countAcp('src/ops') : null };
  const rawGrepLines = (re) => git(repo, ['grep', '-n', '-E', re, sha, '--', label === 'clinic' ? '.' : label === 'backend-components' ? 'src' : 'apps/api/src', ':(exclude)*.spec.ts', ':(exclude)*.test.ts', ':(exclude)*.d.ts'], true).trim().split('\n').filter(Boolean).length;
  return {
    label,
    sha,
    filesScanned: files.length,
    ProviderHealth: summarizeCalls(ph),
    InboundEventInbox: summarizeCalls(ie),
    rawDelegateLineCountGrep: { providerHealth: rawGrepLines('providerHealth\\.[A-Za-z]+[[:space:]]*\\('), inboundEventInbox: rawGrepLines('inboundEventInbox\\.[A-Za-z]+[[:space:]]*\\(') },
    communicationAllDirs: summarizeCalls(comm),
    communicationOpsDir: summarizeCalls(commOps),
    auditChainCheckpointRefs: acpRefs,
    delegateHandleReferences: allHandles.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line)),
  };
}

/** Pure cross-repo summary with the S3/S5 decision predicates and the ops 8 + 2 arithmetic check. */
export function buildDecisionSummary(repos) {
  const bc = repos['backend-components'], mp = repos.marketplace, cl = repos.clinic ?? null;
  const phBc = bc.ProviderHealth, phMp = mp.ProviderHealth, ieBc = bc.InboundEventInbox, ieMp = mp.InboundEventInbox;
  const phOutsideProviders = phBc.sites.filter((s) => s.bucket !== 'src/providers/');
  const phOutsideReads = phOutsideProviders.filter((s) => s.kind === 'read').length;
  const isWebhooksDir = (s) => s.bucket === 'src/webhooks/webhook-inbox.store.ts' || s.bucket === 'src/webhooks/other';
  const ieOutsideModule = ieBc.sites.filter((s) => !isWebhooksDir(s));
  const ieOutsideStoreFile = ieBc.sites.filter((s) => s.bucket !== 'src/webhooks/webhook-inbox.store.ts');
  const ieOpsReads = ieBc.sites.filter((s) => s.bucket === 'src/ops/' && s.kind === 'read');
  const commOpsCount = bc.communicationOpsDir.byMethod.count ?? 0;
  const commOpsNonCount = bc.communicationOpsDir.callExpressions - commOpsCount;
  const mpDirectPH = phMp.callExpressions, mpDirectIE = ieMp.callExpressions;
  return {
    ProviderHealth: {
      bcTotal: phBc.callExpressions, bcReads: phBc.readCalls, bcWrites: phBc.writeCalls, bcUnknown: phBc.unknownMethodCalls,
      mpDirect: mpDirectPH, clinicDirect: cl ? cl.ProviderHealth.callExpressions : null,
      outsideProvidersDirCalls: phOutsideProviders.length, outsideProvidersDirReads: phOutsideReads,
      outsideProvidersDirSites: phOutsideProviders,
      ownerProvidersDirByMethod: phBc.byBucket['src/providers/'] !== undefined ? phBc.sites.filter((s) => s.bucket === 'src/providers/').reduce((acc, s) => { acc[s.method] = (acc[s.method] ?? 0) + 1; return acc; }, {}) : {},
    },
    InboundEventInbox: {
      bcTotal: ieBc.callExpressions, bcReads: ieBc.readCalls, bcWrites: ieBc.writeCalls, bcUnknown: ieBc.unknownMethodCalls,
      mpDirect: mpDirectIE, clinicDirect: cl ? cl.InboundEventInbox.callExpressions : null,
      insideWebhooksModuleDirCalls: ieBc.sites.filter(isWebhooksDir).length,
      outsideWebhooksModuleDirCalls: ieOutsideModule.length,
      outsideWebhooksModuleDirReads: ieOutsideModule.filter((s) => s.kind === 'read').length,
      outsideWebhooksModuleDirSites: ieOutsideModule,
      insideInboxStoreFileCalls: ieBc.byBucket['src/webhooks/webhook-inbox.store.ts'] ?? 0,
      outsideInboxStoreFileCalls: ieOutsideStoreFile.length,
      outsideInboxStoreFileReads: ieOutsideStoreFile.filter((s) => s.kind === 'read').length,
      opsDirReads: ieOpsReads.length,
    },
    opsDashboards: {
      inboundEventInboxOpsReads: ieOpsReads.length,
      communicationCountCallsInOpsDir: commOpsCount,
      communicationNonCountCallsInOpsDir: commOpsNonCount,
      sumInboxReadsPlusCommCount: ieOpsReads.length + commOpsCount,
      opsTenArithmeticMatches: ieOpsReads.length + commOpsCount === 10 && commOpsNonCount === 0,
      auditChainCheckpointRefsBc: bc.auditChainCheckpointRefs,
    },
    targetModelsUnresolvedHandleRefs: [...bc.delegateHandleReferences, ...mp.delegateHandleReferences].filter((h) => h.modelProp !== 'communication'),
    decisionRule: {
      providerHealthZeroOutsideOwnerModule: phOutsideProviders.length === 0,
      inboundEventInboxZeroOutsideWebhooksModuleDir: ieOutsideModule.length === 0,
      inboundEventInboxZeroDirectInMarketplaceRepo: mpDirectIE === 0,
      recommendedShape: (phOutsideProviders.length === 0 && ieOutsideModule.length === 0) ? 'S5-only candidate on delegate count (subject to mounted-process and route checks)' : 'S5 for admin slices plus narrow owner read delegation (S1/S3 read ops, not replica S3) for outside-module readers — see decision note',
    },
  };
}

function selfTest() {
  let n = 0;
  const ok = (cond, msg) => { n++; if (!cond) { console.error('SELF-TEST FAIL: ' + msg); process.exit(1); } };
  const code = [
    '// this.prisma.providerHealth.findMany() in comment must not count',
    'const a = await this.prisma.providerHealth.findMany({ where: {} }); const b = await p.inboundEventInbox.groupBy({ by: ["orgId"] });',
    '/* multi',
    '   line comment mentions tx.inboundEventInbox.deleteMany({}) */ const c = db.providerHealth.upsert({});',
    'const d = tx.inboundEventInbox.findUnique({ where: { id: 1 } }); const w = tx.inboundEventInbox.create({});',
    'const handle = this.prisma.inboundEventInbox;',
    'const e = prisma.providerHealth.customUnknown({});',
    'const tpl = `value ${this.providerHealth.count()}`;',
  ].join('\n');
  const r = analyzeSource({ path: 'src/ops/mixed.service.ts', text: code });
  const ph = summarizeCalls(r.calls.filter((c) => c.modelProp === 'providerHealth'));
  const ie = summarizeCalls(r.calls.filter((c) => c.modelProp === 'inboundEventInbox'));
  ok(ph.callExpressions === 4, `ph calls expected 4 got ${ph.callExpressions}`);
  ok(ph.readCalls === 2 && ph.writeCalls === 1 && ph.unknownMethodCalls === 1, `ph kinds ${ph.readCalls}/${ph.writeCalls}/${ph.unknownMethodCalls}`);
  ok(ie.callExpressions === 3 && ie.readCalls === 2 && ie.writeCalls === 1, `ie counts ${ie.callExpressions} ${ie.readCalls}/${ie.writeCalls}`);
  ok(r.calls.some((c) => c.line === 2 && c.method === 'findMany') && r.calls.some((c) => c.line === 2 && c.modelProp === 'inboundEventInbox'), 'two calls on one line counted individually');
  ok(r.calls.some((c) => c.method === 'upsert' && c.line === 4), 'multiline block comment line numbers preserved (upsert on line 4)');
  ok(ie.sites.some((s) => s.method === 'groupBy' && s.kind === 'read'), 'groupBy classified as read');
  ok(r.handles.length === 1 && r.handles[0].modelProp === 'inboundEventInbox' && r.handles[0].line === 6, 'non-call delegate handle reference surfaced');
  ok(r.calls.every((c) => c.bucket === 'src/ops/'), 'ops path bucket assigned');
  ok(pathBucket('src/webhooks/webhook-inbox.store.ts') === 'src/webhooks/webhook-inbox.store.ts', 'store file bucket distinct');
  ok(pathBucket('src/webhooks/webhooks.service.ts') === 'src/webhooks/other', 'other webhooks file bucket distinct');
  ok(pathBucket('src/providers/providers.service.ts') === 'src/providers/', 'providers bucket');
  ok(pathBucket('apps/api/src/foo.service.ts') === 'other', 'mp path bucket');
  ok(SPEC_FILE_RE.test('a.spec.ts') && SPEC_FILE_RE.test('a.test.ts') && SPEC_FILE_RE.test('a.d.ts') && !SPEC_FILE_RE.test('a.ts'), 'spec filter');

  // Pure summary bucket + S3/S5 predicate checks on synthetic repo summaries
  const mkCall = (path, line, modelProp, method) => ({ path, line, column: 0, modelProp, method, kind: kindOfMethod(method), bucket: pathBucket(path) });
  const mkRepo = (phCalls, ieCalls, commCount = 2, commNonCount = 0) => ({
    ProviderHealth: summarizeCalls(phCalls), InboundEventInbox: summarizeCalls(ieCalls),
    communicationOpsDir: summarizeCalls([
      ...Array.from({ length: commCount }, (_, i) => mkCall('src/ops/internal-dashboards.service.ts', 324 + i, 'communication', 'count')),
      ...Array.from({ length: commNonCount }, (_, i) => mkCall('src/ops/internal-dashboards.service.ts', 500 + i, 'communication', 'update')),
    ]),
    auditChainCheckpointRefs: { allSrc: 4, opsDir: 4 }, delegateHandleReferences: [],
  });
  const phIn = [mkCall('src/providers/providers.service.ts', 76, 'providerHealth', 'findMany'), mkCall('src/providers/providers.service.ts', 104, 'providerHealth', 'upsert')];
  const ie16 = [
    mkCall('src/webhooks/webhook-inbox.store.ts', 19, 'inboundEventInbox', 'findUnique'),
    ...['upsert', 'updateMany', 'create', 'updateMany', 'deleteMany', 'updateMany'].map((m, i) => mkCall('src/webhooks/webhook-inbox.store.ts', 24 + i, 'inboundEventInbox', m)),
    mkCall('src/webhooks/webhooks.service.ts', 74, 'inboundEventInbox', 'findMany'),
    ...Array.from({ length: 7 }, (_, i) => mkCall('src/ops/control-center-customer-success.service.ts', 408 + i * 7, 'inboundEventInbox', i === 3 ? 'findFirst' : 'groupBy')),
    mkCall('src/ops/executive-dashboard.service.ts', 807, 'inboundEventInbox', 'count'),
  ];
  ok(ie16.length === 16, 'synthetic ie16 length 16');
  const sAll = buildDecisionSummary({ 'backend-components': mkRepo(phIn, ie16, 2, 0), marketplace: mkRepo([], [], 0, 0) });
  ok(sAll.InboundEventInbox.bcTotal === 16 && sAll.InboundEventInbox.bcReads === 10 && sAll.InboundEventInbox.bcWrites === 6, `ie16 split 10/6 got ${sAll.InboundEventInbox.bcReads}/${sAll.InboundEventInbox.bcWrites}`);
  ok(sAll.InboundEventInbox.opsDirReads === 8 && sAll.opsDashboards.opsTenArithmeticMatches === true, 'ops 8 + comm 2 = 10 arithmetic matches');
  ok(sAll.InboundEventInbox.outsideWebhooksModuleDirCalls === 8 && sAll.InboundEventInbox.insideWebhooksModuleDirCalls === 8, 'webhooks module inside/outside 8 and 8');
  ok(sAll.InboundEventInbox.insideInboxStoreFileCalls === 7 && sAll.InboundEventInbox.outsideInboxStoreFileCalls === 9, 'store file inside 7 / outside 9');
  
  ok(sAll.decisionRule.providerHealthZeroOutsideOwnerModule === true && sAll.ProviderHealth.bcReads === 1 && sAll.ProviderHealth.bcWrites === 1, 'PH 1 read + 1 write inside providers');
  const phOutside = buildDecisionSummary({ 'backend-components': mkRepo([...phIn, mkCall('src/ops/other.service.ts', 5, 'providerHealth', 'findFirst')], ie16, 2, 0), marketplace: mkRepo([], [], 0, 0) });
  ok(phOutside.decisionRule.providerHealthZeroOutsideOwnerModule === false && phOutside.ProviderHealth.outsideProvidersDirReads === 1, 'PH outside reader flips predicate to S5-plus-read');
  const nonCountComm = buildDecisionSummary({ 'backend-components': mkRepo(phIn, ie16, 2, 1), marketplace: mkRepo([], [], 0, 0) });
  ok(nonCountComm.opsDashboards.opsTenArithmeticMatches === false, 'extra non-count ops communication call flagged');

  const payload1 = 'ab\ncd', payload2 = '\u00e9x';
  const raw1 = Buffer.from(payload1, 'utf8'), raw2 = Buffer.from(payload2, 'utf8');
  const batchBuf = Buffer.concat([Buffer.from(`0000000000000000000000000000000000000001 blob ${raw1.length}\n`), raw1, Buffer.from('\n'), Buffer.from(`0000000000000000000000000000000000000002 blob ${raw2.length}\n`), raw2, Buffer.from('\n')]);
  const parsedBatch = parseCatFileBatch(batchBuf, 2);
  ok(parsedBatch[0] === payload1 && parsedBatch[1] === payload2, 'cat-file batch parser handles newlines and multibyte utf8 by byte length');
  console.log(`SELF-TEST PASS (${n} assertions)`);
}

const isMain = (() => {
  try { return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();

if (isMain) {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) { selfTest(); process.exit(0); }
  const o = { mpRef: 'origin/main', bcRef: 'origin/main', clinicRef: 'origin/main' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--mp') o.mp = argv[++i];
    else if (a === '--bc') o.bc = argv[++i];
    else if (a === '--mp-ref') o.mpRef = argv[++i];
    else if (a === '--bc-ref') o.bcRef = argv[++i];
    else if (a === '--clinic') o.clinic = argv[++i];
    else if (a === '--clinic-ref') o.clinicRef = argv[++i];
    else { console.error(`unknown arg: ${a}`); process.exit(2); }
  }
  if (!o.mp || !o.bc) { console.error('usage: --mp <repo> --bc <repo> [--mp-ref ref] [--bc-ref ref] [--clinic <repo> --clinic-ref ref] | --self-test'); process.exit(2); }
  const repos = {
    marketplace: scanRepo(o.mp, o.mpRef, 'marketplace'),
    'backend-components': scanRepo(o.bc, o.bcRef, 'backend-components'),
  };
  if (o.clinic) repos.clinic = scanRepo(o.clinic, o.clinicRef, 'clinic');
  const out = {
    schema: 'kiorly.p12-31-reader-count/1',
    label: 'STATIC measurement from git objects only (git ls-tree + git show <sha>:<path>); specs excluded; comment-stripped; each delegate call expression counted once (any receiver alias); groupBy/count are reads',
    repos: Object.fromEntries(Object.entries(repos).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
    decisionSummary: buildDecisionSummary(repos),
  };
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}
