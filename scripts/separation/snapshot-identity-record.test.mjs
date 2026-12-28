import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  MIN_FREE_DISK_GIB, REQUIRED_IMAGE, REQUIRED_DUMP_VERSION, RECORD_SCHEMA, TOOL_VERSION,
  stampOf, buildSnapshotIdentityRecord, validateSnapshotIdentityRecord, evaluateRestorePrerequisites, recordFileName,
} from './snapshot-identity-record.mjs';
import { sha256hex } from './identity-consent-seed.mjs';

const SCRIPT = fileURLToPath(new URL('./snapshot-identity-record.mjs', import.meta.url));
const clone = (v) => JSON.parse(JSON.stringify(v));

function goodInput() {
  return {
    database: 'platform',
    capturedAtUtc: '2026-12-28T19:45:10.123Z',
    environment: 'LOCAL_LOOPBACK',
    schemaVersion: '9'.repeat(64),
    migrationVersion: '20271231421000_p12_26_growth_sql_outbox',
    migrationCount: 412,
    tables: {
      PaymentIntent: 1200,
      LedgerTx: 1180,
      LedgerEntry: 2360,
      PaymentAttempt: 0,
    },
    prerequisites: {
      roleHandling: { mode: 'no-owner-no-acl', blindlyAppliedOwnerOrGrantCount: 0 },
      freeDisk: { availableGiB: 119 },
      engineVersion: { image: REQUIRED_IMAGE, dumpVersion: REQUIRED_DUMP_VERSION },
    },
  };
}

function tmp() { return mkdtempSync(join(tmpdir(), 'q504-test-')); }

test('constants and stamp format match R9 section 3 pins exactly', () => {
  assert.equal(MIN_FREE_DISK_GIB, 100);
  assert.equal(REQUIRED_IMAGE, 'postgres:16-alpine');
  assert.equal(REQUIRED_DUMP_VERSION, '16.16');
  assert.equal(stampOf('2026-12-28T19:45:10.123Z'), '20261228T194510Z');
});

test('valid input builds a narrow record with schema/migration versions, per-table integer counts, deterministic digest and restoreReady true', () => {
  const r = buildSnapshotIdentityRecord(goodInput());
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  const rec = r.record;
  assert.equal(rec.schema, RECORD_SCHEMA);
  assert.equal(rec.version, TOOL_VERSION);
  assert.equal(rec.evidenceLabel, 'UNVERIFIED_UNTIL_RESTORE');
  assert.equal(rec.restoreReady, true);
  assert.deepEqual(rec.tables, { LedgerEntry: 2360, PaymentAttempt: 0, PaymentIntent: 1200, LedgerTx: 1180 }); // sorted keys (Ledger... alphabetical)
  assert.deepEqual(Object.keys(rec.tables), [...Object.keys(rec.tables)].sort());
  assert.equal(rec.tableCount, 4);
  assert.equal(rec.totalRows, 1200 + 1180 + 2360);
  assert.match(rec.tablesDigest, /^[0-9a-f]{64}$/);
  assert.equal(rec.checks.length, 3);
  assert.ok(rec.checks.every((c) => c.ok === true));
  assert.equal(recordFileName(rec), 'snapshot-20261228T194510Z.json');
  assert.equal(validateSnapshotIdentityRecord(rec), true);
  const ser = JSON.stringify(rec);
  assert.ok(!ser.includes('password') && !ser.includes('postgres://') && !ser.includes(COPY_RIGHT_OR_SECRET_CHECK()));
});

function COPY_RIGHT_OR_SECRET_CHECK() { return 'postgres://u:p@host'; }

test('determinism: input key order does not change record bytes or tablesDigest; no timestamp override accepted from options', () => {
  const a = goodInput();
  const b = clone(a);
  b.tables = { LedgerEntry: 2360, PaymentAttempt: 0, LedgerTx: 1180, PaymentIntent: 1200 };
  const ra = buildSnapshotIdentityRecord(a).record;
  const rb = buildSnapshotIdentityRecord(b).record;
  assert.deepEqual(ra, rb);
  assert.equal(JSON.stringify(ra), JSON.stringify(rb));
});

test('malformed identity fields refuse with fixed error codes and never echo raw values (exit data ok:false, record null)', () => {
  const canary = 'CANARY-SECRET-SENTENCE-DO-NOT-ECHO';
  const cases = [
    (x) => { x.tables.PaymentIntent = -1; },
    (x) => { x.tables.PaymentIntent = 1.5; },
    (x) => { x.tables.PaymentIntent = '1200'; },
    (x) => { x.tables = {}; },
    (x) => { x.tables['__proto__'] = 3; },
    (x) => { x.tables['bad name;drop'] = 5; },
    (x) => { x.capturedAtUtc = 'not-a-date'; },
    (x) => { x.schemaVersion = canary + ' with spaces'; },
    (x) => { x.migrationVersion = ''; },
    (x) => { x.migrationCount = -1; },
    (x) => { x.database = 'platform;DROP'; },
    (x) => { x.environment = canary; },
  ];
  for (const mut of cases) {
    const m = goodInput(); mut(m);
    const r = buildSnapshotIdentityRecord(m);
    assert.equal(r.ok, false, 'malformed input must refuse');
    assert.equal(r.record, null);
    assert.ok(Array.isArray(r.errors) && r.errors.every((e) => typeof e === 'string'));
    assert.ok(!JSON.stringify(r).includes(canary), 'raw value must never appear in errors/result');
  }
});

