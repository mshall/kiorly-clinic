// Q-387: additive evidenceClass support in the AH-C2 evidence record and the C9 converter (founder decision 28 Dec 2026,
// ANSWER 20261228T1105Z). FIXTURE_TESTED, synthetic data only. A LOCAL_LOOPBACK run never carries a TEST runtime class.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRecord, checkAgainstRow, registerRecord } from './ah-c2-evidence-record.mjs';
import { evaluate, sha256Hex } from './ah-c2-verify.mjs';
import { MUTATIONS, buildReport, fixtureInput } from './payment-ledger-baseline.mjs';
import { convert } from './payment-ledger-evidence.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const RECORD_SCRIPT = join(HERE, 'ah-c2-evidence-record.mjs');
const CONVERT_SCRIPT = join(HERE, 'payment-ledger-evidence.mjs');
const NOW = new Date('2026-12-28T12:00:00Z');
const manifest = () => JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
// The manifest text proposed to the coordinator for rows 9 and 10 (never written to the real manifest here).
const proposed = () => { const m = manifest(); for (const r of m.rows) if (r.id === 9 || r.id === 10) r.allowedEnvironments = ['TEST', 'TEST_SNAPSHOT']; return m; };
// Rows 9 and 10 before the coordinator registers TEST_SNAPSHOT, independent of the real manifest's current state.
const preRegistration = () => { const m = manifest(); for (const r of m.rows) if (r.id === 9 || r.id === 10) r.allowedEnvironments = r.allowedEnvironments.filter((e) => e !== 'TEST_SNAPSHOT'); return m; };
const bytes = (o) => Buffer.from(JSON.stringify(o));
const CLASSES = ['LOCAL_VERIFIED', 'TEST_SNAPSHOT_VERIFIED', 'TEST_VERIFIED', 'TEST_RUNTIME_VERIFIED'];
const SPEC = {
  LOCAL_VERIFIED: { sourceEnvironment: 'SYNTHETIC', executionEnvironment: 'LOCAL_LOOPBACK', environment: 'LOCAL' },
  TEST_SNAPSHOT_VERIFIED: { sourceEnvironment: 'TEST', executionEnvironment: 'LOCAL_LOOPBACK', environment: 'TEST_SNAPSHOT' },
  TEST_VERIFIED: { sourceEnvironment: 'TEST', executionEnvironment: 'AWS_TEST_ISOLATED', environment: 'TEST' },
  TEST_RUNTIME_VERIFIED: { sourceEnvironment: 'TEST', executionEnvironment: 'AWS_TEST_RUNTIME', environment: 'TEST' },
};
const CLASS_FIELDS = ['evidenceClass', 'sourceEnvironment', 'executionEnvironment', 'snapshotId', 'snapshotSha256', 'schemaVersions', 'migrationVersions'];
const SNAP = { snapshotId: 'dumps/test/platform/2026-12-27.sql.gz', snapshotSha256: 'e'.repeat(64) };
const VERS = { schemaVersions: { platform: 'prisma-6' }, migrationVersions: { platform: '20261227120000_ledger_refs' } };

function legacy(m, id = 9) {
  const row = m.rows.find((r) => r.id === id);
  const measured = {}; for (const c of row.threshold.checks) measured[c.metric] = c.value;
  // Q-1057: follow the manifest state: fixed candidate SHAs once H0 registered the heads, synthetic '1'*40 while they are null.
  const shaSet = {}; for (const r of row.applicableRepos) shaSet[r] = m.candidate?.repos?.[r]?.sha ?? '1'.repeat(40);
  return { criterion: id, kind: 'MEASURED', environment: row.allowedEnvironments[0], command: 'node synthetic-check.mjs', expected: 'ok 3/3', actual: 'ok 3/3', skipped: 0, measured, shaSet, executedAtUtc: '2026-12-28T10:00:00Z', validUntilUtc: '2026-12-31T10:00:00Z' };
}
const classFields = (cls, over = {}) => {
  const { environment, ...s } = SPEC[cls];
  return { evidenceClass: cls, ...s, ...SNAP, ...VERS, ...over };
};
const classed = (cls, over = {}, id = 9) => ({ ...legacy(manifest(), id), environment: SPEC[cls].environment, ...classFields(cls), ...over });
const refusedWith = (rec, re) => { const errs = validateRecord(rec); assert.ok(errs.some((e) => re.test(e)), `want ${re}, got ${JSON.stringify(errs)}`); };

