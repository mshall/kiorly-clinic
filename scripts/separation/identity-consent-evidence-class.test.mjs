// Q-387: additive evidenceClass record fields in the AH-C2 criterion 10 converter (identity-consent-evidence.mjs, Q-386),
// checked by the shared ah-c2-evidence-record.mjs validateEvidenceClass. FIXTURE_TESTED, synthetic data only, offline.
// Supplying schemaVersions/migrationVersions requests the classed record; without them the record is today's shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HARNESS_VERSION, applyMutation, snapshot as reconcileSnapshot } from './identity-consent-reconcile.mjs';
import { DB_TOOL_VERSION } from './identity-consent-db-snapshot.mjs';
import { generateDataset } from './identity-consent-seed.mjs';
import { CLASS_FIELDS, EVIDENCE_CLASSES, checkAgainstRow, registerRecord, validateRecord } from './ah-c2-evidence-record.mjs';
import { convert } from './identity-consent-evidence.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'identity-consent-evidence.mjs');
const CHECK = join(HERE, 'ah-c2-evidence-record.mjs');
const NOW = new Date('2026-12-28T10:00:00Z');
const manifest = () => JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
// The manifest text proposed to the coordinator for rows 9 and 10 (never written to the real manifest here).
const proposed = () => { const m = manifest(); for (const r of m.rows) if (r.id === 9 || r.id === 10) r.allowedEnvironments = ['TEST', 'TEST_SNAPSHOT']; return m; };
// Rows 9 and 10 before the coordinator registers TEST_SNAPSHOT, independent of the real manifest's current state.
const preRegistration = () => { const m = manifest(); for (const r of m.rows) if (r.id === 9 || r.id === 10) r.allowedEnvironments = r.allowedEnvironments.filter((e) => e !== 'TEST_SNAPSHOT'); return m; };
const bytes = (o) => Buffer.from(JSON.stringify(o));

// Q-1057: follow the manifest state (fixed candidate SHAs after H0; synthetic letters while null).
const SHAS = (() => { const c = manifest().candidate?.repos ?? {}; return { clinic: c.clinic?.sha ?? 'a'.repeat(40), marketplace: c.marketplace?.sha ?? 'b'.repeat(40), 'provider-services': c['provider-services']?.sha ?? 'c'.repeat(40) }; })();
const WREF = '20261228T0945Z-claude-coordinator-to-kimi-deepseek-GRANT-test-window.md';
const SPEC = {
  LOCAL_VERIFIED: { sourceEnvironment: 'SYNTHETIC', executionEnvironment: 'LOCAL_LOOPBACK' },
  TEST_SNAPSHOT_VERIFIED: { sourceEnvironment: 'TEST', executionEnvironment: 'LOCAL_LOOPBACK' },
  TEST_VERIFIED: { sourceEnvironment: 'TEST', executionEnvironment: 'AWS_TEST_ISOLATED' },
  TEST_RUNTIME_VERIFIED: { sourceEnvironment: 'TEST', executionEnvironment: 'AWS_TEST_RUNTIME' },
};
const CLASSES = Object.keys(SPEC);
const SIX = CLASS_FIELDS.filter((k) => k !== 'evidenceClass');
const SNAP = { snapshotId: 'dumps/test/kiorly_platform/2026-12-28.sql.gz', snapshotSha256: 'd'.repeat(64) };
const VERS = { schemaVersions: { kiorly_platform: 'prisma-6' }, migrationVersions: { kiorly_platform: '20261227120000_identity_consent' } };
const LEGACY_KEYS = ['criterion', 'kind', 'environment', 'command', 'expected', 'actual', 'skipped', 'measured', 'shaSet', 'executedAtUtc', 'validUntilUtc', 'mockOnly', 'notes'];