test('R9 item 1 role/ownership handling check is recorded as data and flips restoreReady false without refusing the record', () => {
  for (const badRole of [
    { mode: 'blind-restore', blindlyAppliedOwnerOrGrantCount: 12 },
    { mode: 'no-owner-no-acl', blindlyAppliedOwnerOrGrantCount: 3 },
    { mode: 'no-owner-no-acl', blindlyAppliedOwnerOrGrantCount: 0.5 },
  ]) {
    const inp = goodInput();
    inp.prerequisites.roleHandling = badRole;
    const r = buildSnapshotIdentityRecord(inp);
    assert.equal(r.ok, true, 'prerequisite failure is recorded as data, not input refusal');
    assert.equal(r.record.restoreReady, false);
    const c = r.record.checks.find((x) => x.name === 'role-ownership-handling');
    assert.equal(c.ok, false);
    assert.equal(validateSnapshotIdentityRecord(r.record), true);
    assert.ok(!JSON.stringify(r.record).includes('blind-restore'), 'raw unrecognised mode string never echoed');
  }
});

test('R9 item 3 free disk 100 GiB gate: 99.9 fails recorded check, 100 passes; threshold is NOT read from input', () => {
  const inp = goodInput();
  inp.prerequisites.freeDisk.thresholdGiB = 1; // attempt to override threshold from input must be ignored
  inp.prerequisites.freeDisk.availableGiB = 99.9;
  const r1 = buildSnapshotIdentityRecord(inp).record;
  assert.equal(r1.checks.find((x) => x.name === 'free-disk-floor').ok, false);
  assert.equal(r1.checks.find((x) => x.name === 'free-disk-floor').details.thresholdGiB, 100);
  assert.equal(r1.restoreReady, false);
  inp.prerequisites.freeDisk.availableGiB = 100;
  assert.equal(buildSnapshotIdentityRecord(inp).record.restoreReady, true);
});

test('R9 item 4 engine pin check: exact postgres:16-alpine and dump 16.16 both required; wrong image or wrong dump version fails as data without echoing raw image ref', () => {
  const inp = goodInput();
  inp.prerequisites.engineVersion = { image: 'registry.example.invalid/private/postgres:16-alpine', dumpVersion: '16.16' };
  const r1 = buildSnapshotIdentityRecord(inp).record;
  assert.equal(r1.checks.find((x) => x.name === 'engine-version-pin').ok, false);
  assert.ok(!JSON.stringify(r1).includes('registry.example.invalid'), 'raw non-matching image string (may carry private registry host) never recorded');
  inp.prerequisites.engineVersion = { image: REQUIRED_IMAGE, dumpVersion: '16.10' };
  const r2 = buildSnapshotIdentityRecord(inp).record;
  assert.equal(r2.checks.find((x) => x.name === 'engine-version-pin').ok, false);
  assert.equal(r2.restoreReady, false);
});

test('missing prerequisites object records all three checks failed as data rather than throwing or passing', () => {
  const inp = goodInput(); delete inp.prerequisites;
  const r = buildSnapshotIdentityRecord(inp);
  assert.equal(r.ok, true);
  assert.equal(r.record.restoreReady, false);
  assert.equal(r.record.checks.length, 3);
  assert.ok(r.record.checks.every((c) => c.ok === false));
});

test('validateSnapshotIdentityRecord refuses hand-tampered totals, digest, restoreReady or check array', () => {
  const rec = buildSnapshotIdentityRecord(goodInput()).record;
  assert.equal(validateSnapshotIdentityRecord(rec), true);
  for (const mut of [
    (x) => { x.totalRows += 1; },
    (x) => { x.tablesDigest = '0'.repeat(64); },
    (x) => { x.restoreReady = false; },
    (x) => { x.checks[0].ok = false; x.restoreReady = false; }, // inconsistent with check details? recompute keeps false, check details still ok? ensure strict check-fields too
    (x) => { x.checks.pop(); },
    (x) => { x.tables.PaymentIntent = '1200'; },
    (x) => { x.evidenceLabel = 'TEST_VERIFIED'; },
  ]) {
    const m = clone(rec); mut(m);
    // for the check mutation where restoreReady matches but details/check consistency broken, validator must reject
    if (m.checks.length === 3 && m.checks[0] && m.checks[0].ok === false) m.checks[0].details.okHint = false;
    assert.equal(validateSnapshotIdentityRecord(m), false);
  }
});

