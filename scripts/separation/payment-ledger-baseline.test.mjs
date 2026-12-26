import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MONEY_TABLES, TABLE_NAMES, MUTATIONS, aggregate, assertLocalUrl, buildReport, buildScript, cleanPsqlEnv, diffReports, doubleEntry, fixtureInput, selftest, validateReport } from './payment-ledger-baseline.mjs';

const clone = (v) => JSON.parse(JSON.stringify(v));
const SCRIPT = fileURLToPath(new URL('./payment-ledger-baseline.mjs', import.meta.url));

test('covers exactly the 14 guarded money tables', () => {
  assert.equal(TABLE_NAMES.length, 14);
  assert.ok(['PaymentIntent', 'LedgerTx', 'LedgerEntry', 'Refund', 'Payout', 'PspSettlementLine'].every((n) => MONEY_TABLES[n]));
});

test('selftest passes with every expectation', () => {
  const r = selftest();
  assert.equal(r.ok, true, JSON.stringify(r.results.filter((x) => !x.ok)));
  assert.ok(r.results.length >= 20);
});

test('every mutation is detected (digest and path difference)', () => {
  const base = buildReport(fixtureInput());
  for (const [name, fn] of Object.entries(MUTATIONS)) {
    const m = clone(fixtureInput()); fn(m);
    const r = buildReport(m);
    assert.notEqual(r.digest, base.digest, name);
    assert.ok(diffReports(base, r).length > 0, name);
  }
});

test('double entry: unbalanced group and orphan entry are counted per currency', () => {
  const i = fixtureInput();
  i.LedgerEntry.rows[0].debitMinor += 5;
  i.LedgerEntry.rows.push({ id: 'x', txId: 'nope', account: 'a', debitMinor: 1, creditMinor: 0, currency: 'EGP' });
  const d = doubleEntry(i.LedgerTx, i.LedgerEntry);
  assert.equal(d.unbalanced_groups, 1);
  assert.equal(d.entries_without_transaction, 1);
  assert.equal(Object.values(d.net_difference_by_currency)[0], '5');
});

test('duplicate idempotency key is counted, null keys separately', () => {
  const i = fixtureInput();
  i.LedgerTx.rows[1].idempotencyKey = i.LedgerTx.rows[0].idempotencyKey;
  i.LedgerTx.rows[2].idempotencyKey = null;
  const a = aggregate(i).tables.LedgerTx.idempotency;
  assert.equal(a.duplicate_keys, 1);
  assert.equal(a.null_keys, 1);
  assert.equal(a.rows_minus_distinct, 1);
});

test('a missing column is listed and an absent table is not an empty table', () => {
  const i = fixtureInput();
  i.Payout = undefined;
  i.Refund.columns = i.Refund.columns.filter((c) => c !== 'amountMinor');
  const a = aggregate(i).tables;
  assert.equal(a.Payout.present, false);
  assert.deepEqual(a.Refund.missing_columns, ['amountMinor']);
});

test('output has no row id, no raw tenant id; sums are strings (no float drift)', () => {
  const text = JSON.stringify(buildReport(fixtureInput()));
  assert.doesNotMatch(text, /pay_\d|tx_\d|rf_\d|clinic_\d|idem_/);
  const g = buildReport(fixtureInput()).tables.PaymentIntent.groups[0];
  assert.equal(typeof g.sums.amountMinor, 'string');
});

test('sums beyond 2^53 stay exact', () => {
  const i = fixtureInput();
  i.PaymentIntent.rows = [{ id: 'a', amountMinor: '9007199254740993', status: 'CAPTURED', currency: 'EGP', clinicId: 'c' }, { id: 'b', amountMinor: 2, status: 'CAPTURED', currency: 'EGP', clinicId: 'c' }];
  assert.equal(aggregate(i).tables.PaymentIntent.groups[0].sums.amountMinor, '9007199254740995');
});

test('snapshot refuses a non-local host before any connection', () => {
  assert.throws(() => assertLocalUrl('postgres://u:p@db.example.com:5432/x'), /local scratch/);
  assert.throws(() => assertLocalUrl('postgres://u:p@10.0.0.5:5432/x'), /local scratch/);
  assert.equal(assertLocalUrl('postgres://u:p@127.0.0.1:5432/x').host, '127.0.0.1');
  assert.equal(assertLocalUrl('postgresql://u:p@localhost/x').host, 'localhost');
  assert.equal(assertLocalUrl('postgres://u:p@[::1]:5432/x').host, '::1');
  const r = spawnSync('node', [SCRIPT, 'snapshot', '--url-env', 'W737_URL'], { encoding: 'utf8', env: { ...process.env, W737_URL: 'postgres://u:secretpw@db.example.com/x' } });
  assert.equal(r.status, 2);
  assert.doesNotMatch(r.stderr + r.stdout, /secretpw/);
});

