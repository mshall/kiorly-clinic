import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HARNESS_VERSION, MUTATIONS, applyMutation, compare, snapshot as reconcileSnapshot } from './identity-consent-reconcile.mjs';
import { DB_TOOL_VERSION } from './identity-consent-db-snapshot.mjs';
import { generateDataset, loadModels } from './identity-consent-seed.mjs';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';
import {
  EVIDENCE_CLASSES, REQUIRED_REPOS, VALIDITY_HOURS,
  convert, snapshotErrors, snapshotMetrics,
} from './identity-consent-evidence.mjs';

const SCRIPT = fileURLToPath(new URL('./identity-consent-evidence.mjs', import.meta.url));
const CHECK = fileURLToPath(new URL('./ah-c2-evidence-record.mjs', import.meta.url));
const MODELS = loadModels();
const clone = (v) => JSON.parse(JSON.stringify(v));
// Q-1057: follow the manifest state (fixed candidate SHAs after H0; synthetic letters while null).
const SHAS = (() => { const c = JSON.parse(readFileSync(fileURLToPath(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url)), 'utf8')).candidate?.repos ?? {}; return { clinic: c.clinic?.sha ?? 'a'.repeat(40), marketplace: c.marketplace?.sha ?? 'b'.repeat(40), 'provider-services': c['provider-services']?.sha ?? 'c'.repeat(40) }; })();
const WREF = '20261228T0945Z-claude-coordinator-to-kimi-deepseek-GRANT-test-window.md';
const SNAP_ID = 'dumps/test/kiorly_platform/2026-12-28.sql.gz';
const SNAP_SHA = 'd'.repeat(64);
const NOW = new Date('2026-12-28T10:00:00Z');

// DB-mode snapshot shape produced by identity-consent-db-snapshot.mjs (seed null, harness.dbMode, SCRATCH_RUN label),
// built from the deterministic synthetic fixture dataset so the test is offline and never touches a database.
const dbSnapshot = (label, mutation) => {
  const ds = mutation ? applyMutation(generateDataset({}), mutation) : generateDataset({});
  const s = reconcileSnapshot(ds);
  s.harness = { name: 'identity-consent-reconcile', version: HARNESS_VERSION, dbMode: DB_TOOL_VERSION };
  s.seed = null;
  s.label = `SCRATCH_RUN (${label}): counts and digests of a local scratch PostgreSQL; not TEST, not LIVE, criterion 10 not MET`;
  return s;
};
const befores = new Map();
const before = () => { if (!befores.has('b')) befores.set('b', dbSnapshot('before')); return clone(befores.get('b')); };
const after = (mutation) => dbSnapshot('after', mutation);
const good = (over = {}) => ({
  before: before(), after: after(), evidenceClass: 'TEST_SNAPSHOT_VERIFIED',
  sourceEnvironment: 'TEST', executionEnvironment: 'LOCAL_LOOPBACK',
  snapshotId: SNAP_ID, snapshotSha256: SNAP_SHA, windowRef: WREF, shaSet: SHAS, now: NOW, ...over,
});
const refused = (over) => { const r = convert(good(over)); assert.equal(r.ok, false); assert.equal(r.record, null); assert.ok(r.errors.length > 0); return r; };

test('equal database snapshots convert to a strict valid record with the four C10 metrics at zero', () => {
  const r = convert(good());
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.record.measured, { tenant_hash_diffs: 0, rows_lost: 0, rows_duplicated: 0, replica_diffs: 0 });
  assert.deepEqual(validateRecord(r.record), []);
});

test('record fields: criterion 10, MEASURED, TEST, skipped 0, mockOnly false, applicable repos only', () => {
  const { record } = convert(good());
  assert.equal(record.criterion, 10); assert.equal(record.kind, 'MEASURED'); assert.equal(record.environment, 'TEST');
  assert.equal(record.skipped, 0); assert.equal(record.mockOnly, false); assert.equal(record.expected, record.actual);
  assert.deepEqual(record.shaSet, SHAS);
  assert.ok(record.actual.includes('tenant_hash_diffs=0') && record.actual.includes('rows_lost=0') && record.actual.includes('rows_duplicated=0') && record.actual.includes('replica_diffs=0'));
});