const dbSnapshot = (label, mutation) => {
  const ds = mutation ? applyMutation(generateDataset({}), mutation) : generateDataset({});
  const s = reconcileSnapshot(ds);
  s.harness = { name: 'identity-consent-reconcile', version: HARNESS_VERSION, dbMode: DB_TOOL_VERSION };
  s.seed = null;
  s.label = `SCRATCH_RUN (${label}): counts and digests of a local scratch PostgreSQL; not TEST, not LIVE, criterion 10 not MET`;
  return s;
};
const BEFORE = dbSnapshot('before'); const AFTER = dbSnapshot('after');
const clone = (v) => JSON.parse(JSON.stringify(v));
const classFields = (cls, over = {}) => ({ evidenceClass: cls, ...SPEC[cls], ...SNAP, ...VERS, ...over });
const conv = (over = {}) => convert({ before: clone(BEFORE), after: clone(AFTER), windowRef: WREF, shaSet: SHAS, now: NOW, ...over });
const convRefused = (over, re) => {
  const r = conv(over);
  assert.equal(r.ok, false, `expected refusal for ${JSON.stringify(over.evidenceClass)}`); assert.equal(r.record, null);
  if (re) assert.ok(r.errors.some((e) => re.test(e)), `want ${re}, got ${JSON.stringify(r.errors)}`);
  return r;
};

test('C10 classed: a loopback run claiming TEST_VERIFIED or TEST_RUNTIME_VERIFIED is refused by the shared class check', () => {
  for (const cls of ['TEST_VERIFIED', 'TEST_RUNTIME_VERIFIED']) {
    convRefused(classFields(cls, { executionEnvironment: 'LOCAL_LOOPBACK' }), new RegExp(`evidence class: evidenceClass ${cls} cannot run on executionEnvironment LOCAL_LOOPBACK`));
  }
});

test('C10 classed: TEST_SNAPSHOT_VERIFIED needs source TEST, execution LOCAL_LOOPBACK and a 64-hex snapshotSha256', () => {
  const ok = conv(classFields('TEST_SNAPSHOT_VERIFIED'));
  assert.equal(ok.ok, true, JSON.stringify(ok.errors));
  convRefused(classFields('TEST_SNAPSHOT_VERIFIED', { sourceEnvironment: 'SYNTHETIC' }), /evidence class: evidenceClass TEST_SNAPSHOT_VERIFIED needs sourceEnvironment TEST/);
  convRefused(classFields('TEST_SNAPSHOT_VERIFIED', { executionEnvironment: 'AWS_TEST_ISOLATED' }), /evidence class: evidenceClass TEST_SNAPSHOT_VERIFIED cannot run on executionEnvironment AWS_TEST_ISOLATED/);
  for (const bad of [null, '', 'd'.repeat(63), 'D'.repeat(64), 'g'.repeat(64), 42]) convRefused(classFields('TEST_SNAPSHOT_VERIFIED', { snapshotSha256: bad }), /snapshotSha256/);
});

test('C10 classed: execution environments outside the shared list are refused (the legacy free-form token is not accepted)', () => {
  convRefused(classFields('TEST_VERIFIED', { executionEnvironment: 'AWS_TEST' }), /evidence class: executionEnvironment must be one of/);
  convRefused(classFields('TEST_VERIFIED', { executionEnvironment: 'AWS_TEST_RUNTIME' }), /evidence class: evidenceClass TEST_VERIFIED cannot run on executionEnvironment AWS_TEST_RUNTIME/);
});

test('C10 classed: all six class fields are required once a classed record is requested', () => {
  for (const k of SIX) {
    const f = classFields('TEST_SNAPSHOT_VERIFIED'); delete f[k];
    convRefused(f, new RegExp(`evidence class: missing key "${k}"`));
  }
  convRefused(classFields('TEST_SNAPSHOT_VERIFIED', { schemaVersions: {} }), /schemaVersions must be a non-empty map/);
  convRefused(classFields('TEST_SNAPSHOT_VERIFIED', { migrationVersions: { 'Bad DB': 'v1' } }), /migrationVersions must be a non-empty map/);
});

