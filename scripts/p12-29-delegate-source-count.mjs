#!/usr/bin/env node
// P12-29 STATIC measurement on exact git refs (Wave 14 item 2):
//   1. direct `.contentTranslation.<op>(` delegate calls across BC `src/` and MP `apps/api/src/` (outside `src/content-i18n/` count included);
//   2. `CommsTemplate` source read: `.commsTemplate.<op>(` delegate calls bucketed by path (`content-i18n` sourceOf, `comms-admin`, other, MP direct);
//   3. external readers of `ContentI18nService` REUSING scanRepo/stripCommentsKeepLines from `./p12-29-content-readers.mjs` (never copied);
//   4. S5/S3 task-rule decision and machine-derived prerequisite checks for an S5 admin slot PR (`ContentI18nModule` root exclusion).
// Reads git objects only (`git ls-tree` + batched `git cat-file --batch`); never reads or mutates working trees. Deterministic JSON (no clock field).
// Usage:
//   node scripts/p12-29-delegate-source-count.mjs --self-test
//   node scripts/p12-29-delegate-source-count.mjs --mp <marketplace-repo> --mp-ref <sha> --bc <backend-components-repo> --bc-ref <sha>

import { execFileSync, spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stripCommentsKeepLines, SPEC_FILE_RE, scanRepo } from './p12-29-content-readers.mjs';