test('validity window is exactly 72 hours', () => {
  const { record } = convert(good());
  assert.equal(VALIDITY_HOURS, 72);
  assert.equal(record.executedAtUtc, '2026-12-28T10:00:00Z'); assert.equal(record.validUntilUtc, '2026-12-31T10:00:00Z');
});

test('record passes the manifest row 10 cross-check', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
  const { record } = convert(good());
  assert.deepEqual(checkAgainstRow(record, manifest, NOW).errs, []);
});

test('notes carry evidence class, source environment, execution environment, snapshot identity and checksum, window grant and content digests', () => {
  const { record } = convert(good());
  const n = record.notes;
  assert.ok(n.includes('evidenceClass TEST_SNAPSHOT_VERIFIED'));
  assert.ok(n.includes('sourceEnvironment TEST'));
  assert.ok(n.includes('executionEnvironment LOCAL_LOOPBACK'));
  assert.ok(n.includes(`snapshotId ${SNAP_ID}`));
  assert.ok(n.includes(`snapshotSha256 ${SNAP_SHA}`));
  assert.ok(n.includes(WREF));
  assert.match(n, /before content sha256 [0-9a-f]{64}/);
  assert.match(n, /after content sha256 [0-9a-f]{64}/);
  assert.ok(!/syn-sub-|syn-phone-|@example|ConsentRecord\b.*tenant/.test(JSON.stringify(record)));
});

test('evidence class gate: scratch/synthetic LOCAL_VERIFIED is refused, TEST_RUNTIME_VERIFIED is refused, unknown or missing refused', () => {
  for (const c of [undefined, '', 'VERIFIED', 'TEST', 'test_snapshot_verified', 5]) refused({ evidenceClass: c });
  assert.ok(refused({ evidenceClass: 'LOCAL_VERIFIED' }).errors.some((e) => /LOCAL_VERIFIED/.test(e)));
  assert.ok(refused({ evidenceClass: 'TEST_RUNTIME_VERIFIED' }).errors.some((e) => /TEST_RUNTIME_VERIFIED/.test(e)));
  assert.ok(EVIDENCE_CLASSES.includes('TEST_SNAPSHOT_VERIFIED'));
  assert.equal(convert(good({ evidenceClass: 'TEST_VERIFIED', executionEnvironment: 'AWS_TEST' })).ok, true);
});

test('class and execution environment must agree: a loopback run can never carry TEST_VERIFIED or TEST_RUNTIME_VERIFIED', () => {
  assert.ok(refused({ evidenceClass: 'TEST_VERIFIED', executionEnvironment: 'LOCAL_LOOPBACK' }).errors.some((e) => /loopback/.test(e) && /TEST_VERIFIED/.test(e)));
  assert.ok(refused({ evidenceClass: 'TEST_SNAPSHOT_VERIFIED', executionEnvironment: 'AWS_TEST' }).errors.some((e) => /LOCAL_LOOPBACK/.test(e)));
  for (const env of [undefined, '', 'local_loopback', 'local loopback', 'LOCAL-LOOPBACK']) refused({ executionEnvironment: env });
  refused({ evidenceClass: 'TEST_VERIFIED', executionEnvironment: 'local_loopback' });
});

test('source environment must be TEST: LIVE, unknown or missing is refused', () => {
  for (const s of [undefined, '', 'LIVE', 'PROD', 'STAGING', 'test']) {
    assert.ok(refused({ sourceEnvironment: s }).errors.some((e) => /sourceEnvironment/.test(e)), String(s));
  }
});

