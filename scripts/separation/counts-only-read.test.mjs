// Unit tests for counts-only-read.mjs (gap R11, designated-TEST verification). FIXTURE_TESTED only: every value is invented; no database, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL, countSql, buildEvidence, collect, main } from './counts-only-read.mjs';

const good = () => ({
  target: 'designated-test',
  queries: [
    { sql: SQL.tables, rows: [{ table_name: 'Market' }, { table_name: 'Tenant' }] },
    { sql: SQL.columns, rows: [
      { table_name: 'Market', column_name: 'id', data_type: 'text' },
      { table_name: 'Market', column_name: 'code', data_type: 'character varying' },
      { table_name: 'Tenant', column_name: 'id', data_type: 'text' } ] },
    { sql: SQL.constraints, rows: [{ table_name: 'Market', constraint_name: 'Market_pkey' }, { table_name: 'Tenant', constraint_name: 'Tenant_pkey' }] },
    { sql: countSql('Market'), rows: [{ n: 3 }] },
    { sql: countSql('Tenant'), rows: [{ n: '12' }] },
  ],
});
const refuses = (mutate, code) => {
  const i = good(); mutate(i);
  const r = buildEvidence(i);
  assert.equal(r.ok, false);
  assert.ok(r.refusals.some((x) => x.code === code), JSON.stringify(r.refusals));
};

