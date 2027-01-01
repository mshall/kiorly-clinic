// Unit tests for c02-evidence.mjs (AH-C2 criterion 2 record emitter). FIXTURE_TESTED only: every name, SHA, host and count is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';
import { buildEvidence, rowContext, main, sha256Hex, MAX_FILE_BYTES } from './c02-evidence.mjs';
import { canonical, sha256hex as auditHex } from './foreign-secret-audit.mjs';

const MANIFEST = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const ctx = rowContext(MANIFEST);
const NOW = new Date('2026-12-28T12:00:00Z');
const FILES = new Map();
const put = (name, text) => { FILES.set(name, Buffer.from(text)); return { file: name, sha256: sha256Hex(Buffer.from(text)) }; };
const readFile = (p) => { if (!FILES.has(p)) throw new Error('ENOENT'); return FILES.get(p); };

const roles = (db) => ['owner', 'migrator', 'app_rw', 'reader'].map((r) => `${db.slice(-4)}_${r}`);
const rawDoc = () => ({ schema: 'c02-catalog/1', environment: 'TEST', runId: 'run-c2-1', targetHost: 'test-db.example.net', executedAtUtc: '2026-12-28T10:30:00Z', view: 'catalog', databases: ['kiorly_provider', 'kiorly_marketplace', 'platform'].map((db) => ({ db, roles: roles(db) })) });
const auditRoots = () => Object.fromEntries(['clinic', 'marketplace', 'provider', 'workspace', 'backend'].map((r) => [r, { provided: true }]));
const auditDoc = () => ({ tool: 'foreign-secret-audit', criterionClaim: 'NONE', registersEvidence: false, coverageStatus: 'COMPLETE', coverage: { roots: auditRoots() }, summary: { foreign_secrets: 0, foreign_env_files: 0, unclassified_references: 0, coverage_complete: true }, metric: { foreign_secrets: 0 }, findings: [], exit: 0, reportSha256: 'a'.repeat(64) });
const controlDoc = () => ({ ...auditDoc(), summary: { foreign_secrets: 1, foreign_env_files: 0, unclassified_references: 0, coverage_complete: true }, metric: { foreign_secrets: 1 }, findings: [{ kind: 'foreign_secret', set: 's', service: 'svc', name: 'X_TOKEN' }], exit: 1, reportSha256: 'b'.repeat(64), negativeControl: { fired: true, baselineForeign: 0, injectedForeign: 1 } });
const meta = () => ({ shaSet: Object.fromEntries(ctx.repos.map((r) => [r, MANIFEST.candidate.repos[r].sha])), verifiers: [{ agent: 'deepseek', session: 'd-c02' }, { agent: 'kimi', session: 'k-c02' }], claimed: { roles_total: 12, foreign_secrets: 0 } });
const build = (mutRaw, mutIn, o = {}) => {
  const doc = rawDoc(); if (mutRaw) mutRaw(doc);
  const rep = auditDoc(); if (o.mutRep) o.mutRep(rep);
  const ctl = controlDoc(); if (o.mutCtl) o.mutCtl(ctl);
  if (rep.reportSha256 === 'a'.repeat(64)) seal(rep);
  if (ctl.reportSha256 === 'b'.repeat(64)) seal(ctl);
  else if (ctl.reportSha256 === 'a'.repeat(64)) ctl.reportSha256 = rep.reportSha256; // legacy intent: the control declares the same hash as the report
  const input = { raw: put('raw.json', o.rawText ?? JSON.stringify(doc)), audit: { report: put('audit.json', JSON.stringify(rep)), negativeControl: put('control.json', JSON.stringify(ctl)) }, meta: meta() };
  if (mutIn) mutIn(input);
  return buildEvidence(input, { now: o.now ?? NOW, ctx, heads: meta().shaSet, readFile });
};
const seal = (d) => { const { reportSha256, ...rest } = d; d.reportSha256 = auditHex(canonical(rest)); return d; };
const codes = (r) => r.refusals.map((x) => x.code);

test('positive: metrics recomputed from the catalog and audit files, record valid against row 2', () => {
  const r = build();
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.evidence.measured, { roles_total: 12, foreign_secrets: 0 });
  assert.equal(r.evidence.criterion, 2); assert.equal(r.evidence.environment, 'TEST'); assert.equal(r.evidence.kind, 'MEASURED');
  assert.deepEqual(validateRecord(r.evidence), []);
  assert.deepEqual(checkAgainstRow(r.evidence, MANIFEST, NOW).errs, []);
  assert.match(r.evidence.notes, /operator-attested/);
  assert.doesNotMatch(JSON.stringify(r.evidence), /\bMET\b/);
});