test('snapshot identity and checksum are required and validated', () => {
  for (const id of [undefined, '', 'x', 'has space', '../escape', 'a..b', 'line\nbreak', 5]) refused({ snapshotId: id });
  for (const h of [undefined, '', 'abc', 'D'.repeat(64), 'd'.repeat(63), 'd'.repeat(65), 'g'.repeat(64), 5]) refused({ snapshotSha256: h });
  const ok = convert(good({ snapshotId: 'snapshot-2026-12-28T06-00-00Z', snapshotSha256: '0123456789abcdef'.repeat(4) }));
  assert.equal(ok.ok, true, JSON.stringify(ok.errors));
});

test('shaSet: missing, short, uppercase, extra repo or bad shape are refused', () => {
  refused({ shaSet: undefined }); refused({ shaSet: { clinic: SHAS.clinic, marketplace: SHAS.marketplace } });
  refused({ shaSet: { ...SHAS, clinic: 'abc' } }); refused({ shaSet: { ...SHAS, clinic: 'A'.repeat(40) } }); refused({ shaSet: { ...SHAS, extra: 'd'.repeat(40) } });
  assert.deepEqual(REQUIRED_REPOS, ['clinic', 'marketplace', 'provider-services']);
});

test('windowRef is required, recorded, and path-like or empty refs are rejected', () => {
  refused({ windowRef: undefined }); refused({ windowRef: '' }); refused({ windowRef: '../20261228T0945Z-x.md' });
  refused({ windowRef: '_docs/agent-mailbox/20261228T0945Z-x.md' }); refused({ windowRef: '20261228T0945Z-a\\b.md' });
  refused({ windowRef: 'not-a-mailbox-file.md' }); refused({ windowRef: 42 }); refused({ windowRef: WREF + '\n' });
});

test('invalid now is refused', () => { refused({ now: new Date('x') }); refused({ now: '2026-12-28' }); });

test('runId is kept when valid and refused when not', () => {
  assert.equal(convert(good({ runId: 'b4-run_1' })).record.runId, 'b4-run_1');
  refused({ runId: 'bad id!' }); refused({ runId: 5 });
});

test('fail closed on synthetic in-memory fixtures: seed, FIXTURE_TESTED label and missing dbMode are all refused', () => {
  const synthetic = reconcileSnapshot(generateDataset({}));
  assert.ok(snapshotErrors(synthetic).length > 0);
  const r = refused({ before: synthetic });
  assert.ok(r.errors.some((e) => /before:/.test(e)));
  const seeded = before(); seeded.seed = 20261227;
  assert.ok(refused({ before: seeded }).errors.some((e) => /seed/.test(e)));
  const labelled = before(); labelled.label = 'FIXTURE_TESTED scope: harness logic on synthetic in-memory data; counts and digests only';
  assert.ok(refused({ before: labelled }).errors.some((e) => /synthetic|fixture/i.test(e)));
  const noDb = before(); delete noDb.harness.dbMode;
  assert.ok(refused({ before: noDb }).errors.some((e) => /dbMode/.test(e)));
  const wrongDb = after(); wrongDb.harness.dbMode = '9.9.9';
  refused({ after: wrongDb });
  // the original synthetic snapshot is still refused after being placed on both sides
  refused({ before: synthetic, after: synthetic });
});

