import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertNoRowValues, buildStatements, main, parseRows, snapshotFromDatabase } from './identity-consent-db-snapshot.mjs';
import { compare, snapshot } from './identity-consent-reconcile.mjs';
import { buildFixtureSql } from './identity-consent-db-fixture.mjs';
import { generateDataset, loadModels } from './identity-consent-seed.mjs';

const models = loadModels();
const io = () => { const o = { out: '', err: '' }; return { o, io: { out: (s) => { o.out += s; }, err: (s) => { o.err += s; } } }; };

test('plan: one read statement per model plus the replica table (39), identifiers are plain names, nothing writes', () => {
  const s = buildStatements(models);
  assert.equal(s.length, 39);
  for (const x of s) assert.ok(!/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT)\b/i.test(x), x);
});

test('parseRows keeps only known tables and rejects unparseable output', () => {
  const t = parseRows('R|ConsentRecord|[{"id":"a"}]\nR|NotAModel|[1]\nnoise\n', models);
  assert.deepEqual(Object.keys(t), ['ConsentRecord']);
  assert.throws(() => parseRows('R|ConsentRecord|{oops', models), /unparseable/);
});

test('assertNoRowValues throws when a subject id reaches the output', () => {
  assert.throws(() => assertNoRowValues('{"x":"syn-sub-0000"}', { PatientProfile: [{ sub: 'syn-sub-0000' }] }), /privacy scan/);
  assert.doesNotThrow(() => assertNoRowValues('{"x":"abc"}', { PatientProfile: [{ sub: 'syn-sub-0000' }] }));
});

test('CLI: refused remote URL and missing env var exit 2 and print no URL', () => {
  const a = io();
  assert.equal(main(['snapshot', '--url-env', 'X'], a.io, { X: 'postgres://u:pw@db.example.com/x' }), 2);
  assert.ok(!/pw|db\.example/.test(a.o.err));
  const b = io();
  assert.equal(main(['snapshot', '--url-env', 'NOPE'], b.io, {}), 2);
  assert.equal(main(['nonsense'], io().io), 2);
});

test('fixture SQL covers all 39 tables and is deterministic', () => {
  const a = buildFixtureSql(); const b = buildFixtureSql();
  assert.equal(a.sql, b.sql);
  assert.equal((a.sql.match(/CREATE TABLE/g) ?? []).length, 39);
});

test('fixture SQL starts with a guard that raises a clear error on a used database', () => {
  const sql = buildFixtureSql().sql.split('\n');
  assert.equal(sql[0], 'BEGIN;');
  assert.match(sql[1], /RAISE EXCEPTION 'w772 fixture: this scratch database already holds fixture tables/);
  assert.ok(sql.findIndex((l) => l.startsWith('CREATE TABLE')) > 1);
});

// Needs a throwaway local PostgreSQL loaded with the fixture: set W772_SCRATCH_URL (local scratch only). Skipped in CI.
// docker run -d --rm --name w772-pg -e POSTGRES_PASSWORD=x -p 127.0.0.1:55772:5432 postgres:18
// node scripts/separation/identity-consent-db-fixture.mjs | docker exec -i w772-pg psql -U postgres -v ON_ERROR_STOP=1
test('scratch DB: database snapshot equals the in-memory snapshot of the same dataset (tables, effective consent, checks)', { skip: !process.env.W772_SCRATCH_URL }, () => {
  const { scope } = buildFixtureSql();
  const { snap } = snapshotFromDatabase(process.env.W772_SCRATCH_URL, { scope });
  const mem = snapshot(generateDataset({}), { models });
  assert.deepEqual(snap.tables, mem.tables);
  assert.deepEqual(snap.effectiveConsent, mem.effectiveConsent);
  assert.deepEqual(snap.checks, mem.checks);
  assert.equal(compare(snap, mem).verdict, 'PASS');
});

test('scratch DB: CLI writes a file with no subject id', { skip: !process.env.W772_SCRATCH_URL }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'w772-'));
  try {
    const out = join(dir, 's.json');
    const sf = join(dir, 'scope.json');
    writeFileSync(sf, JSON.stringify(buildFixtureSql().scope));
    assert.equal(main(['snapshot', '--url-env', 'W772_SCRATCH_URL', '--scope-file', sf, '--out', out], io().io, process.env), 0);
    assert.ok(!/syn-sub-/.test(readFileSync(out, 'utf8')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('scratch DB: Q-503 tenant exclusion records proof only, keeps strict default and voids a zero-row filter', { skip: !process.env.W772_SCRATCH_URL }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'w772-q503-'));
  try {
    const ef = join(dir, 'tenant-exclusion.json');
    const bytes = Buffer.from(`${JSON.stringify({ tenantIds: ['ten-0'] })}\n`);
    writeFileSync(ef, bytes, { mode: 0o600 });
    const sf = join(dir, 'scope.json');
    writeFileSync(sf, JSON.stringify(buildFixtureSql().scope));
    const out = join(dir, 'before.json');
    assert.equal(main(['snapshot', '--url-env', 'W772_SCRATCH_URL', '--label', 'before', '--scope-file', sf, '--exclude-tenants-file', ef, '--out', out], io().io, process.env), 0);
    const text = readFileSync(out, 'utf8');
    const snap = JSON.parse(text);
    assert.equal(snap.exclusion.method, 'tenant-exclusion/v1');
    assert.equal(snap.exclusion.scopeFileSha256, createHash('sha256').update(bytes).digest('hex'));
    assert.ok(snap.exclusion.excludedRows > 0);
    assert.ok(snap.exclusion.tables.PatientProfile.excludedCount > 0);
    assert.ok(snap.exclusion.tables.AuthSession.excludedCount > 0, 'subject-linked bucket rows are excluded too');
    assert.ok(!/ten-[0-2]|syn-sub-|Synthetic Person|Synthetic Dependant|\+999-000-/.test(text));
    assert.ok(Object.keys(snap.tables.PatientProfile.partitions).every((p) => /^t:[0-9a-f]{16}$/.test(p)));
    assert.ok(!text.includes(ef));

    // R9.4 strict mode stays the default: the deliberately partial fixture fails P5 without --scope-file (exit 1, file written).
    const strictOut = join(dir, 'strict.json');
    assert.equal(main(['snapshot', '--url-env', 'W772_SCRATCH_URL', '--label', 'strict', '--exclude-tenants-file', ef, '--out', strictOut], io().io, process.env), 1);
    const strictSnap = JSON.parse(readFileSync(strictOut, 'utf8'));
    assert.ok(strictSnap.checks.p5.sourceWithoutReplica > 0);
    assert.equal(strictSnap.exclusion.excludedRows, snap.exclusion.excludedRows);

    // R9.2 negative control: a filter that removes 0 rows is void: exit 2, nothing written.
    const absent = join(dir, 'absent.json');
    writeFileSync(absent, JSON.stringify(['tenant-absent-0001']), { mode: 0o600 });
    const voidOut = join(dir, 'void.json');
    const a = io();
    assert.equal(main(['snapshot', '--url-env', 'W772_SCRATCH_URL', '--exclude-tenants-file', absent, '--out', voidOut], a.io, process.env), 2);
    assert.match(a.o.err, /void/);
    assert.equal(existsSync(voidOut), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