const REDS = [
  ['fixture marker notEvidence', (d) => { d.notEvidence = true; }, ['FIXTURE_AGGREGATE']],
  ['fixture kind marker', (d) => { d.kind = 'local_fixture_aggregate'; }, ['FIXTURE_AGGREGATE']],
  ['typed measured in raw', (d) => { d.measured = { roles_total: 12 }; }, ['TYPED_MEASURED']],
  ['unknown raw field', (d) => { d.extra = 1; }, ['UNKNOWN_FIELD']],
  ['unknown database entry field', (d) => { d.databases[0].extra = 1; }, ['UNKNOWN_FIELD']],
  ['missing database is UNKNOWN not zero', (d) => { d.databases.pop(); }, ['DB_MISSING']],
  ['duplicate database', (d) => { d.databases.push({ ...d.databases[0] }); }, ['DB_DUPLICATE']],
  ['unknown database', (d) => { d.databases.push({ db: 'other', roles: [] }); }, ['DB_UNKNOWN']],
  ['3 roles in a database', (d) => { d.databases[0].roles.pop(); }, ['ROLES_COUNT']],
  ['5 roles in a database', (d) => { d.databases[0].roles.push('extra_role'); }, ['ROLES_COUNT']],
  ['duplicate role names', (d) => { d.databases[0].roles[1] = d.databases[0].roles[0]; }, ['ROLES_INVALID']],
  ['bad role name', (d) => { d.databases[0].roles[0] = 'Bad Role'; }, ['ROLES_INVALID']],
  ['view not catalog', (d) => { d.view = 'all'; }, ['VIEW_INVALID']],
  ['connection string', (d) => { d.note = 'x'; d.databases[0].roles[0] = 'postgresql://u@h/db'; }, ['CONNECTION_STRING']],
  ['env DEMO', (d) => { d.environment = 'DEMO'; }, ['ENV_NOT_TEST']],
  ['env missing', (d) => { delete d.environment; }, ['ENV_NOT_TEST']],
  ['runId missing', (d) => { delete d.runId; }, ['RUN_ID_MISSING']],
  ['localhost host', (d) => { d.targetHost = 'localhost'; }, ['HOST_NOT_TEST']],
  ['private ip host', (d) => { d.targetHost = '10.0.0.5'; }, ['HOST_NOT_TEST']],
  ['hex ip host', (d) => { d.targetHost = '0x7f.0.0.1'; }, ['HOST_NOT_TEST']],
  ['.internal host', (d) => { d.targetHost = 'db.internal'; }, ['HOST_NOT_TEST']],
  ['.test host', (d) => { d.targetHost = 'db.test'; }, ['HOST_NOT_TEST']],
  ['ipv6 ULA host', (d) => { d.targetHost = '[fd00::1]'; }, ['HOST_NOT_TEST']],
  ['host a..b', (d) => { d.targetHost = 'a..b'; }, ['HOST_NOT_TEST']],
  ['host port 0', (d) => { d.targetHost = 'x.example:0'; }, ['HOST_NOT_TEST']],
  ['host userinfo', (d) => { d.targetHost = 'u@x.example'; }, ['HOST_NOT_TEST']],
  ['host padded whitespace', (d) => { d.targetHost = ' test-db.example.net'; }, ['HOST_NOT_TEST']],
  ['host trailing dot', (d) => { d.targetHost = 'test-db.example.net.'; }, ['HOST_NOT_TEST']],
  ['host decimal form', (d) => { d.targetHost = '2130706433'; }, ['HOST_NOT_TEST']],
  ['host .local', (d) => { d.targetHost = 'db.local'; }, ['HOST_NOT_TEST']],
  ['host missing', (d) => { delete d.targetHost; }, ['HOST_NOT_TEST']],
  ['time not strict ISO', (d) => { d.executedAtUtc = '2026-12-28 10:30'; }, ['TIME_INVALID']],
  ['impossible date', (d) => { d.executedAtUtc = '2026-02-31T10:30:00Z'; }, ['TIME_INVALID']],
  ['future run', (d) => { d.executedAtUtc = '2026-12-28T13:00:00Z'; }, ['RUN_FUTURE']],
  ['stale run (> 72 h)', (d) => { d.executedAtUtc = '2026-12-20T10:00:00Z'; }, ['RUN_STALE']],
];
for (const [name, mut, want] of REDS) test(`refuses: ${name}`, () => {
  const r = build(mut);
  assert.equal(r.ok, false);
  for (const c of want) assert.ok(codes(r).includes(c), `${codes(r)} should include ${c}`);
});