test('malformed, truncated, tampered or foreign snapshots are refused before any metric is computed', () => {
  for (const v of [null, {}, [], 'x', undefined, 5]) {
    refused({ before: v }); refused({ after: v });
    assert.equal(snapshotMetrics(v, after()).metrics, null);
  }
  const wrongName = before(); wrongName.harness.name = 'other'; refused({ before: wrongName });
  const wrongVersion = before(); wrongVersion.harness.version = 'other'; refused({ before: wrongVersion });
  const missingTable = after(); delete missingTable.tables.ConsentRecord; refused({ after: missingTable });
  const extraTable = after(); extraTable.tables.NotAModel = { count: 1, duplicatePk: 0, digest: 'e'.repeat(64), partitions: {} }; refused({ after: extraTable });
  const badDigest = after(); badDigest.tables.PatientProfile.digest = 'xyz'; refused({ after: badDigest });
  const badCount = after(); badCount.tables.PatientProfile.count = -1; refused({ after: badCount });
  const badSum = after(); badSum.tables.PatientProfile.count += 1; refused({ after: badSum });
  const badPart = after(); badPart.tables.PatientProfile.partitions = { 't:ten-0': { count: 1, digest: 'zz' } }; refused({ after: badPart });
  const badEff = after(); badEff.effectiveConsent.count += 1; refused({ after: badEff });
  const badChecks = after(); badChecks.checks.p5.payloadMismatch = -1; refused({ after: badChecks });
  const missingModel = after(); missingModel.checks.p1.missing = ['ConsentRecord']; refused({ after: missingModel });
  const wrongFixture = after(); wrongFixture.fixtureSha256 = 'f'.repeat(64); refused({ after: wrongFixture });
  const diffFixture = after(); diffFixture.fixtureSha256 = 'f'.repeat(64); refused({ after: diffFixture, before: (() => { const b = before(); b.fixtureSha256 = 'f'.repeat(64); return b; })() });
});

test('an empty database (every table zero rows) is refused: never passes without real counts', () => {
  const empty = () => {
    const s = after();
    for (const t of Object.values(s.tables)) {
      t.count = 0; t.duplicatePk = 0; t.digest = 'e'.repeat(64); t.partitions = {};
    }
    s.effectiveConsent = { count: 0, grantedFalse: 0, partitions: {} };
    s.consentRowsGrantedFalse = 0;
    return s;
  };
  const r = refused({ before: empty(), after: empty() });
  assert.ok(r.errors.some((e) => /empty|measured nothing/.test(e)));
});

test('snapshotMetrics: equal snapshots give zero metrics; a one-row deletion gives exact nonzero metrics', () => {
  const equal = snapshotMetrics(before(), after());
  assert.deepEqual(equal.errors, []);
  assert.deepEqual(equal.metrics, { tenant_hash_diffs: 0, rows_lost: 0, rows_duplicated: 0, replica_diffs: 0 });
  assert.equal(equal.comparison.verdict, 'PASS');
  const m = snapshotMetrics(before(), after('delete-consent-row'));
  assert.deepEqual(m.errors, []);
  assert.deepEqual(m.metrics, { tenant_hash_diffs: 2, rows_lost: 1, rows_duplicated: 0, replica_diffs: 1 });
  assert.equal(m.comparison.verdict, 'FAIL');
});

test('mutation case: deleting one ConsentRecord row is refused with rows_lost 1, tenant_hash_diffs > 0 and replica_diffs > 0; no record', () => {
  const r = refused({ after: after('delete-consent-row') });
  assert.equal(r.metrics.rows_lost, 1);
  assert.ok(r.metrics.tenant_hash_diffs >= 2);
  assert.ok(r.metrics.replica_diffs >= 1);
  assert.equal(r.metrics.rows_duplicated, 0);
  assert.ok(r.errors.some((e) => /rows_lost=1/.test(e)));
  assert.ok(r.errors.some((e) => /after integrity check failed/.test(e)));
});