// ---- ah-c2-evidence-record.mjs

test('loopback record claiming TEST_VERIFIED is refused', () => {
  refusedWith(classed('TEST_VERIFIED', { executionEnvironment: 'LOCAL_LOOPBACK' }), /TEST_VERIFIED cannot run on executionEnvironment LOCAL_LOOPBACK/);
  refusedWith(classed('TEST_VERIFIED', { executionEnvironment: 'LOCAL_LOOPBACK', environment: 'TEST_SNAPSHOT' }), /cannot run on executionEnvironment LOCAL_LOOPBACK/);
});

test('loopback record claiming TEST_RUNTIME_VERIFIED is refused', () => {
  refusedWith(classed('TEST_RUNTIME_VERIFIED', { executionEnvironment: 'LOCAL_LOOPBACK' }), /TEST_RUNTIME_VERIFIED cannot run on executionEnvironment LOCAL_LOOPBACK/);
  refusedWith(classed('TEST_RUNTIME_VERIFIED', { executionEnvironment: 'AWS_TEST_ISOLATED' }), /cannot run on executionEnvironment AWS_TEST_ISOLATED/);
});

test('TEST_SNAPSHOT_VERIFIED without a 64-hex snapshotSha256 is refused', () => {
  const { snapshotSha256, ...noSha } = classed('TEST_SNAPSHOT_VERIFIED');
  refusedWith(noSha, /missing key "snapshotSha256"/);
  for (const bad of [null, '', 'e'.repeat(63), 'E'.repeat(64), 'g'.repeat(64), 42]) refusedWith(classed('TEST_SNAPSHOT_VERIFIED', { snapshotSha256: bad }), /snapshotSha256/);
  refusedWith(classed('TEST_SNAPSHOT_VERIFIED', { snapshotId: null }), /snapshotId/);
});

test('TEST_SNAPSHOT_VERIFIED needs sourceEnvironment TEST and executionEnvironment LOCAL_LOOPBACK', () => {
  refusedWith(classed('TEST_SNAPSHOT_VERIFIED', { sourceEnvironment: 'SYNTHETIC' }), /TEST_SNAPSHOT_VERIFIED needs sourceEnvironment TEST/);
  refusedWith(classed('TEST_SNAPSHOT_VERIFIED', { executionEnvironment: 'AWS_TEST_ISOLATED' }), /TEST_SNAPSHOT_VERIFIED cannot run on executionEnvironment AWS_TEST_ISOLATED/);
});

test('unknown or malformed evidenceClass is refused', () => {
  for (const bad of ['TEST', 'test_verified', 'MEASURED', '', null, 7, 'constructor', '__proto__']) refusedWith(classed('TEST_VERIFIED', { evidenceClass: bad }), /evidenceClass must be one of/);
});

test('every required field is refused when missing once evidenceClass is present', () => {
  for (const cls of CLASSES) for (const k of CLASS_FIELDS.filter((f) => f !== 'evidenceClass')) {
    const rec = classed(cls); delete rec[k];
    refusedWith(rec, new RegExp(`missing key "${k}"`));
  }
});

test('new fields without evidenceClass fail closed (no half-classed record)', () => {
  for (const k of CLASS_FIELDS.filter((f) => f !== 'evidenceClass')) {
    const rec = classed('TEST_SNAPSHOT_VERIFIED'); delete rec.evidenceClass; rec.environment = 'TEST';
    for (const other of CLASS_FIELDS) if (other !== k && other !== 'evidenceClass') delete rec[other];
    refusedWith(rec, new RegExp(`${k} requires evidenceClass`));
  }
});