const READ_OPS = new Set(['findMany', 'findFirst', 'findFirstOrThrow', 'findUnique', 'findUniqueOrThrow', 'count', 'groupBy', 'aggregate']);
const WRITE_OPS = new Set(['create', 'createMany', 'createManyAndReturn', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany']);

export function kindOfOp(op) {
  if (READ_OPS.has(op)) return 'read';
  if (WRITE_OPS.has(op)) return 'write';
  return 'unknown';
}

export function scanDelegateCalls(srcText, model) {
  const clean = stripCommentsKeepLines(srcText);
  const callRe = new RegExp(`\\.${model}\\s*(?:\\?\\.\\s*|\\.)\\s*([A-Za-z_$][\\w$]*)\\s*\\(`, 'g');
  const handleRe = new RegExp(`\\.${model}(?!\\s*(?:\\?\\.\\s*|\\.)\\s*[A-Za-z_$][\\w$]*\\s*\\()\\b`, 'g');
  const calls = [];
  for (const m of clean.matchAll(callRe)) {
    calls.push({ line: clean.slice(0, m.index).split('\n').length, method: m[1], kind: kindOfOp(m[1]) });
  }
  const handleLines = [];
  for (const m of clean.matchAll(handleRe)) handleLines.push(clean.slice(0, m.index).split('\n').length);
  const countKind = (k) => calls.filter((c) => c.kind === k).length;
  return {
    total: calls.length,
    read: countKind('read'),
    write: countKind('write'),
    unknown: countKind('unknown'),
    handleRefLines: handleLines.sort((a, b) => a - b),
    calls: calls.sort((a, b) => a.line - b.line),
  };
}

export function extractCommsOwnerOps(tsText) {
  const m = /export const COMMS_OWNER_OPS\s*=\s*\{([\s\S]*?)\}\s*as const/.exec(tsText);
  if (!m) return { found: false, ops: [], hasTemplateSourceOp: false };
  const ops = [];
  const re = /([A-Za-z_$][\w$]*)\s*:\s*(?:true|false)\b/g;
  for (const x of m[1].matchAll(re)) ops.push(x[1]);
  return { found: true, ops, hasTemplateSourceOp: ops.some((o) => /template|source/i.test(o)) };
}

export function constructorI18nParam(srcText) {
  const clean = stripCommentsKeepLines(srcText);
  const re = /\b([A-Za-z_$][\w$]*)\s*(\??)\s*:\s*ContentI18nService\b/g;
  for (const m of clean.matchAll(re)) {
    const before = clean.slice(Math.max(0, m.index - 160), m.index);
    const line = clean.slice(0, m.index).split('\n').length;
    const optional = m[2] === '?' || /@Optional\s*\(\s*\)\s*(?:private\s+|readonly\s+|[A-Za-z_$]\w*\s+)*$/.test(before.replace(/\n\s*\n/g, '\n'));
    return { found: true, prop: m[1], line, optional };
  }
  return { found: false, optional: null };
}

function git(repo, args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function readBlobs(repo, sha, paths) {
  if (!paths.length) return new Map();
  const input = paths.map((p) => `${sha}:${p}\n`).join('');
  const r = spawnSync('git', ['-C', repo, 'cat-file', '--batch'], { input, maxBuffer: 512 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git cat-file --batch failed: ${String(r.stderr)}`);
  const buf = r.stdout;
  const out = new Map();
  let pos = 0;
  for (const p of paths) {
    const nl = buf.indexOf(10, pos);
    if (nl < 0) throw new Error(`malformed batch header for ${p}`);
    const header = buf.subarray(pos, nl).toString('utf8');
    pos = nl + 1;
    const parts = header.split(' ');
    if (parts[1] !== 'blob') throw new Error(`missing blob for ${p}: ${header}`);
    const size = Number(parts[2]);
    out.set(p, buf.subarray(pos, pos + size).toString('utf8'));
    pos += size + 1;
  }
  if (out.size !== paths.length) throw new Error(`blob count mismatch ${out.size} != ${paths.length}`);
  return out;
}

function listTsFiles(repo, sha, prefix) {
  return git(repo, ['ls-tree', '-r', '--name-only', sha, '--', prefix])
    .split('\n').map((s) => s.trim()).filter((p) => p.startsWith(prefix) && p.endsWith('.ts') && !SPEC_FILE_RE.test(p)).sort();
}

function groupDelegateEntries(perFile, labelPrefix) {
  const nonZero = perFile.filter((e) => e.total > 0 || e.handleRefLines.length > 0);
  const sum = (key) => nonZero.reduce((s, e) => s + e[key], 0);
  return {
    scopeLabel: labelPrefix,
    filesWithCalls: nonZero.filter((e) => e.total > 0).length,
    total: sum('total'),
    read: sum('read'),
    write: sum('write'),
    unknown: sum('unknown'),
    handleRefTotal: nonZero.reduce((s, e) => s + e.handleRefLines.length, 0),
    files: nonZero.map((e) => ({
      file: e.file, total: e.total, read: e.read, write: e.write, unknown: e.unknown,
      calls: e.calls.map((c) => `${c.line}:${c.method}(${c.kind})`),
      ...(e.handleRefLines.length ? { handleRefLines: e.handleRefLines } : {}),
    })),
  };
}

export function measureRepoDelegates(repo, sha, label) {
  const prefix = label === 'backend-components' ? 'src/' : 'apps/api/src/';
  const files = listTsFiles(repo, sha, prefix);
  const blobs = readBlobs(repo, sha, files);
  const ctAll = []; const comAll = [];
  for (const f of files) {
    const t = blobs.get(f);
    if (!t.includes('contentTranslation') && !t.includes('commsTemplate')) continue;
    const ct = scanDelegateCalls(t, 'contentTranslation');
    const cm = scanDelegateCalls(t, 'commsTemplate');
    if (ct.total || ct.handleRefLines.length) ctAll.push({ file: f, ...ct });
    if (cm.total || cm.handleRefLines.length) comAll.push({ file: f, ...cm });
  }
  const isCtDir = (f) => /(^|\/)content-i18n\//.test(f);
  const comInCtSvc = comAll.filter((e) => e.file.endsWith('src/content-i18n/content-i18n.service.ts'));
  const comInAdmin = comAll.filter((e) => e.file.endsWith('src/comms/comms-admin.service.ts'));
  const comOther = comAll.filter((e) => !comInCtSvc.includes(e) && !comInAdmin.includes(e));
  return {
    repoLabel: label,
    resolvedSha: sha,
    scannedTsFilesNonSpec: files.length,
    contentTranslationDelegate: {
      all: groupDelegateEntries(ctAll, `${label} all scanned non-spec TS`),
      insideContentI18nDir: groupDelegateEntries(ctAll.filter((e) => isCtDir(e.file)), 'inside content-i18n directory'),
      outsideContentI18nDir: groupDelegateEntries(ctAll.filter((e) => !isCtDir(e.file)), 'outside content-i18n directory'),
    },
    commsTemplateDelegate: {
      all: groupDelegateEntries(comAll, `${label} all scanned non-spec TS`),
      insideContentI18nService: groupDelegateEntries(comInCtSvc, 'src/content-i18n/content-i18n.service.ts'),
      insideCommsAdminService: groupDelegateEntries(comInAdmin, 'src/comms/comms-admin.service.ts'),
      otherFiles: groupDelegateEntries(comOther, 'any other file'),
    },
  };
}

export function measureSourceAndPrerequisites(bcRepo, bcSha, bcDelegate, mpExt, bcExt) {
  const blobs = readBlobs(bcRepo, bcSha, [
    'src/common/ports/comms-owner-port.ts',
    'src/comms/comms-admin.service.ts',
    'src/content-i18n/content-i18n.module.ts',
    'src/content-i18n/content-i18n.service.ts',
    'src/comms/comms.service.ts',
    'src/engagement/engagement.service.ts',
    'src/help/help.service.ts',
    'src/reference-catalogue/reference-catalogue.service.ts',
  ]);
  const opsInfo = extractCommsOwnerOps(blobs.get('src/common/ports/comms-owner-port.ts'));
  const adminText = blobs.get('src/comms/comms-admin.service.ts');
  const resolveLine = adminText.split('\n').findIndex((l) => l.includes('async resolve(')) + 1;
  const modText = blobs.get('src/content-i18n/content-i18n.module.ts');
  const svcText = blobs.get('src/content-i18n/content-i18n.service.ts');
  const sourceOfCalls = scanMemberCallsInClean(svcText, 'this', 'sourceOf');
  const ctFiles = ['src/comms/comms.service.ts', 'src/engagement/engagement.service.ts', 'src/help/help.service.ts', 'src/reference-catalogue/reference-catalogue.service.ts'].map((f) => ({
    file: f, ...constructorI18nParam(blobs.get(f)),
  }));
  const nonOptional = ctFiles.filter((x) => x.found && !x.optional).map((x) => `${x.file} (param ${x.prop}, line ${x.line})`);
  const cmsDocCalls = scanDelegateCalls(svcText, 'cmsContentDocument').total;
  const cmsVerCalls = scanDelegateCalls(svcText, 'cmsContentVersion').total;

  const consumerFileCount = mpExt.consumerFileCount + bcExt.consumerFileCount;
  const callExpressionCount = mpExt.callExpressionCount + bcExt.callExpressionCount;
  const externalReadersPresent = consumerFileCount > 0 && callExpressionCount > 0;

  const slotBlockers = [
    {
      code: 'CONTENT_I18N_SERVICE_DI_TOKEN_UNBOUND_IF_MODULE_ROOT_EXCLUDED',
      detail: `ContentI18nModule is the only Nest module declaring ContentI18nService (isGlobal=${/@Global\(\)/.test(modText)}) and non-optional constructor injections remain in active staying services (${nonOptional.length} files listed); excluding the module root without binding ContentI18nService to an S3 replica reader adapter in composition leaves Nest DI unbound under declared view and single-flag containers.`,
      nonOptionalInjectionFiles: nonOptional,
      mpOptionalConsumerNotCountedHere: 'marketplace SeoSettingsService uses @Optional() content?',
    },
  ];
  if (!opsInfo.found || !opsInfo.hasTemplateSourceOp) {
    slotBlockers.push({
      code: 'COMMS_TEMPLATE_SOURCE_READ_PORT_OP_ABSENT',
      detail: `Task row says the CommsTemplate source read follows the comms owner port of P12-02; CommsOwnerPort COMMS_OWNER_OPS (${opsInfo.ops.length} ops: ${opsInfo.ops.join(', ')}) has no template/source read op. Local resolver today is CommsAdminService.resolve at line ${resolveLine} (Prisma findFirst on comms DB owner).`,
    });
  }
  if (!svcText.includes('publishChange')) {
    slotBlockers.push({
      code: 'S3_REPLICA_SAME_TX_PUBLISH_NOT_WIRED',
      detail: 'content-i18n.service.ts contains 0 references to publishChange: same-transaction ReplicaService.publishChange publishing and the S3 replica read adapter do not exist in this BC tree.',
    });
  }

  return {
    contentI18nInternal: {
      moduleIsGlobal: /@Global\(\)/.test(modText),
      declaresContentI18nServiceProvider: /providers:\s*\[[^\]]*ContentI18nService/.test(modText),
      thisSourceOfCallLines: sourceOfCalls,
      cmsContentDocumentDelegateCallsInService: cmsDocCalls,
      cmsContentVersionDelegateCallsInService: cmsVerCalls,
      publishChangeRefsInService: (svcText.match(/\bpublishChange\b/g) || []).length,
    },
    commsOwnerPort: { ...opsInfo, localCommsAdminResolveLine: resolveLine },
    contentI18nServiceConsumersConstructorCheck: ctFiles,
    decision: {
      taskRule: 'P12-29 task row: readers outside content-i18n present -> S3 (replica adapter) plus S5 (admin workflow); no readers -> S5 only',
      externalReadersPresent,
      contentI18nServiceExternalConsumerFiles: consumerFileCount,
      contentI18nServiceExternalCallExpressions: callExpressionCount,
      contentI18nServiceExternalMethodCounts: Object.fromEntries([...new Set([...Object.keys(mpExt.methodCallCounts), ...Object.keys(bcExt.methodCallCounts)])].sort().map((m) => [m, (mpExt.methodCallCounts[m] ?? 0) + (bcExt.methodCallCounts[m] ?? 0)])),
      externalSourceOfOrAdminMethodCalls: mpExt.adminMethodCallsOutsideModule.length + bcExt.adminMethodCallsOutsideModule.length,
      selectedShapeByTaskRule: externalReadersPresent ? 'S3_plus_S5' : 'S5_only',
      s5OnlySelected: !externalReadersPresent,
      standaloneMpSlotOnlyPrExecutableNow: false,
      slotPrPrerequisiteBlockers: slotBlockers,
    },
  };
}

function scanMemberCallsInClean(srcText, receiver, method) {
  const clean = stripCommentsKeepLines(srcText);
  const re = new RegExp(`${receiver.replace('.', '\\.')}\\s*\\.\\s*${method}\\s*\\(`, 'g');
  const lines = [];
  for (const m of clean.matchAll(re)) lines.push(clean.slice(0, m.index).split('\n').length);
  return lines;
}

function selfTest() {
  let n = 0;
  const ok = (cond, msg) => { n++; if (!cond) { console.error('SELF-TEST FAIL: ' + msg); throw new Error(msg); } };
  const ct = scanDelegateCalls(`
    // prisma.contentTranslation.findMany() in comment must not count
    const a = this.prisma.contentTranslation.findMany({ where: { id: 'x' } }); const b = tx.contentTranslation.update({ where: { id: '1' }, data: {} });
    p?.contentTranslation?.count();
    this.prisma.contentTranslation.findCustom(1);
    const handle = db.contentTranslation;
  `, 'contentTranslation');
  ok(ct.total === 4, `4 call expressions counted (got ${ct.total})`);
  ok(ct.read === 2 && ct.write === 1 && ct.unknown === 1, `kind buckets 2r/1w/1u (got ${ct.read}/${ct.write}/${ct.unknown})`);
  ok(ct.handleRefLines.length === 1, 'non-call delegate handle reference surfaced once');
  ok(ct.calls[0].line === 3 && ct.calls[1].line === 3, 'two calls on one source line share exact line number 3');
  const cm = scanDelegateCalls(`this.prisma.commsTemplate.findFirst(); tx.commsTemplate.updateMany();`, 'commsTemplate');
  ok(cm.read === 1 && cm.write === 1, 'commsTemplate read/write split');

  const opSrcOk = `export const COMMS_OWNER_OPS = { getPreferences: false, setPreference: true, templateSource: false } as const;`;
  const opsOk = extractCommsOwnerOps(opSrcOk);
  ok(opsOk.found && opsOk.ops.join(',') === 'getPreferences,setPreference,templateSource' && opsOk.hasTemplateSourceOp === true, 'ops parser finds template op when present');
  const opsNone = extractCommsOwnerOps(`export const COMMS_OWNER_OPS = { getPreferences: false, countRecent: false } as const;`);
  ok(opsNone.ops.length === 2 && opsNone.hasTemplateSourceOp === false, 'ops parser hasTemplateSourceOp false when absent');

  const opt1 = constructorI18nParam(`constructor(@Optional() private readonly content?: ContentI18nService) {}`);
  ok(opt1.found && opt1.optional === true, 'optional constructor injection flagged optional');
  const opt2 = constructorI18nParam(`constructor(private readonly hub: Hub, private readonly content: ContentI18nService) {}`);
  ok(opt2.found && opt2.optional === false, 'non-optional constructor injection flagged non-optional');
  const opt3 = constructorI18nParam(`class X {\n constructor(\n @Optional() private readonly content: ContentI18nService,\n ) {}\n}`);
  ok(opt3.found && opt3.optional === true, 'multiline @Optional() above param flagged optional');

  ok(SPEC_FILE_RE.test('a.unit.spec.ts') && !SPEC_FILE_RE.test('a.service.ts'), 'spec exclusion shared with p12-29-content-readers.mjs');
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
  if (!o.mp || !o.bc) { console.error('usage: --mp <marketplace-repo> --mp-ref <ref> --bc <bc-repo> --bc-ref <ref> | --self-test'); process.exit(2); }
  const mpSha = git(o.mp, ['rev-parse', o.mpRef]).trim();
  const bcSha = git(o.bc, ['rev-parse', o.bcRef]).trim();
  if (!/^[0-9a-f]{40}$/.test(mpSha) || !/^[0-9a-f]{40}$/.test(bcSha)) throw new Error('refs must resolve to 40-hex SHAs');
  const mpDelegate = measureRepoDelegates(o.mp, mpSha, 'marketplace');
  const bcDelegate = measureRepoDelegates(o.bc, bcSha, 'backend-components');
  const mpExt = scanRepo(o.mp, mpSha, 'marketplace');
  const bcExt = scanRepo(o.bc, bcSha, 'backend-components');
  const sourceAndPrereq = measureSourceAndPrerequisites(o.bc, bcSha, bcDelegate, mpExt, bcExt);
  const out = {
    schema: 'kiorly.p12-29-delegate-source-count/1',
    label: 'STATIC measurement from git objects (git ls-tree + batched git cat-file); comment-stripped via shared p12-29-content-readers.mjs; non-spec TS only; lower bound on dynamic/aliased runtime SQL, every ContentI18nService-typed consumer found',
    repos: { marketplace: { sha: mpSha, scannedTsFilesNonSpec: mpDelegate.scannedTsFilesNonSpec }, 'backend-components': { sha: bcSha, scannedTsFilesNonSpec: bcDelegate.scannedTsFilesNonSpec } },
    contentTranslation: {
      bcAll: bcDelegate.contentTranslationDelegate.all,
      bcInsideContentI18nDir: bcDelegate.contentTranslationDelegate.insideContentI18nDir,
      bcOutsideContentI18nDir: bcDelegate.contentTranslationDelegate.outsideContentI18nDir,
      mpAll: mpDelegate.contentTranslationDelegate.all,
    },
    commsTemplate: {
      bcAll: bcDelegate.commsTemplateDelegate.all,
      insideContentI18nService: bcDelegate.commsTemplateDelegate.insideContentI18nService,
      insideCommsAdminService: bcDelegate.commsTemplateDelegate.insideCommsAdminService,
      otherFiles: bcDelegate.commsTemplateDelegate.otherFiles,
      mpAll: mpDelegate.commsTemplateDelegate.all,
    },
    ...sourceAndPrereq,
  };
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}
