import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MONEY_TABLES, TABLE_NAMES, MUTATIONS, aggregate, assertLocalUrl, buildReport, diffReports, doubleEntry, fixtureInput, selftest } from './payment-ledger-baseline.mjs';

const clone = (v) => JSON.parse(JSON.stringify(v));
const SCRIPT = fileURLToPath(new URL('./payment-ledger-baseline.mjs', import.meta.url));

test('covers exactly the 14 guarded money tables', () => {
  assert.equal(TABLE_NAMES.length, 14);
  assert.ok(['PaymentIntent', 'LedgerTx', 'LedgerEntry', 'Refund', 'Payout', 'PspSettlementLine'].every((n) => MONEY_TABLES[n]));
});

test('selftest passes with every expectation', () => {
  const r = selftest();
  assert.equal(r.ok, true, JSON.stringify(r.results.filter((x) => !x.ok)));
  assert.ok(r.results.length >= 12);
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
  assert.equal(assertLocalUrl('postgres://u:p@127.0.0.1:5432/x'), true);
  assert.equal(assertLocalUrl('postgres://u:p@localhost/x'), true);
  assert.equal(assertLocalUrl('postgres://u:p@[::1]:5432/x'), true);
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

test('the script is read-only by construction: no write statement in the SQL it sends', async () => {
  const src = (await import('node:fs')).readFileSync(SCRIPT, 'utf8');
  const sqlLines = src.split('\n').filter((l) => /psqlJson\(url,/.test(l));
  assert.ok(sqlLines.length >= 2);
  assert.ok(sqlLines.every((l) => !/\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE)\b/i.test(l)));
  assert.match(src, /default_transaction_read_only=on/);
});