test('C10 classed: LOCAL_VERIFIED is refused by the converter and a LOCAL_VERIFIED row 10 record is refused at registration', () => {
  convRefused(classFields('LOCAL_VERIFIED'), /LOCAL_VERIFIED/);
  const good = conv(classFields('TEST_SNAPSHOT_VERIFIED')).record;
  const local = { ...good, environment: 'LOCAL', ...classFields('LOCAL_VERIFIED') };
  assert.deepEqual(validateRecord(local), []);
  const m = proposed(); m.rows.find((r) => r.id === 10).allowedEnvironments.push('LOCAL');
  assert.ok(checkAgainstRow(local, m, NOW).errs.some((e) => /LOCAL_VERIFIED is never criterion evidence/.test(e)));
  assert.equal(registerRecord({ manifest: m, recordBytes: bytes(local), recordFile: 'evidence/c10-local.json', now: NOW }).ok, false);
});

test('C10 classed: TEST_RUNTIME_VERIFIED stays refused by this offline snapshot converter on its own execution environment', () => {
  convRefused(classFields('TEST_RUNTIME_VERIFIED'), /TEST_RUNTIME_VERIFIED/);
});

test('C10 classed: unknown converter input is refused (a misspelled class field never falls back to the legacy record)', () => {
  const { schemaVersions, migrationVersions, ...f } = classFields('TEST_SNAPSHOT_VERIFIED');
  convRefused({ ...f, schemaVersion: schemaVersions, migrationVersion: migrationVersions }, /unknown input schemaVersion, migrationVersion/);
});

test('C10 classed: TEST_SNAPSHOT_VERIFIED emits the six class fields and environment TEST_SNAPSHOT; registration only after the coordinator registers TEST_SNAPSHOT', () => {
  const r = conv(classFields('TEST_SNAPSHOT_VERIFIED'));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  for (const [k, v] of Object.entries(classFields('TEST_SNAPSHOT_VERIFIED'))) assert.deepEqual(r.record[k], v, k);
  assert.equal(r.record.environment, 'TEST_SNAPSHOT');
  assert.deepEqual(Object.keys(r.record), [...LEGACY_KEYS.slice(0, 3), ...CLASS_FIELDS, ...LEGACY_KEYS.slice(3)]);
  assert.deepEqual(validateRecord(r.record), []);
  assert.ok(checkAgainstRow(r.record, preRegistration(), NOW).errs.some((e) => /environment TEST_SNAPSHOT not allowed by row 10/.test(e)));
  assert.deepEqual(checkAgainstRow(r.record, proposed(), NOW).errs, []);
  assert.equal(registerRecord({ manifest: preRegistration(), recordBytes: bytes(r.record), recordFile: 'evidence/c10-snap.json', now: NOW }).ok, false);
  assert.equal(registerRecord({ manifest: proposed(), recordBytes: bytes(r.record), recordFile: 'evidence/c10-snap.json', now: NOW }).ok, true);
});

test('C10 classed: TEST_VERIFIED on AWS_TEST_ISOLATED emits environment TEST and passes today\'s row 10', () => {
  const r = conv(classFields('TEST_VERIFIED'));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.record.environment, 'TEST'); assert.equal(r.record.evidenceClass, 'TEST_VERIFIED');
  assert.deepEqual(checkAgainstRow(r.record, manifest(), NOW).errs, []);
});

test('C10 classed: the existing snapshot, window and zero-metric guards still apply', () => {
  convRefused({ ...classFields('TEST_SNAPSHOT_VERIFIED'), windowRef: undefined }, /window grant/);
  convRefused({ ...classFields('TEST_VERIFIED'), snapshotId: null, snapshotSha256: null }, /snapshotId/);
  const r = convRefused({ ...classFields('TEST_SNAPSHOT_VERIFIED'), after: dbSnapshot('after', 'delete-consent-row') }, /rows_lost=1/);
  assert.equal(r.metrics.rows_lost, 1);
});

test('C10 without class record inputs: output keys and environment are exactly as today', () => {
  const { schemaVersions, migrationVersions, ...today } = classFields('TEST_SNAPSHOT_VERIFIED');
  const r = conv(today);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(Object.keys(r.record), LEGACY_KEYS);
  assert.equal(r.record.environment, 'TEST');
  for (const k of CLASS_FIELDS) assert.equal(Object.hasOwn(r.record, k), false, k);
  const withRun = conv({ ...today, runId: 'b4-run_1' });
  assert.deepEqual(Object.keys(withRun.record), [...LEGACY_KEYS, 'runId']);
});