const AUDIT_REDS = [
  ['audit coverage incomplete', (d) => { d.coverageStatus = 'UNKNOWN coverage'; d.summary.coverage_complete = false; d.metric.foreign_secrets = null; }, ['AUDIT_COVERAGE']],
  ['audit missing a root', (d) => { delete d.coverage.roots.backend; }, ['AUDIT_COVERAGE']],
  ['audit summary disagrees with findings', (d) => { d.findings = [{ kind: 'foreign_secret', set: 's', service: 'x', name: 'Y' }]; }, ['AUDIT_INCONSISTENT']],
  ['audit foreign secret found', (d) => { d.summary.foreign_secrets = 1; d.metric.foreign_secrets = 1; d.findings = [{ kind: 'foreign_secret', set: 's', service: 'x', name: 'Y' }]; d.exit = 1; }, ['AUDIT_NOT_CLEAN']],
  ['audit foreign env file', (d) => { d.summary.foreign_env_files = 1; }, ['AUDIT_NOT_CLEAN']],
  ['audit unclassified reference', (d) => { d.summary.unclassified_references = 2; }, ['AUDIT_NOT_CLEAN']],
  ['audit metric differs from summary', (d) => { d.metric.foreign_secrets = 5; }, ['AUDIT_INCONSISTENT']],
  ['audit wrong tool', (d) => { d.tool = 'other'; }, ['AUDIT_INVALID']],
  ['audit claims criterion', (d) => { d.criterionClaim = 'MET'; }, ['AUDIT_INVALID']],
  ['measured report is the negative-control run', (d) => { d.negativeControl = { fired: true, baselineForeign: 0, injectedForeign: 1 }; }, ['AUDIT_INVALID']],
];
for (const [name, mut, want] of AUDIT_REDS) test(`refuses: ${name}`, () => {
  const r = build(null, null, { mutRep: mut });
  assert.equal(r.ok, false);
  for (const c of want) assert.ok(codes(r).includes(c), `${codes(r)} should include ${c}`);
});

test('refuses: negative control did not fire, or is the same report', () => {
  assert.ok(codes(build(null, null, { mutCtl: (d) => { d.negativeControl.fired = false; } })).includes('NEGATIVE_CONTROL'));
  assert.ok(codes(build(null, null, { mutCtl: (d) => { d.exit = 0; } })).includes('NEGATIVE_CONTROL'));
  assert.ok(codes(build(null, null, { mutCtl: (d) => { d.reportSha256 = 'a'.repeat(64); } })).includes('NEGATIVE_CONTROL'));
  assert.ok(codes(build(null, (i) => { delete i.audit.negativeControl; })).length > 0);
});

test('refuses: hash mismatch, missing file, oversize, non JSON, typed metrics in input', () => {
  assert.ok(codes(build(null, (i) => { i.raw.sha256 = 'a'.repeat(64); })).includes('RAW_HASH_MISMATCH'));
  assert.ok(codes(build(null, (i) => { i.audit.report.sha256 = 'a'.repeat(64); })).includes('RAW_HASH_MISMATCH'));
  assert.ok(codes(build(null, (i) => { i.raw.file = 'nope.json'; })).includes('RAW_MISSING'));
  assert.ok(codes(build(null, (i) => { i.raw.sha256 = 'zz'; })).includes('RAW_MISSING'));
  assert.ok(codes(build(null, null, { rawText: 'not json' })).includes('RAW_MALFORMED'));
  assert.ok(codes(build(null, null, { rawText: 'x'.repeat(MAX_FILE_BYTES + 1) })).includes('RAW_TOO_LARGE'));
  assert.ok(codes(build(null, (i) => { i.measured = { roles_total: 12, foreign_secrets: 0 }; })).includes('TYPED_MEASURED'));
  assert.ok(codes(build(null, (i) => { i.roles_total = 12; })).includes('TYPED_MEASURED'));
});