test('happy path: deterministic evidence with digest and target', () => {
  const a = buildEvidence(good()); const b = buildEvidence(good());
  assert.equal(a.ok, true);
  assert.deepEqual(a.evidence, b.evidence);
  assert.match(a.evidence.digest, /^[0-9a-f]{64}$/);
  assert.equal(a.evidence.target, 'designated-test');
  assert.deepEqual(a.evidence.tables.map((t) => [t.name, t.count]), [['Market', 3], ['Tenant', 12]]);
});
test('refuses non-allowlisted SQL', () => refuses((i) => i.queries.push({ sql: 'SELECT * FROM "Market"', rows: [{ n: 1 }] }), 'QUERY_NOT_ALLOWED'));
test('refuses stacked statements', () => refuses((i) => { i.queries[3].sql = 'SELECT COUNT(*) AS n FROM "Market"; DROP TABLE "Market"'; }, 'QUERY_NOT_ALLOWED'));
test('refuses comments', () => {
  refuses((i) => { i.queries[3].sql = 'SELECT COUNT(*) AS n FROM "Market" -- x'; }, 'QUERY_NOT_ALLOWED');
  refuses((i) => { i.queries[3].sql = 'SELECT COUNT(*) AS n FROM "Market"/* x */'; }, 'QUERY_NOT_ALLOWED');
});
test('accepts schema identifiers named like secrets and emits identifiers only', () => {
  const i = good();
  for (const c of ['name', 'email', 'password_hash']) i.queries[1].rows.push({ table_name: 'Market', column_name: c, data_type: 'text' });
  const r = buildEvidence(i);
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  const cols = r.evidence.tables.find((t) => t.name === 'Market').columns.map((c) => c.name);
  for (const c of ['name', 'email', 'password_hash']) assert.ok(cols.includes(c));
});
test('refuses row-shaped values smuggled into identifier fields', () => {
  for (const v of ['a b', "x'y", 'a=b', 'x'.repeat(64), 'john@example.com', 'eyJhbGciOi.abc.def', 'a-b', '1abc', '', 'a"b', 'a;b']) {
    refuses((i) => i.queries[1].rows.push({ table_name: 'Market', column_name: v, data_type: 'text' }), 'ROW_DATA');
    refuses((i) => i.queries[0].rows.push({ table_name: v }), 'ROW_DATA');
    if (v !== '1abc') refuses((i) => i.queries[2].rows.push({ table_name: 'Market', constraint_name: v }), 'ROW_DATA'); // F1: constraint names may start with a digit
  }
  refuses((i) => i.queries[1].rows.push({ table_name: 'Market', column_name: 'id', data_type: 'text=1' }), 'ROW_DATA');
});
test('output contains only identifiers and counts', () => {
  const i = good(); i.queries[1].rows.push({ table_name: 'Market', column_name: 'email', data_type: 'text' });
  const e = buildEvidence(i).evidence;
  const walk = (v) => {
    if (typeof v === 'number') return assert.ok(Number.isInteger(v) && v >= 0);
    if (typeof v === 'string') return assert.match(v, /^[A-Za-z0-9_. :\/-]{1,64}$/);
    if (Array.isArray(v)) return v.forEach(walk);
    Object.values(v).forEach(walk);
  };
  walk(e);
});
test('refuses row-level data (extra key or long value)', () => {
  refuses((i) => { i.queries[3].rows = [{ n: 3, email: 'a@b.c' }]; }, 'ROW_DATA');
  refuses((i) => { i.queries[0].rows.push({ table_name: 'Market', id: 'abc' }); }, 'ROW_DATA');
  refuses((i) => { i.queries[1].rows[1].data_type = 'x'.repeat(200); }, 'ROW_DATA');
  refuses((i) => { i.queries[3].rows = [{ n: 1 }, { n: 2 }]; }, 'ROW_DATA');
});
test('refuses empty input and empty result', () => {
  assert.equal(buildEvidence({}).ok, false);
  assert.equal(buildEvidence(null).ok, false);
  refuses((i) => { i.queries = []; }, 'EMPTY_INPUT');
  refuses((i) => { i.queries[0].rows = []; }, 'EMPTY_RESULT');
  refuses((i) => { i.queries[3].rows = []; }, 'EMPTY_RESULT');
});
test('refuses duplicate tables', () => {
  refuses((i) => i.queries[0].rows.push({ table_name: 'Market' }), 'DUPLICATE_TABLE');
  refuses((i) => i.queries.push({ sql: countSql('Market'), rows: [{ n: 3 }] }), 'DUPLICATE_QUERY');
});
test('refuses negative counts and non-integer count strings', () => {
  refuses((i) => { i.queries[3].rows = [{ n: -1 }]; }, 'BAD_COUNT');
  for (const v of ['5.5', 'abc', '', '-2', '1e3', 1.5, null, '007'])
    refuses((i) => { i.queries[3].rows = [{ n: v }]; }, 'BAD_COUNT');
});
test('refuses missing count, column for unknown table, bad target', () => {
  refuses((i) => { i.queries.pop(); }, 'MISSING_COUNT');
  refuses((i) => i.queries[1].rows.push({ table_name: 'Ghost', column_name: 'id', data_type: 'text' }), 'UNKNOWN_TABLE');
  refuses((i) => { i.target = 'https://host'; }, 'BAD_TARGET');
});
test('collect: injected runner sees only allowlisted SQL; never opens a connection', async () => {
  const seen = [];
  const g = good();
  const run = async (sql) => { seen.push(sql); return g.queries.find((q) => q.sql === sql).rows; };
  const r = await collect(run, 'designated-test');
  assert.equal(r.ok, true);
  assert.equal(seen.length, 5);
  assert.equal(new Set(seen).size, 5);
  const bad = await collect(async () => [], 'designated-test');
  assert.equal(bad.ok, false);
});
test('cli: prints only counts and identifiers, writes new file, refuses overwrite', () => {
  const dir = mkdtempSync(join(tmpdir(), 'r11-'));
  try {
    const inp = join(dir, 'in.json'); writeFileSync(inp, JSON.stringify(good()));
    const out = []; const err = [];
    const io = { out: (s) => out.push(s), err: (s) => err.push(s) };
    assert.equal(main(['--input', inp, '--out', join(dir, 'o.json')], io), 0, err.join(''));
    assert.ok(existsSync(join(dir, 'o.json')));
    assert.match(out.join(''), /Market=3/);
    assert.equal(main(['--input', inp, '--out', join(dir, 'o.json')], io), 1);
    assert.equal(main([], io), 2);
    writeFileSync(inp, '{not json'); assert.equal(main(['--input', inp], io), 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// R11 review 373 findings F1-F4 (fixture-tested, invented values).
test('F1: accepts real information_schema type labels from an explicit allowlist', () => {
  for (const t of ['USER-DEFINED', 'ARRAY', 'character varying', 'timestamp without time zone', 'timestamp with time zone', 'double precision', 'boolean', 'integer', 'jsonb', 'uuid', 'numeric', 'bytea']) {
    const i = good(); i.queries[1].rows.push({ table_name: 'Market', column_name: `c_${t.length}`, data_type: t });
    const r = buildEvidence(i);
    assert.equal(r.ok, true, `${t}: ${JSON.stringify(r.refusals)}`);
  }
  for (const t of ['user-defined', 'USER-DEFINED ', 'ARRAY;', 'array ', 'text=1', 'x'.repeat(40), 'weird type']) {
    refuses((i) => i.queries[1].rows.push({ table_name: 'Market', column_name: 'zz', data_type: t }), 'ROW_DATA');
  }
});
test('F1: accepts constraint names with a leading digit or underscore, bounded charset', () => {
  for (const n of ['16384_16390_1_not_null', '_pkey', '2200_2201_3_not_null', 'a'.repeat(63), '1'.repeat(63)]) {
    const i = good(); i.queries[2].rows.push({ table_name: 'Market', constraint_name: n });
    const r = buildEvidence(i);
    assert.equal(r.ok, true, `${n}: ${JSON.stringify(r.refusals)}`);
  }
  for (const n of ['a'.repeat(64), '', 'a b', ' 1_2', "1'2", 'a"b', '1\n2', 'a-b', 'a;b', '1_2\t3', 'a@b.c']) {
    refuses((i) => i.queries[2].rows.push({ table_name: 'Market', constraint_name: n }), 'ROW_DATA');
  }
  // table and column names keep the letter-led rule
  refuses((i) => i.queries[0].rows.push({ table_name: '1abc' }), 'ROW_DATA');
});
test('F2: refuses duplicate columns and duplicate constraints within one table', () => {
  refuses((i) => i.queries[1].rows.push({ table_name: 'Market', column_name: 'id', data_type: 'text' }), 'DUPLICATE_COLUMN');
  refuses((i) => i.queries[2].rows.push({ table_name: 'Market', constraint_name: 'Market_pkey' }), 'DUPLICATE_CONSTRAINT');
  const i = good(); i.queries[1].rows.push({ table_name: 'Tenant', column_name: 'code', data_type: 'text' });
  assert.equal(buildEvidence(i).ok, true); // same column name in another table is fine
});
test('F3: refuses negative zero as a count', () => {
  refuses((i) => { i.queries[3].rows = [{ n: -0 }]; }, 'BAD_COUNT');
});
test('F4: bounds the table count and the --input size', () => {
  const big = good();
  const names = Array.from({ length: 5001 }, (_, k) => ({ table_name: `T${k}` }));
  big.queries = [{ sql: SQL.tables, rows: names }, big.queries[1], big.queries[2]];
  const r = buildEvidence(big);
  assert.equal(r.ok, false);
  assert.ok(r.refusals.some((x) => x.code === 'TOO_LARGE'), JSON.stringify(r.refusals));
  const dir = mkdtempSync(join(tmpdir(), 'r11b-'));
  try {
    const inp = join(dir, 'big.json'); writeFileSync(inp, ' '.repeat(16 * 1024 * 1024 + 1));
    const err = [];
    assert.equal(main(['--input', inp], { out: () => {}, err: (s) => err.push(s) }), 1);
    assert.match(err.join(''), /too large/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