test('C10 converter acceptance matches the record check for every class, source and execution environment', () => {
  for (const cls of CLASSES) for (const exec of ['LOCAL_LOOPBACK', 'AWS_TEST_ISOLATED', 'AWS_TEST_RUNTIME']) for (const src of ['TEST', 'SYNTHETIC']) {
    const f = classFields(cls, { executionEnvironment: exec, sourceEnvironment: src });
    const recordOk = validateRecord({ ...conv(classFields('TEST_SNAPSHOT_VERIFIED')).record, ...f, environment: EVIDENCE_CLASSES[cls].environment }).length === 0;
    const want = recordOk && EVIDENCE_CLASSES[cls].criterionEvidence && cls !== 'TEST_RUNTIME_VERIFIED';
    const r = conv(f);
    assert.equal(r.ok, want, `${cls} ${src} ${exec}: ${JSON.stringify(r.errors)}`);
    if (r.ok) {
      assert.deepEqual(validateRecord(r.record), []);
      assert.deepEqual(checkAgainstRow(r.record, proposed(), NOW).errs, []);
    }
  }
});

test('C10 CLI: class flags emit a classed record accepted by ah-c2-evidence-record.mjs check on the proposed manifest, refused before registration', () => {
  const dir = mkdtempSync(join(tmpdir(), 'q387c10-'));
  try {
    const b = join(dir, 'b.json'); writeFileSync(b, JSON.stringify(BEFORE));
    const a = join(dir, 'a.json'); writeFileSync(a, JSON.stringify(AFTER));
    const pre = join(dir, 'pre.json'); writeFileSync(pre, JSON.stringify(preRegistration()));
    const prop = join(dir, 'proposed.json'); writeFileSync(prop, JSON.stringify(proposed()));
    const args = (cls, exec) => ['convert', '--before', b, '--after', a, '--evidence-class', cls, '--source-environment', 'TEST', '--execution-environment', exec,
      '--snapshot-id', SNAP.snapshotId, '--snapshot-sha256', SNAP.snapshotSha256, '--window-ref', WREF, '--now', NOW.toISOString(),
      ...Object.entries(SHAS).flatMap(([k, v]) => ['--sha', `${k}=${v}`]),
      '--schema-version', 'kiorly_platform=prisma-6', '--migration-version', 'kiorly_platform=20261227120000_identity_consent'];
    const run = (x) => spawnSync(process.execPath, [SCRIPT, ...x], { encoding: 'utf8' });
    const out = join(dir, 'rec.json');
    const ok = run([...args('TEST_SNAPSHOT_VERIFIED', 'LOCAL_LOOPBACK'), '--out', out]);
    assert.equal(ok.status, 0, ok.stderr);
    const rec = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(rec.evidenceClass, 'TEST_SNAPSHOT_VERIFIED'); assert.equal(rec.environment, 'TEST_SNAPSHOT');
    assert.deepEqual(rec.schemaVersions, VERS.schemaVersions); assert.deepEqual(rec.migrationVersions, VERS.migrationVersions);
    const check = (m) => spawnSync(process.execPath, [CHECK, 'check', out, '--manifest', m, '--now', '2026-12-28T10:30:00Z'], { encoding: 'utf8' });
    const cp = check(prop); assert.equal(cp.status, 0, cp.stderr + cp.stdout); assert.match(cp.stdout, /ah-c2-evidence-record\/1 OK/);
    const ct = check(pre); assert.equal(ct.status, 2); assert.match(ct.stderr, /environment TEST_SNAPSHOT not allowed by row 10/);
    const bad = run(args('TEST_VERIFIED', 'LOCAL_LOOPBACK'));
    assert.equal(bad.status, 2); assert.match(bad.stderr, /REFUSED: evidence class: .*cannot run on executionEnvironment LOCAL_LOOPBACK/);
    assert.equal(run([...args('TEST_SNAPSHOT_VERIFIED', 'LOCAL_LOOPBACK'), '--schema-version', 'kiorly_platform=other']).status, 2);
    assert.equal(run([...args('TEST_SNAPSHOT_VERIFIED', 'LOCAL_LOOPBACK'), '--schema-version', 'noequals']).status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