test('refuses unknown fields in input, audit, meta, claimed and shaSet', () => {
  assert.ok(codes(build(null, (i) => { i.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.audit.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.audit.report.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.meta.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.meta.claimed.extra = 1; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.other = 'a'.repeat(39) + 'b'; })).includes('UNKNOWN_FIELD'));
  assert.ok(codes(build(null, (i) => { i.raw.extra = 1; })).includes('UNKNOWN_FIELD'));
});

test('claimed counts must equal the recomputation; claims never replace it', () => {
  assert.ok(codes(build(null, (i) => { i.meta.claimed = { roles_total: 11, foreign_secrets: 0 }; })).includes('CLAIM_MISMATCH'));
  assert.ok(codes(build(null, (i) => { delete i.meta.claimed; })).includes('CLAIM_MISSING'));
  assert.ok(codes(build(null, (i) => { i.meta.claimed = { roles_total: 12, foreign_secrets: 1 }; })).includes('CLAIM_MISMATCH'));
});

test('refuses: shaSet missing, wrong head, placeholder; verifiers missing or same family or author family', () => {
  assert.ok(codes(build(null, (i) => { delete i.meta.shaSet.clinic; })).includes('SHASET_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.clinic = 'ab'.repeat(20); })).includes('SHASET_MISMATCH'));
  assert.ok(codes(build(null, (i) => { i.meta.shaSet.clinic = 'a'.repeat(40); })).includes('SHASET_INVALID'));
  assert.ok(codes(build(null, (i) => { delete i.meta.verifiers; })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers = [{ agent: 'deepseek', session: 'a' }, { agent: 'deepseek', session: 'b' }]; })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers = [{ agent: 'claude-x', session: 'a' }, { agent: 'kimi', session: 'b' }]; })).includes('VERIFIERS_INVALID'));
  assert.ok(codes(build(null, (i) => { i.meta.verifiers[1].session = i.meta.verifiers[0].session; })).includes('VERIFIERS_INVALID'));
});

test('CLI: writes one valid record, never overwrites, refuses bad input with exit 1 and bad usage with 2', () => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'c02ev-'));
  try {
    const wr = (n, t) => { writeFileSync(join(dir, n), t); return { file: n, sha256: sha256Hex(Buffer.from(t)) }; };
    const results = { raw: wr('raw.json', JSON.stringify(rawDoc())), audit: { report: wr('a.json', JSON.stringify(seal(auditDoc()))), negativeControl: wr('c.json', JSON.stringify(seal(controlDoc()))) }, meta: meta() };
    writeFileSync(join(dir, 'results.json'), JSON.stringify(results));
    writeFileSync(join(dir, 'heads.json'), JSON.stringify(meta().shaSet));
    process.env.KIORLY_C02_EVIDENCE_TEST = '1';
    const out = join(dir, 'c02.json'); let o = ''; let e = '';
    const io = { out: (s) => { o += s; }, err: (s) => { e += s; } };
    const args = ['--results', join(dir, 'results.json'), '--heads', join(dir, 'heads.json'), '--out', out, '--now', '2026-12-28T12:00:00Z'];
    assert.equal(main(args, io), 0, e);
    assert.ok(existsSync(out)); assert.doesNotMatch(o, /\bMET\b/);
    assert.equal(main(args, io), 1); // exists
    assert.equal(main(['--results', join(dir, 'results.json')], io), 2);
    writeFileSync(join(dir, 'results2.json'), JSON.stringify({ ...results, raw: wr('raw2.json', JSON.stringify({ ...rawDoc(), environment: 'LIVE' })) }));
    assert.equal(main(['--results', join(dir, 'results2.json'), '--heads', join(dir, 'heads.json'), '--out', join(dir, 'o2.json'), '--now', '2026-12-28T12:00:00Z'], io), 1);
    assert.equal(existsSync(join(dir, 'o2.json')), false);
  } finally { delete process.env.KIORLY_C02_EVIDENCE_TEST; rmSync(dir, { recursive: true, force: true }); }
});