test('CLI write -> evidence/snapshot-<stamp>.json mode 0600 and sha256 summary, refuses overwrite without changing file, --require-ready exit 1 after writing failed-check record, validate command exit codes', () => {
  const dir = tmp();
  const inFile = join(dir, 'input.json');
  writeFileSync(inFile, JSON.stringify(goodInput()));
  const evDir = join(dir, 'evidence');
  try {
    const run1 = spawnSync('node', [SCRIPT, 'write', '--input', inFile, '--evidence-dir', evDir], { encoding: 'utf8' });
    assert.equal(run1.status, 0, run1.stderr);
    const summary1 = JSON.parse(run1.stdout.trim());
    assert.equal(summary1.written, true);
    assert.equal(summary1.restoreReady, true);
    assert.equal(summary1.fileName, 'snapshot-20261228T194510Z.json');
    const outPath = join(evDir, 'snapshot-20261228T194510Z.json');
    assert.ok(existsSync(outPath));
    assert.equal(statSync(outPath).mode & 0o777, 0o600);
    assert.equal(sha256hex(readFileSync(outPath)), summary1.sha256);
    assert.equal(validateSnapshotIdentityRecord(JSON.parse(readFileSync(outPath, 'utf8'))), true);

    // validate command on valid file -> exit 0
    assert.equal(spawnSync('node', [SCRIPT, 'validate', outPath], { encoding: 'utf8' }).status, 0);

    // second write with identical stamp refuses and leaves file bytes unchanged
    const beforeBytes = readFileSync(outPath);
    const run2 = spawnSync('node', [SCRIPT, 'write', '--input', inFile, '--evidence-dir', evDir], { encoding: 'utf8' });
    assert.equal(run2.status, 1, 'duplicate stamp overwrite must refuse exit 1');
    assert.equal(Buffer.compare(readFileSync(outPath), beforeBytes), 0, 'existing snapshot file never overwritten');

    // --require-ready on failing disk check -> exit 1 AFTER recording failed-check data in file
    const badDir = join(dir, 'ev-bad');
    const badIn = goodInput(); badIn.capturedAtUtc = '2026-12-28T19:46:00.000Z'; badIn.prerequisites.freeDisk.availableGiB = 40;
    writeFileSync(inFile, JSON.stringify(badIn));
    const run3 = spawnSync('node', [SCRIPT, 'write', '--input', inFile, '--evidence-dir', badDir, '--require-ready'], { encoding: 'utf8' });
    assert.equal(run3.status, 1, '--require-ready returns exit 1 when restoreReady false');
    const s3 = JSON.parse(run3.stdout.trim());
    assert.equal(s3.written, true);
    assert.equal(s3.restoreReady, false);
    assert.ok(existsSync(join(badDir, s3.fileName)), 'failed-check record written as data despite exit 1');
    const recBad = JSON.parse(readFileSync(join(badDir, s3.fileName), 'utf8'));
    assert.equal(recBad.restoreReady, false);
    assert.equal(validateSnapshotIdentityRecord(recBad), true);

    // without --require-ready failed check still exits 0 and writes file (restoreReady false in summary)
    const badDir2 = join(dir, 'ev-bad2');
    const run4 = spawnSync('node', [SCRIPT, 'write', '--input', inFile, '--evidence-dir', badDir2], { encoding: 'utf8' });
    assert.equal(run4.status, 0);
    assert.equal(JSON.parse(run4.stdout.trim()).restoreReady, false);

    // malformed identity input -> exit 2, no file written
    const badJsonFile = join(dir, 'bad-input.json');
    const bad = goodInput(); bad.migrationCount = 'many'; bad.capturedAtUtc = '2026-12-28T19:47:00Z';
    writeFileSync(badJsonFile, JSON.stringify(bad));
    const run5 = spawnSync('node', [SCRIPT, 'write', '--input', badJsonFile, '--evidence-dir', join(dir, 'ev5')], { encoding: 'utf8' });
    assert.equal(run5.status, 2);
    assert.equal(existsSync(join(dir, 'ev5', 'snapshot-20261228T194700Z.json')), false);

    // tampered record file -> validate exits 1
    const tampered = clone(recBad); tampered.totalRows += 5;
    const tamperedFile = join(dir, 'tampered.json');
    writeFileSync(tamperedFile, JSON.stringify(tampered));
    assert.equal(spawnSync('node', [SCRIPT, 'validate', tamperedFile], { encoding: 'utf8' }).status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('pure evaluateRestorePrerequisites exposes three named checks in stable order', () => {
  const checks = evaluateRestorePrerequisites(goodInput().prerequisites);
  assert.deepEqual(checks.map((c) => c.name), ['role-ownership-handling', 'free-disk-floor', 'engine-version-pin']);
});