test('all eight harness mutations are refused with at least one C10 metric nonzero', () => {
  const expected = {
    'delete-consent-row': { tenant_hash_diffs: 2, rows_lost: 1, rows_duplicated: 0, replica_diffs: 1 },
    'duplicate-mapping-row': { tenant_hash_diffs: 1, rows_lost: 0, rows_duplicated: 1, replica_diffs: 0 },
    'flip-latest-granted': { tenant_hash_diffs: 3, rows_lost: 0, rows_duplicated: 0, replica_diffs: 1 },
    'move-row-tenant': { tenant_hash_diffs: 2, rows_lost: 0, rows_duplicated: 0, replica_diffs: 0 },
    'remove-replica': { tenant_hash_diffs: 1, rows_lost: 1, rows_duplicated: 0, replica_diffs: 1 },
    'change-replica-payload': { tenant_hash_diffs: 1, rows_lost: 0, rows_duplicated: 0, replica_diffs: 1 },
    'swap-tie-ids': { tenant_hash_diffs: 2, rows_lost: 0, rows_duplicated: 0, replica_diffs: 0 },
    'resurrect-older-grant': { tenant_hash_diffs: 2, rows_lost: 0, rows_duplicated: 0, replica_diffs: 1 },
  };
  assert.deepEqual(Object.keys(expected).sort(), [...MUTATIONS].sort());
  for (const mut of MUTATIONS) {
    const r = refused({ after: after(mut) });
    assert.deepEqual(r.metrics, expected[mut], mut);
    assert.ok(Object.values(r.metrics).some((v) => v > 0), mut);
  }
});

test('integrity failures with zero differences are still refused (orphans, stale revocation links, duplicate primary keys)', () => {
  const orphaned = after(); orphaned.checks.p6.orphanRows = 2; orphaned.checks.p6.orphansByModel = { ConsentRecord: 2 };
  let r = refused({ after: orphaned });
  assert.ok(r.errors.some((e) => /after integrity check failed/.test(e) && /orphanRows/.test(e)));
  assert.deepEqual(r.metrics, { tenant_hash_diffs: 0, rows_lost: 0, rows_duplicated: 0, replica_diffs: 0 });
  const stale = after(); stale.checks.p6.staleRevokedLinks = 1;
  refused({ after: stale });
  const dirtyBaseline = before(); dirtyBaseline.checks.p6.orphanRows = 1;
  r = refused({ before: dirtyBaseline });
  assert.ok(r.errors.some((e) => /before integrity check failed/.test(e)));
  const dupPk = after(); dupPk.tables.IdentityMapping.duplicatePk = 1;
  r = refused({ after: dupPk });
  assert.equal(r.metrics.rows_duplicated, 1);
});

test('a tampered top-level table digest with unchanged partitions is refused', () => {
  const b = before(); b.tables.PatientProfile.digest = '0'.repeat(64);
  const r = refused({ before: b });
  assert.ok(r.metrics.tenant_hash_diffs >= 1, JSON.stringify(r.metrics));
});

test('a mismatch between the two snapshots (before had rows duplicated in after, or reversed) is refused both ways', () => {
  const lost = refused({ before: after('delete-consent-row'), after: before() });
  assert.ok(lost.metrics.rows_duplicated >= 1 || lost.metrics.tenant_hash_diffs >= 1, JSON.stringify(lost.metrics));
  const swapped = refused({ before: after('move-row-tenant'), after: before() });
  assert.ok(swapped.metrics.tenant_hash_diffs >= 1);
});

test('a refused result never contains a record, even with nonzero metrics', () => {
  const r = convert(good({ after: after('change-replica-payload') }));
  assert.equal(r.ok, false); assert.equal(r.record, null); assert.ok(r.metrics.replica_diffs >= 1);
});

test('converter does not mutate its inputs', () => {
  const g = good(); const snap = clone(g); convert(g); assert.deepEqual(clone(g), snap);
});

// ---- CLI
const dir = mkdtempSync(join(tmpdir(), 'c10ev-'));
const put = (n, v) => { const p = join(dir, n); writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v)); return p; };
const MANIFEST = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
const manifestDir = mkdtempSync(join(tmpdir(), 'c10ev-manifest-'));
const manifestPath = join(manifestDir, 'ah-c2-manifest.json');
writeFileSync(manifestPath, JSON.stringify(MANIFEST, null, 2));
const run = (args) => spawnSync(process.execPath, [SCRIPT, 'convert', ...args], { encoding: 'utf8' });
const base = (b, a) => ['--before', b, '--after', a,
  '--evidence-class', 'TEST_SNAPSHOT_VERIFIED', '--source-environment', 'TEST', '--execution-environment', 'LOCAL_LOOPBACK',
  '--snapshot-id', SNAP_ID, '--snapshot-sha256', SNAP_SHA, '--window-ref', WREF, '--now', '2026-12-28T10:00:00Z',
  ...Object.entries(SHAS).flatMap(([k, v]) => ['--sha', `${k}=${v}`])];