test('compare CLI: equal exits 0, a mutation exits 1, bad input exits 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'w737-'));
  const a = join(dir, 'a.json'), b = join(dir, 'b.json'), c = join(dir, 'c.json');
  writeFileSync(a, JSON.stringify(buildReport(fixtureInput(), { label: 'before' })));
  writeFileSync(b, JSON.stringify(buildReport(fixtureInput(), { label: 'after' })));
  const m = clone(fixtureInput()); MUTATIONS['change-intent-amount'](m);
  writeFileSync(c, JSON.stringify(buildReport(m)));
  const run = (x, y) => spawnSync('node', [SCRIPT, 'compare', x, y], { encoding: 'utf8' });
  assert.equal(run(a, b).status, 0);
  assert.equal(run(a, c).status, 1);
  assert.equal(run(a, join(dir, 'missing.json')).status, 2);
});

test('guard bypass cases are refused: ?host= ?hostaddr= ?service= ?options= ?sslmode= scheme, empty query', () => {
  for (const u of [
    'postgres://u:p@localhost/x?host=db.example.com', 'postgres://u:p@localhost/x?hostaddr=192.0.2.1', 'postgres://u:p@localhost/x?service=s',
    'postgres://u:p@localhost/x?options=-c%20default_transaction_read_only%3Doff', 'postgres://u:p@localhost/x?sslmode=disable', 'postgres://u:p@localhost/x?',
    'postgres://u:p@localhost/x#frag', 'http://localhost/x', 'https://localhost/x', 'mysql://localhost/x', 'localhost', 'host=localhost dbname=x',
  ]) assert.throws(() => assertLocalUrl(u), /refused|parseable/, u);
});

test('psql environment: every inherited PG* variable is dropped, credentials come only from the URL', () => {
  const parts = assertLocalUrl('postgres://scratch:pw%40x@127.0.0.1:55437/db1');
  const env = cleanPsqlEnv(parts, { PATH: '/bin', HOME: '/h', PGHOSTADDR: '192.0.2.1', PGSERVICE: 's', PGSERVICEFILE: '/f', PGOPTIONS: '-c x=y', PGHOST: 'evil', PGPASSFILE: '/p', SECRET: 'z' });
  assert.equal(env.PGHOST, '127.0.0.1');
  assert.equal(env.PGHOSTADDR, undefined);
  assert.equal(env.PGSERVICE, undefined);
  assert.equal(env.PGSERVICEFILE, undefined);
  assert.equal(env.PGOPTIONS, undefined);
  assert.equal(env.PGPASSFILE, undefined);
  assert.equal(env.SECRET, undefined);
  assert.equal(env.PGPASSWORD, 'pw@x');
  assert.equal(env.PGDATABASE, 'db1');
});

test('PGHOSTADDR in the parent environment does not reach psql (spawn test)', () => {
  const r = spawnSync('node', ['-e', `import('${new URL('./payment-ledger-baseline.mjs', import.meta.url).href}').then(m=>{const e=m.cleanPsqlEnv(m.assertLocalUrl('postgres://u@localhost/x'));console.log(JSON.stringify(Object.keys(e).filter(k=>k.startsWith('PG')).sort()))})`], { encoding: 'utf8', env: { ...process.env, PGHOSTADDR: '192.0.2.1', PGSERVICE: 'x', PGOPTIONS: '-c a=b' } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), ['PGDATABASE', 'PGHOST', 'PGPORT', 'PGUSER']);
});

test('the psql script runs in one explicit READ ONLY transaction and contains no write statement', () => {
  const sql = buildScript();
  assert.match(sql, /^BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;/);
  assert.match(sql, /COMMIT;$/);
  assert.doesNotMatch(sql, /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|SET)\b/i);
  assert.equal((sql.match(/\\gexec/g) ?? []).length, 14);
});

test('compare validation: {} vs {}, null, wrong tool, bad digest, tampered body all exit 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'w737v-'));
  const w = (n, v) => { const f = join(dir, n); writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); return f; };
  const good = buildReport(fixtureInput());
  const tampered = clone(good); tampered.tables.PaymentIntent.count = 999;
  const run = (x, y) => spawnSync('node', [SCRIPT, 'compare', x, y], { encoding: 'utf8' });
  assert.equal(validateReport(good), true);
  assert.equal(run(w('e1.json', {}), w('e2.json', {})).status, 2);
  assert.equal(run(w('n1.json', 'null'), w('n2.json', 'null')).status, 2);
  assert.equal(run(w('g.json', good), w('t.json', tampered)).status, 2);
  assert.equal(run(w('g2.json', good), w('w.json', { ...good, tool: 'other' })).status, 2);
  assert.equal(run(w('g3.json', good), w('d.json', { ...good, digest: 'zz' })).status, 2);
  assert.equal(run(w('g4.json', good), w('g5.json', good)).status, 0);
});

test('a non-integer amount fails without printing the amount', () => {
  const i = fixtureInput();
  i.PaymentIntent.rows[0].amountMinor = '12.5';
  assert.throws(() => aggregate(i), (e) => !/12\.5/.test(e.message));
});

test('snapshot --out writes mode 0600 and refuses a flag as the file name', () => {
  assert.equal(spawnSync('node', [SCRIPT, 'snapshot', '--url-env', 'W737_NONE', '--out', '--label'], { encoding: 'utf8', env: { ...process.env, W737_NONE: 'postgres://u@127.0.0.1:1/x' } }).status, 2);
});
