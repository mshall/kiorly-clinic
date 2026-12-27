import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { TABLE_NAMES, buildReport, fixtureInput, snapshotFromDatabase } from './payment-ledger-baseline.mjs';
import { buildFixtureSql, generateMoneyInput, prng } from './payment-ledger-db-fixture.mjs';
import { runReadOnlyPsql } from './scratch-db-guard.mjs';

const SCRIPT = fileURLToPath(new URL('./payment-ledger-db-fixture.mjs', import.meta.url));

test('same seed gives byte-identical SQL, a different seed does not', () => {
  const a = buildFixtureSql({ input: generateMoneyInput({ seed: 7, intents: 50 }) });
  assert.equal(a, buildFixtureSql({ input: generateMoneyInput({ seed: 7, intents: 50 }) }));
  assert.notEqual(a, buildFixtureSql({ input: generateMoneyInput({ seed: 8, intents: 50 }) }));
  const r = prng(1); const first = [r(), r(), r()];
  const r2 = prng(1); assert.deepEqual(first, [r2(), r2(), r2()]);
});

test('default SQL creates all 14 money tables with the 51 committed fixture rows, inside one transaction, refusing a dirty database', () => {
  const sql = buildFixtureSql();
  for (const n of TABLE_NAMES) assert.ok(sql.includes(`CREATE TABLE public."${n}"`), n);
  assert.equal((sql.match(/^INSERT INTO/gm) ?? []).length, 12 + 12 + 24 + 3);
  assert.ok(sql.startsWith('BEGIN;') && sql.endsWith('COMMIT;'));
  assert.ok(/RAISE EXCEPTION/.test(sql));
  assert.ok(!/DROP\s+(TABLE|SCHEMA)\s+public/i.test(sql.replace(/run: DROP SCHEMA public CASCADE; CREATE SCHEMA public;/, '')));
});

test('generated data is synthetic-pattern only, balanced, and has unique idempotency keys', () => {
  const input = generateMoneyInput({ seed: 3, intents: 200 });
  const rep = buildReport(input);
  assert.equal(rep.double_entry.unbalanced_groups, 0);
  assert.equal(rep.double_entry.transactions_without_entries, 0);
  assert.equal(rep.tables.LedgerTx.idempotency.duplicate_keys, 0);
  assert.equal(rep.tables.PaymentIntent.count, 200);
  const sql = buildFixtureSql({ input });
  const values = sql.match(/VALUES \((.*)\);$/gm).join(' ');
  assert.ok(!/@|\d{8,}/.test(values.replace(/\b\d{4,7}\b/g, '')), 'only pattern ids and small amounts');
});

test('input validation: bad seed and intents are refused; cap enforced', () => {
  assert.throws(() => generateMoneyInput({ seed: -1 }));
  assert.throws(() => generateMoneyInput({ seed: 1.5 }));
  assert.throws(() => generateMoneyInput({ intents: 0 }));
  assert.throws(() => generateMoneyInput({ intents: 200001 }));
  assert.equal(spawnSync('node', [SCRIPT, '--intents', 'x'], { encoding: 'utf8' }).status, 2);
});

test('CLI: default output equals buildFixtureSql(); seeded output is deterministic', () => {
  const d = spawnSync('node', [SCRIPT], { encoding: 'utf8' });
  assert.equal(d.status, 0);
  assert.equal(d.stdout, `${buildFixtureSql()}\n`);
  const a = spawnSync('node', [SCRIPT, '--seed', '5', '--intents', '20'], { encoding: 'utf8' });
  assert.equal(a.stdout, spawnSync('node', [SCRIPT, '--seed', '5', '--intents', '20'], { encoding: 'utf8' }).stdout);
});

// ---- output cap: a fake psql on PATH (no database needed)
function fakePsql(bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'fakepsql-'));
  const f = join(dir, 'psql');
  writeFileSync(f, `#!/bin/sh\ncat >/dev/null\nhead -c ${bytes} /dev/zero | tr '\\0' 'x'\nprintf '\\n'\n`);
  chmodSync(f, 0o755);
  return dir;
}
const withPath = (dir, fn) => { const old = process.env.PATH; process.env.PATH = `${dir}:${old}`; try { return fn(); } finally { process.env.PATH = old; } };
const URL_OK = 'postgres://u@localhost:5432/x';

test('a 2 MiB psql output (above the old 1 MiB cap) is returned whole, not truncated', () => {
  const out = withPath(fakePsql(2 * 1024 * 1024), () => runReadOnlyPsql(URL_OK, ['SELECT 1;']));
  assert.equal(out.length, 2 * 1024 * 1024 + 1);
});

test('output above the cap fails loudly with an explicit message and never returns partial output', () => {
  withPath(fakePsql(2 * 1024 * 1024), () => {
    assert.throws(() => runReadOnlyPsql(URL_OK, ['SELECT 1;'], { maxBuffer: 1024 * 1024 }), /psql output exceeded 1 MiB: refusing to continue with truncated output/);
    assert.throws(() => snapshotFromDatabase(URL_OK, 'x', { maxBuffer: 1024 * 1024 }), /exceeded 1 MiB/);
  });
});

test('the money tool refuses a remote host before spawning psql', () => {
  assert.throws(() => snapshotFromDatabase('postgres://u@db.example.com/x', 'x'), /refused/);
});

// ---- optional real scratch run: set KIORLY_SCRATCH_PG_URL to a LOCAL empty scratch database (skipped otherwise)
test('SQL loaded into a local scratch database gives the same digest as the in-memory report', { skip: !process.env.KIORLY_SCRATCH_PG_URL }, () => {
  const url = process.env.KIORLY_SCRATCH_PG_URL;
  const load = (sql) => { const r = spawnSync('psql', [url, '-X', '-v', 'ON_ERROR_STOP=1', '-q'], { input: sql, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  load(buildFixtureSql());
  assert.equal(snapshotFromDatabase(url, 'db').digest, buildReport(fixtureInput()).digest);
});

// ---- F1 (PR 816 review): the CLI must not truncate when stdout is a pipe (process.exit after write cut output at 131072 bytes)
const runPiped = () => new Promise((resolve, reject) => {
  const p = spawn(process.execPath, [SCRIPT, '--seed', '7', '--intents', '300'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const chunks = [];
  p.stdout.on('data', (c) => chunks.push(c));
  p.on('error', reject);
  p.on('close', (code) => resolve({ code, buf: Buffer.concat(chunks) }));
});

test('CLI output through a pipe is complete (full length, ends with COMMIT, stable sha across runs)', async () => {
  const expected = Buffer.from(`${buildFixtureSql({ input: generateMoneyInput({ seed: 7, intents: 300 }) })}\n`);
  assert.ok(expected.length > 131072, `fixture must exceed the old 131072-byte cut (got ${expected.length})`);
  const a = await runPiped();
  const b = await runPiped();
  for (const r of [a, b]) {
    assert.equal(r.code, 0);
    assert.equal(r.buf.length, expected.length);
    assert.ok(r.buf.toString('utf8').endsWith('COMMIT;\n'));
  }
  const sha = (x) => createHash('sha256').update(x).digest('hex');
  assert.equal(sha(a.buf), sha(b.buf));
  assert.equal(sha(a.buf), sha(expected));
});