test('CLI: equal database snapshots write a 0600 record, exit 0, never print a MET claim', () => {
  const b = put('b1.json', before()); const a = put('a1.json', after()); const out = join(dir, 'rec1.json');
  const r = run([...base(b, a), '--out', out]);
  assert.equal(r.status, 0, r.stderr); assert.deepEqual(validateRecord(JSON.parse(readFileSync(out, 'utf8'))), []);
  assert.equal(statSync(out).mode & 0o777, 0o600);
  assert.ok(!/\bMET\b(?! )/.test(r.stdout.replace('not marked MET', '')));
  assert.equal(run([...base(b, a), '--out', out]).status, 2); // never overwrites
});

test('CLI: the written record is accepted by ah-c2-evidence-record.mjs check', () => {
  const b = put('b2.json', before()); const a = put('a2.json', after()); const out = join(manifestDir, 'rec2.json');
  const r = run([...base(b, a), '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const c = spawnSync(process.execPath, [CHECK, 'check', out, '--manifest', manifestPath, '--now', '2026-12-28T10:30:00Z'], { encoding: 'utf8' });
  assert.equal(c.status, 0, c.stderr + c.stdout);
  assert.match(c.stdout, /ah-c2-evidence-record\/1 OK/);
});

test('CLI: a one-row mutation exits 1, prints the metrics, and writes nothing', () => {
  const b = put('b3.json', before()); const a = put('a3.json', after('delete-consent-row')); const out = join(dir, 'rec3.json');
  const r = run([...base(b, a), '--out', out]);
  assert.equal(r.status, 1); assert.equal(existsSync(out), false);
  assert.match(r.stderr, /rows_lost/); assert.match(r.stderr, /"rows_lost":1/);
});

test('CLI: missing flag, missing evidence class, bad file, bad JSON, bad option, repeated option exit 2', () => {
  const b = put('b4.json', before()); const a = put('a4.json', after());
  const drop = (name) => { const x = base(b, a); const i = x.indexOf(name); x.splice(i, 2); return x; };
  assert.equal(run(drop('--evidence-class')).status, 2);
  assert.equal(run(drop('--window-ref')).status, 2);
  assert.equal(run(drop('--source-environment')).status, 2);
  assert.equal(run(drop('--execution-environment')).status, 2);
  assert.equal(run(drop('--snapshot-id')).status, 2);
  assert.equal(run(drop('--snapshot-sha256')).status, 2);
  assert.equal(run(drop('--before')).status, 2);
  assert.equal(run(base(b, join(dir, 'nope.json'))).status, 2);
  assert.equal(run(base(b, put('bad.json', '{not json'))).status, 2);
  assert.equal(run([...base(b, a), '--bogus']).status, 2);
  assert.equal(run([...base(b, a), '--sha', 'clinic=' + 'd'.repeat(40)]).status, 2);
  assert.equal(run([...base(b, a), '--before', b]).status, 2);
  assert.equal(run([...base(b, a), '--evidence-class', 'LOCAL_VERIFIED']).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, 'other'], { encoding: 'utf8' }).status, 2);
});

test('CLI: missing --now uses the wall clock and the record passes check at the same instant', () => {
  const b = put('b5.json', before()); const a = put('a5.json', after()); const out = join(manifestDir, 'rec5.json');
  const args = base(b, a); const i = args.indexOf('--now'); args.splice(i, 2);
  const r = run([...args, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const c = spawnSync(process.execPath, [CHECK, 'check', out, '--manifest', manifestPath], { encoding: 'utf8' });
  assert.equal(c.status, 0, c.stderr + c.stdout);
});