test('unknown source or execution environment values are refused', () => {
  refusedWith(classed('TEST_VERIFIED', { sourceEnvironment: 'PROD' }), /sourceEnvironment must be one of/);
  refusedWith(classed('TEST_VERIFIED', { executionEnvironment: 'LAPTOP' }), /executionEnvironment must be one of/);
  refusedWith(classed('LOCAL_VERIFIED', { sourceEnvironment: 'TEST' }), /LOCAL_VERIFIED needs sourceEnvironment SYNTHETIC/);
});

test('the legacy environment field must agree with the class (a snapshot cannot impersonate TEST, local cannot pass as TEST)', () => {
  refusedWith(classed('TEST_SNAPSHOT_VERIFIED', { environment: 'TEST' }), /TEST_SNAPSHOT_VERIFIED must carry environment TEST_SNAPSHOT/);
  refusedWith(classed('LOCAL_VERIFIED', { environment: 'TEST' }), /LOCAL_VERIFIED must carry environment LOCAL/);
  refusedWith(classed('TEST_VERIFIED', { environment: 'LOCAL' }), /TEST_VERIFIED must carry environment TEST/);
  refusedWith(classed('TEST_RUNTIME_VERIFIED', { environment: 'TEST_SNAPSHOT' }), /TEST_RUNTIME_VERIFIED must carry environment TEST/);
});

test('environment TEST_SNAPSHOT is reserved for classed records (an unclassed record cannot use the proposed manifest value)', () => {
  const rec = { ...legacy(manifest(), 9), environment: 'TEST_SNAPSHOT' };
  refusedWith(rec, /environment TEST_SNAPSHOT is reserved for evidenceClass TEST_SNAPSHOT_VERIFIED/);
  assert.equal(registerRecord({ manifest: proposed(), recordBytes: bytes(rec), recordFile: 'evidence/c09-unclassed.json', now: NOW }).ok, false);
});

test('snapshot identity is all or nothing, and only runtime classes may declare no snapshot', () => {
  refusedWith(classed('TEST_VERIFIED', { snapshotId: null }), /snapshotId and snapshotSha256 are both set or both null/);
  refusedWith(classed('TEST_VERIFIED', { snapshotSha256: null }), /snapshotId and snapshotSha256 are both set or both null/);
  refusedWith(classed('TEST_VERIFIED', { snapshotId: '../etc/x' }), /snapshotId/);
  refusedWith(classed('TEST_VERIFIED', { snapshotId: 'a b' }), /snapshotId/);
  assert.deepEqual(validateRecord(classed('TEST_RUNTIME_VERIFIED', { snapshotId: null, snapshotSha256: null })), []);
  assert.deepEqual(validateRecord(classed('TEST_VERIFIED', { snapshotId: null, snapshotSha256: null })), []);
});

test('schema and migration versions are non-empty per-database maps of safe strings', () => {
  for (const k of ['schemaVersions', 'migrationVersions']) {
    for (const bad of [{}, [], 'v1', null, { platform: '' }, { platform: 5 }, { 'Bad DB': 'v1' }, { platform: 'v 1' }]) refusedWith(classed('TEST_SNAPSHOT_VERIFIED', { [k]: bad }), new RegExp(`${k} must be a non-empty map`));
  }
});

test('valid LOCAL_VERIFIED validates but is never criterion evidence at registration', () => {
  const m = manifest();
  const rec = { ...legacy(m, 4), environment: 'LOCAL', ...classFields('LOCAL_VERIFIED') };
  assert.deepEqual(validateRecord(rec), []);
  assert.deepEqual(checkAgainstRow(legacy(m, 4), m, NOW).errs, [], 'row 4 accepts the same record without a class');
  const errs = checkAgainstRow(rec, m, NOW).errs;
  assert.equal(errs.length, 1, JSON.stringify(errs));
  assert.match(errs[0], /LOCAL_VERIFIED is never criterion evidence/);
  assert.equal(registerRecord({ manifest: m, recordBytes: bytes(rec), recordFile: 'evidence/c04-local.json', now: NOW }).ok, false);
});