const same = (r) => r.refusals.some((x) => x.code === 'NEGATIVE_CONTROL' && /same report/.test(x.message));
test('refuses: negative control bound to the same file as the audit report (by computed sha256)', () => {
  const r = build(null, (i) => { i.audit.negativeControl = { ...i.audit.report }; });
  assert.equal(r.ok, false);
  assert.ok(same(r));
});
test('refuses: same path bound twice, even when hashes are declared differently elsewhere', () => {
  const r = build(null, (i) => { i.audit.negativeControl = { file: i.audit.report.file, sha256: i.audit.report.sha256 }; });
  assert.ok(same(r));
});
test('refuses: a copy of the audit report with an edited declared reportSha256 used as negative control', () => {
  const r = build(null, (i) => { const d = auditDoc(); seal(d); d.reportSha256 = 'c'.repeat(64); i.audit.negativeControl = put('copy.json', JSON.stringify(d)); });
  assert.equal(r.ok, false);
  assert.ok(codes(r).includes('AUDIT_HASH_MISMATCH') || same(r));
});
test('refuses: a copy whose declared hash was re-sealed after an edit is still the same content as the report', () => {
  const r = build(null, (i) => { const d = auditDoc(); seal(d); d.coverage.extra = 1; const e = auditDoc(); seal(e); const ctl2 = { ...e, coverage: { ...e.coverage } }; i.audit.negativeControl = put('copy2.json', JSON.stringify(ctl2)); });
  assert.ok(same(r));
});
test('refuses: declared reportSha256 differs from the hash of its own content (report and control)', () => {
  assert.ok(codes(build(null, null, { mutRep: (d) => { d.reportSha256 = 'c'.repeat(64); } })).includes('AUDIT_HASH_MISMATCH'));
  assert.ok(codes(build(null, null, { mutCtl: (d) => { d.reportSha256 = 'd'.repeat(64); } })).includes('AUDIT_HASH_MISMATCH'));
  assert.ok(codes(build(null, null, { mutRep: (d) => { d.summary.unclassified_references = 0; d.metric.foreign_secrets = 0; delete d.reportSha256; d.reportSha256 = 'c'.repeat(64); } })).includes('AUDIT_HASH_MISMATCH'));
});
test('accepts: distinct files with consistent self-hashes (baseline still passes)', () => {
  assert.equal(build().ok, true);
});
const derived = (r) => r.refusals.some((e) => e.code === 'NEGATIVE_CONTROL' && /derived from the reports/.test(e.message));
const fnd = (n) => Array.from({ length: n }, (_, k) => ({ kind: 'foreign_secret', set: 's', service: 'svc', name: `X_${k}` }));
const ctlWith = (n, inj, base = 0) => (d) => { d.summary.foreign_secrets = n; d.metric.foreign_secrets = n; d.findings = fnd(n); d.negativeControl = { fired: true, baselineForeign: base, injectedForeign: inj }; d.exit = n ? 1 : 0; };
test('refuses: clean-report copy declared fired with injectedForeign 1 (forged control)', () => {
  const r = build(null, null, { mutCtl: (d) => { d.summary.foreign_secrets = 0; d.metric.foreign_secrets = 0; d.findings = []; d.exit = 1; d.negativeControl = { fired: true, baselineForeign: 0, injectedForeign: 1 }; } });
  assert.equal(r.ok, false); assert.ok(derived(r));
});
test('refuses: declared injectedForeign differs from the control own summary (5 vs 1)', () => {
  assert.ok(derived(build(null, null, { mutCtl: ctlWith(1, 5) })));
});
test('refuses: injectedForeign 0 with a clean control', () => {
  assert.ok(codes(build(null, null, { mutCtl: ctlWith(0, 0) })).includes('NEGATIVE_CONTROL'));
});
test('refuses: control findings not above the measured baseline', () => {
  const r = build(null, null, { mutRep: (d) => { d.summary.foreign_secrets = 1; d.metric.foreign_secrets = 1; d.findings = fnd(1); d.exit = 1; }, mutCtl: ctlWith(1, 1, 1) });
  assert.equal(r.ok, false); assert.ok(codes(r).includes('NEGATIVE_CONTROL'));
});
test('refuses: declared baseline differs from the derived baseline', () => {
  assert.ok(derived(build(null, null, { mutCtl: ctlWith(2, 2, 1) })));
});
test('accepts: valid control with 3 distinct foreign findings above a clean baseline', () => {
  const r = build(null, null, { mutCtl: ctlWith(3, 3) });
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
});
test('refuses: negative-control baselineForeign differs from the measured report foreign count', () => {
  assert.ok(codes(build(null, null, { mutCtl: (d) => { d.negativeControl.baselineForeign = 1; d.negativeControl.injectedForeign = 2; } })).includes('NEGATIVE_CONTROL'));
});
