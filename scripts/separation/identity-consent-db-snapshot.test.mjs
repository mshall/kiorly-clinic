import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