test('valid TEST_SNAPSHOT_VERIFIED validates; rows 9 and 10 accept it only after the coordinator registers TEST_SNAPSHOT', () => {
  for (const id of [9, 10]) {
    const rec = classed('TEST_SNAPSHOT_VERIFIED', {}, id);
    assert.deepEqual(validateRecord(rec), []);
    assert.ok(checkAgainstRow(rec, preRegistration(), NOW).errs.some((e) => new RegExp(`environment TEST_SNAPSHOT not allowed by row ${id}`).test(e)));
    assert.deepEqual(checkAgainstRow(rec, proposed(), NOW).errs, []);
    assert.equal(registerRecord({ manifest: proposed(), recordBytes: bytes(rec), recordFile: `evidence/c${id}-snap.json`, now: NOW }).ok, true);
  }
});

test('the verifier itself refuses a TEST_SNAPSHOT record on a pre-registration row 9 (no bypass around registration)', () => {
  const m = preRegistration(); const rec = classed('TEST_SNAPSHOT_VERIFIED');
  m.rows.find((r) => r.id === 9).evidence.push({ file: 'evidence/c09-snap.json', sha256: sha256Hex(bytes(rec)) });
  const row = evaluate(m, { now: NOW.toISOString(), readEvidence: () => bytes(rec) }).rows.find((r) => r.id === 9);
  assert.notEqual(row.state, 'MET');
  assert.ok(row.reasons.some((r) => r.code === 'ENV_NOT_ALLOWED'), JSON.stringify(row.reasons));
});

test('valid TEST_VERIFIED and TEST_RUNTIME_VERIFIED validate on their AWS TEST execution environments', () => {
  assert.deepEqual(validateRecord(classed('TEST_VERIFIED')), []);
  assert.deepEqual(validateRecord(classed('TEST_RUNTIME_VERIFIED')), []);
  assert.deepEqual(checkAgainstRow(classed('TEST_VERIFIED'), manifest(), NOW).errs, []);
});

test('a record without evidenceClass behaves exactly as before (validation and row cross-check)', () => {
  const m = manifest();
  for (const id of [1, 4, 9, 10, 11]) {
    const rec = legacy(m, id);
    assert.deepEqual(validateRecord(rec), []);
    assert.deepEqual(checkAgainstRow(rec, m, NOW).errs, []);
  }
  assert.ok(checkAgainstRow({ ...legacy(m, 9), environment: 'LOCAL' }, m, NOW).errs.some((e) => /TEST output/.test(e)));
});

test('CLI check: loopback TEST_VERIFIED record exits 2 with REFUSED; valid snapshot record on the proposed manifest exits 0', () => {
  const dir = mkdtempSync(join(tmpdir(), 'q387rec-'));
  try {
    const mp = join(dir, 'manifest.json'); writeFileSync(mp, JSON.stringify(proposed()));
    const run = (f) => spawnSync(process.execPath, [RECORD_SCRIPT, 'check', f, '--manifest', mp, '--now', NOW.toISOString()], { encoding: 'utf8' });
    const bad = join(dir, 'bad.json'); writeFileSync(bad, JSON.stringify(classed('TEST_VERIFIED', { executionEnvironment: 'LOCAL_LOOPBACK' })));
    const r = run(bad); assert.equal(r.status, 2); assert.match(r.stderr, /REFUSED: .*cannot run on executionEnvironment LOCAL_LOOPBACK/);
    const ok = join(dir, 'ok.json'); writeFileSync(ok, JSON.stringify(classed('TEST_SNAPSHOT_VERIFIED')));
    assert.equal(run(ok).status, 0, run(ok).stderr);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---- payment-ledger-evidence.mjs (C9 converter)

// Q-1057: follow the manifest state (fixed candidate SHAs after H0; synthetic letters while null).
const SHAS = (() => { const c = manifest().candidate?.repos ?? {}; return { clinic: c.clinic?.sha ?? 'a'.repeat(40), marketplace: c.marketplace?.sha ?? 'b'.repeat(40), 'provider-services': c['provider-services']?.sha ?? 'c'.repeat(40) }; })();
const WREF = '20261228T0945Z-claude-coordinator-to-kimi-GRANT-test-window.md';
const rep = (label, mut) => { const i = fixtureInput(); if (mut) MUTATIONS[mut](i); return buildReport(i, { label }); };
const goodConv = (over = {}) => ({ before: rep('before'), after: rep('after'), testRestore: true, windowRef: WREF, shaSet: SHAS, now: new Date('2026-12-28T10:00:00Z'), ...over });
const convRefused = (over, re) => { const r = convert(goodConv(over)); assert.equal(r.ok, false); assert.equal(r.record, null); if (re) assert.ok(r.errors.some((e) => re.test(e)), JSON.stringify(r.errors)); return r; };
const LEGACY_KEYS = ['criterion', 'kind', 'environment', 'command', 'expected', 'actual', 'skipped', 'measured', 'shaSet', 'executedAtUtc', 'validUntilUtc', 'mockOnly', 'notes'];

test('converter: TEST_SNAPSHOT_VERIFIED emits the class fields and environment TEST_SNAPSHOT, and the record check accepts it', () => {
  const r = convert(goodConv(classFields('TEST_SNAPSHOT_VERIFIED')));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  for (const [k, v] of Object.entries(classFields('TEST_SNAPSHOT_VERIFIED'))) assert.deepEqual(r.record[k], v, k);
  assert.equal(r.record.environment, 'TEST_SNAPSHOT');
  assert.deepEqual(validateRecord(r.record), []);
  assert.ok(checkAgainstRow(r.record, preRegistration(), NOW).errs.some((e) => /environment TEST_SNAPSHOT not allowed by row 9/.test(e)));
  assert.deepEqual(checkAgainstRow(r.record, proposed(), NOW).errs, []);
});

test('converter: loopback run claiming TEST_VERIFIED or TEST_RUNTIME_VERIFIED is refused, nothing emitted', () => {
  convRefused(classFields('TEST_VERIFIED', { executionEnvironment: 'LOCAL_LOOPBACK' }), /cannot run on executionEnvironment LOCAL_LOOPBACK/);
  convRefused(classFields('TEST_RUNTIME_VERIFIED', { executionEnvironment: 'LOCAL_LOOPBACK' }), /cannot run on executionEnvironment LOCAL_LOOPBACK/);
});

test('converter: LOCAL_VERIFIED is refused (criterion 9 records only), unknown class and missing snapshot sha refused', () => {
  convRefused(classFields('LOCAL_VERIFIED'), /LOCAL_VERIFIED is never criterion evidence/);
  convRefused(classFields('TEST_VERIFIED', { evidenceClass: 'TEST_ISH' }), /evidenceClass must be one of/);
  const { snapshotSha256, ...noSha } = classFields('TEST_SNAPSHOT_VERIFIED');
  convRefused(noSha, /missing key "snapshotSha256"/);
  convRefused(classFields('TEST_SNAPSHOT_VERIFIED', { snapshotSha256: 'e'.repeat(40) }), /snapshotSha256/);
});

test('converter: class fields without evidenceClass fail closed', () => {
  const { evidenceClass, ...rest } = classFields('TEST_SNAPSHOT_VERIFIED');
  convRefused(rest, /requires evidenceClass/);
  convRefused({ snapshotSha256: 'e'.repeat(64) }, /snapshotSha256 requires evidenceClass/);
});

test('converter: the existing TEST-restore and window guards still apply to classed runs', () => {
  convRefused({ ...classFields('TEST_SNAPSHOT_VERIFIED'), testRestore: false });
  convRefused({ ...classFields('TEST_SNAPSHOT_VERIFIED'), windowRef: undefined });
  const r = convRefused({ ...classFields('TEST_SNAPSHOT_VERIFIED'), after: rep('after', 'change-fee') });
  assert.ok(r.metrics.sum_diffs > 0);
});

test('converter: without evidenceClass the record is byte-for-byte the legacy shape', () => {
  const r = convert(goodConv());
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(Object.keys(r.record), LEGACY_KEYS);
  assert.equal(r.record.environment, 'TEST');
});

test('converter acceptance matches the record check for every class and execution environment', () => {
  for (const cls of CLASSES) for (const exec of ['LOCAL_LOOPBACK', 'AWS_TEST_ISOLATED', 'AWS_TEST_RUNTIME']) for (const src of ['TEST', 'SYNTHETIC']) {
    const f = classFields(cls, { executionEnvironment: exec, sourceEnvironment: src });
    const recOk = validateRecord(classed(cls, f)).length === 0 && cls !== 'LOCAL_VERIFIED';
    const conv = convert(goodConv(f));
    assert.equal(conv.ok, recOk, `${cls} ${src} ${exec}: ${JSON.stringify(conv.errors)}`);
    if (conv.ok) assert.deepEqual(validateRecord(conv.record), []);
  }
});

test('converter CLI: class flags emit a classed record; loopback TEST_VERIFIED exits 2; repeated version db exits 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'q387conv-'));
  try {
    const b = join(dir, 'b.json'); writeFileSync(b, JSON.stringify(rep('before')));
    const a = join(dir, 'a.json'); writeFileSync(a, JSON.stringify(rep('after')));
    const base = ['convert', '--before', b, '--after', a, '--test-restore', '--window-ref', WREF, '--now', '2026-12-28T10:00:00Z', ...Object.entries(SHAS).flatMap(([k, v]) => ['--sha', `${k}=${v}`])];
    const cls = (c, exec) => ['--evidence-class', c, '--source-env', 'TEST', '--execution-env', exec, '--snapshot-id', SNAP.snapshotId, '--snapshot-sha256', SNAP.snapshotSha256, '--schema-version', 'platform=prisma-6', '--migration-version', 'platform=20261227120000_ledger_refs'];
    const run = (args) => spawnSync(process.execPath, [CONVERT_SCRIPT, ...args], { encoding: 'utf8' });
    const ok = run([...base, ...cls('TEST_SNAPSHOT_VERIFIED', 'LOCAL_LOOPBACK')]);
    assert.equal(ok.status, 0, ok.stderr);
    const rec = JSON.parse(ok.stdout);
    assert.equal(rec.evidenceClass, 'TEST_SNAPSHOT_VERIFIED'); assert.equal(rec.environment, 'TEST_SNAPSHOT'); assert.deepEqual(rec.migrationVersions, VERS.migrationVersions);
    assert.deepEqual(validateRecord(rec), []);
    const bad = run([...base, ...cls('TEST_VERIFIED', 'LOCAL_LOOPBACK')]);
    assert.equal(bad.status, 2); assert.match(bad.stderr, /cannot run on executionEnvironment LOCAL_LOOPBACK/);
    assert.equal(run([...base, ...cls('TEST_SNAPSHOT_VERIFIED', 'LOCAL_LOOPBACK'), '--schema-version', 'platform=other']).status, 2);
    const rt = run([...base, '--evidence-class', 'TEST_RUNTIME_VERIFIED', '--source-env', 'TEST', '--execution-env', 'AWS_TEST_RUNTIME', '--no-snapshot', '--schema-version', 'platform=prisma-6', '--migration-version', 'platform=20261227120000_ledger_refs']);
    assert.equal(rt.status, 0, rt.stderr); assert.equal(JSON.parse(rt.stdout).snapshotSha256, null);
    assert.equal(run([...base, ...cls('TEST_SNAPSHOT_VERIFIED', 'LOCAL_LOOPBACK'), '--no-snapshot']).status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
