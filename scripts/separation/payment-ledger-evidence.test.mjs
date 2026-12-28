import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { MUTATIONS, TABLE_NAMES, buildReport, canonical, fixtureInput } from './payment-ledger-baseline.mjs';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';
import { convert, reportMetrics } from './payment-ledger-evidence.mjs';

const SCRIPT = fileURLToPath(new URL('./payment-ledger-evidence.mjs', import.meta.url));
const clone = (v) => JSON.parse(JSON.stringify(v));
const SHAS = { clinic: 'a'.repeat(40), marketplace: 'b'.repeat(40), 'provider-services': 'c'.repeat(40) };
const WREF = '20261228T0945Z-claude-coordinator-to-kimi-GRANT-test-window.md';
const NOW = new Date('2026-12-28T10:00:00Z');
const rep = (label, mut) => { const i = fixtureInput(); if (mut) MUTATIONS[mut](i); return buildReport(i, { label }); };
const good = (over = {}) => ({ before: rep('before'), after: rep('after'), testRestore: true, windowRef: WREF, shaSet: SHAS, now: NOW, ...over });
const refused = (over) => { const r = convert(good(over)); assert.equal(r.ok, false); assert.equal(r.record, null); return r; };
const reseal = (r) => { r.digest = createHash('sha256').update(canonical({ tables: r.tables, double_entry: r.double_entry })).digest('hex'); return r; };

test('equal harness output converts to a strict valid record', () => {
  const r = convert(good());
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.record.measured, { sum_diffs: 0, duplicate_idempotency_keys: 0, double_entry_diff: 0 });
  assert.deepEqual(validateRecord(r.record), []);
});
test('record fields: criterion 9, MEASURED, TEST, skipped 0, mockOnly false', () => {
  const { record } = convert(good());
  assert.equal(record.criterion, 9); assert.equal(record.kind, 'MEASURED'); assert.equal(record.environment, 'TEST');
  assert.equal(record.skipped, 0); assert.equal(record.mockOnly, false); assert.equal(record.expected, record.actual);
});
test('validity window is exactly 72 hours', () => {
  const { record } = convert(good());
  assert.equal(record.executedAtUtc, '2026-12-28T10:00:00Z'); assert.equal(record.validUntilUtc, '2026-12-31T10:00:00Z');
});
test('record passes the manifest row 9 cross-check', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
  const { record } = convert(good());
  assert.deepEqual(checkAgainstRow(record, manifest, NOW).errs.filter((e) => !/candidate head/.test(e)), []);
});
test('notes carry both digests and no row values', () => {
  const b = rep('before'); const a = rep('after');
  const { record } = convert(good({ before: b, after: a }));
  assert.ok(record.notes.includes(b.digest) && record.notes.includes(a.digest));
  assert.ok(!/pay_|clinic_|tx_/.test(JSON.stringify(record)));
});
test('runId is kept when valid and refused when not', () => {
  assert.equal(convert(good({ runId: 'b4-run_1' })).record.runId, 'b4-run_1');
  refused({ runId: 'bad id!' }); refused({ runId: 5 });
});
test('sum mismatch (changed intent amount) is refused with sum_diffs > 0', () => {
  const r = refused({ after: rep('after', 'change-intent-amount') });
  assert.ok(r.metrics.sum_diffs > 0);
});
test('changed fee, status, currency, tenant and deleted rows are refused', () => {
  for (const m of ['change-fee', 'change-intent-status', 'change-currency', 'move-tenant', 'delete-intent', 'delete-ledger-entry', 'delete-transaction']) {
    const r = refused({ after: rep('after', m) }); assert.ok(r.metrics.sum_diffs + r.metrics.double_entry_diff > 0, m);
  }
});
test('duplicate idempotency key in after is refused', () => {
  const r = refused({ after: rep('after', 'duplicate-idempotency-key') });
  assert.ok(r.metrics.duplicate_idempotency_keys > 0);
});
test('duplicate idempotency key in both before and after is refused even when equal', () => {
  const r = refused({ before: rep('before', 'duplicate-idempotency-key'), after: rep('after', 'duplicate-idempotency-key') });
  assert.equal(r.metrics.sum_diffs, 0); assert.ok(r.metrics.duplicate_idempotency_keys >= 2);
});
test('duplicate refund key is refused', () => {
  assert.ok(refused({ before: rep('before', 'duplicate-refund-key'), after: rep('after', 'duplicate-refund-key') }).metrics.duplicate_idempotency_keys > 0);
});
test('unbalanced double entry (flipped debit) is refused', () => {
  const r = refused({ before: rep('before', 'flip-debit-amount'), after: rep('after', 'flip-debit-amount') });
  assert.equal(r.metrics.sum_diffs, 0); assert.ok(r.metrics.double_entry_diff > 0);
});
test('orphan entry is refused as double entry difference', () => {
  assert.ok(refused({ before: rep('before', 'orphan-entry'), after: rep('after', 'orphan-entry') }).metrics.double_entry_diff > 0);
});
test('double entry changed only in after is refused', () => {
  assert.ok(refused({ after: rep('after', 'flip-debit-amount') }).metrics.double_entry_diff > 0);
});
test('missing LedgerTx/LedgerEntry (double entry unavailable) fails closed', () => {
  const i = fixtureInput(); delete i.LedgerEntry;
  const r = refused({ before: buildReport(i, { label: 'before' }), after: buildReport(i, { label: 'after' }) });
  assert.ok(r.errors.some((e) => /double entry was not measurable/.test(e)));
});
test('empty database (zero rows) is refused: never passes without real counts', () => {
  const i = fixtureInput(); for (const t of Object.values(i)) t.rows = [];
  const r = refused({ before: buildReport(i, { label: 'before' }), after: buildReport(i, { label: 'after' }) });
  assert.ok(r.errors.some((e) => /measured nothing/.test(e)));
});
test('all tables absent is refused', () => {
  const r = refused({ before: buildReport({}, { label: 'before' }), after: buildReport({}, { label: 'after' }) });
  assert.ok(r.errors.length > 0);
});
test('missing columns in a table are refused', () => {
  const i = fixtureInput(); i.PaymentIntent.columns = i.PaymentIntent.columns.filter((c) => c !== 'feeMinor');
  const r = refused({ before: buildReport(i, { label: 'before' }), after: buildReport(i, { label: 'after' }) });
  assert.ok(r.errors.some((e) => /missing columns/.test(e)));
});
test('a single absent money table is refused on either or both sides, never skipped', () => {
  for (const absent of TABLE_NAMES) {
    const i = fixtureInput(); delete i[absent];
    const b = buildReport(clone(i), { label: 'before' });
    const a = buildReport(clone(i), { label: 'after' });
    assert.equal(b.tables[absent].present, false, absent);
    assert.ok(reportMetrics(b).errors.some((e) => new RegExp(`${absent}.*absent|absent.*${absent}`).test(e)), `${absent}: reportMetrics must name the absent table`);
    for (const [side, before, after] of [['both', b, a], ['before', b, rep('after')], ['after', rep('before'), a]]) {
      const r = refused({ before, after });
      assert.ok(r.errors.some((e) => /absent/.test(e) && e.includes(absent)), `${absent} absent on ${side}: ${JSON.stringify(r.errors)}`);
    }
  }
});
test('two absent money tables including Refund are refused even when the remaining reports are equal', () => {
  const i = fixtureInput(); delete i.Refund; delete i.PaymentDispute;
  const r = refused({ before: buildReport(clone(i), { label: 'before' }), after: buildReport(clone(i), { label: 'after' }) });
  assert.ok(r.errors.some((e) => /absent/.test(e) && e.includes('Refund')) && r.errors.some((e) => /absent/.test(e) && e.includes('PaymentDispute')));
  // Only the ledger pair keeps rows and double entry measurable: still no record.
  const j = fixtureInput(); for (const k of Object.keys(j)) if (!['LedgerTx', 'LedgerEntry'].includes(k)) delete j[k];
  const sealed = refused({ before: buildReport(clone(j), { label: 'before' }), after: buildReport(clone(j), { label: 'after' }) });
  assert.equal(sealed.record, null);
});
test('an unknown table in both resealed reports is refused', () => {
  const b = rep('before'); b.tables.ExtraMoney = { present: true, count: 1, missing_columns: [], groups: [] }; reseal(b);
  const a = rep('after'); a.tables.ExtraMoney = { present: true, count: 1, missing_columns: [], groups: [] }; reseal(a);
  const r = refused({ before: b, after: a });
  assert.ok(r.errors.some((e) => /unknown table ExtraMoney/.test(e)), JSON.stringify(r.errors));
});
test('a present table without its idempotency block in both resealed reports is refused', () => {
  const b = rep('before'); delete b.tables.Refund.idempotency; reseal(b);
  const a = rep('after'); delete a.tables.Refund.idempotency; reseal(a);
  const r = refused({ before: b, after: a });
  assert.ok(r.errors.some((e) => /Refund.*idempotency|idempotency.*Refund/.test(e)), JSON.stringify(r.errors));
});
test('malformed inputs are refused: null, {}, array, string, undefined', () => {
  for (const v of [null, {}, [], 'x', undefined, 5]) { refused({ before: v }); refused({ after: v }); }
});
test('tampered report body (digest mismatch) is refused', () => {
  const a = rep('after'); a.tables.PaymentIntent.count += 1; refused({ after: a });
  const b = rep('before'); b.double_entry.unbalanced_groups = 0; b.double_entry.transactions += 1; refused({ before: b });
});
test('wrong tool name or bad digest is refused', () => {
  refused({ after: { ...rep('after'), tool: 'other' } }); refused({ after: { ...rep('after'), digest: 'abc' } });
});
test('swapped or wrong labels are refused', () => {
  refused({ before: rep('after'), after: rep('before') }); refused({ before: rep('unlabelled') }); refused({ after: rep('before') });
});
test('different tool versions are refused', () => {
  const a = rep('after'); a.version = 'other'; refused({ after: a });
});
test('without the explicit test-restore flag nothing is emitted', () => {
  refused({ testRestore: false }); refused({ testRestore: undefined }); refused({ testRestore: 'true' });
});
test('shaSet: missing, short, uppercase, extra repo are refused', () => {
  refused({ shaSet: undefined }); refused({ shaSet: { clinic: SHAS.clinic, marketplace: SHAS.marketplace } });
  refused({ shaSet: { ...SHAS, clinic: 'abc' } }); refused({ shaSet: { ...SHAS, clinic: 'A'.repeat(40) } }); refused({ shaSet: { ...SHAS, extra: 'd'.repeat(40) } });
});
test('invalid now is refused', () => { refused({ now: new Date('x') }); refused({ now: '2026-12-28' }); });
test('reportMetrics counts duplicates and imbalance from a report', () => {
  const m = reportMetrics(rep('after', 'duplicate-idempotency-key'));
  assert.deepEqual(m.errors, []); assert.ok(m.duplicateKeys > 0); assert.equal(m.doubleEntry, 0);
});
test('a refused result never contains a record, even with nonzero metrics', () => {
  const r = convert(good({ after: rep('after', 'change-fee') })); assert.equal(r.record, null); assert.equal(r.ok, false);
});
test('converter does not mutate its inputs', () => {
  const g = good(); const snap = clone(g); convert(g); assert.deepEqual(JSON.parse(JSON.stringify(g)), snap);
});

// ---- CLI
const dir = mkdtempSync(join(tmpdir(), 'c9ev-'));
const put = (n, v) => { const p = join(dir, n); writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v)); return p; };
const run = (args) => spawnSync(process.execPath, [SCRIPT, 'convert', ...args], { encoding: 'utf8' });
const base = (b, a) => ['--before', b, '--after', a, '--test-restore', '--window-ref', WREF, '--now', '2026-12-28T10:00:00Z', ...Object.entries(SHAS).flatMap(([k, v]) => ['--sha', `${k}=${v}`])];
test('CLI: equal reports write a 0600 record, exit 0, never print MET', () => {
  const b = put('b1.json', rep('before')); const a = put('a1.json', rep('after')); const out = join(dir, 'rec1.json');
  const r = run([...base(b, a), '--out', out]);
  assert.equal(r.status, 0, r.stderr); assert.deepEqual(validateRecord(JSON.parse(readFileSync(out, 'utf8'))), []);
  assert.equal(statSync(out).mode & 0o777, 0o600); assert.ok(!/\bMET\b(?! )/.test(r.stdout.replace('not marked MET', '')));
  assert.equal(run([...base(b, a), '--out', out]).status, 2); // never overwrites
});
test('CLI: differences exit 1 and write nothing', () => {
  const b = put('b2.json', rep('before')); const a = put('a2.json', rep('after', 'change-fee')); const out = join(dir, 'rec2.json');
  const r = run([...base(b, a), '--out', out]); assert.equal(r.status, 1); assert.equal(existsSync(out), false);
});
test('CLI: missing flag, bad file, bad JSON, bad option exit 2', () => {
  const b = put('b3.json', rep('before')); const a = put('a3.json', rep('after'));
  assert.equal(run(base(b, a).filter((x) => x !== '--test-restore')).status, 2);
  assert.equal(run(base(b, join(dir, 'nope.json'))).status, 2);
  assert.equal(run(base(b, put('bad.json', '{not json'))).status, 2);
  assert.equal(run([...base(b, a), '--bogus']).status, 2);
  assert.equal(run([...base(b, a), '--sha', 'clinic=' + 'd'.repeat(40)]).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, 'other'], { encoding: 'utf8' }).status, 2);
});

test('windowRef is required, recorded in notes, and path-like or empty refs are rejected', () => {
  refused({ windowRef: undefined }); refused({ windowRef: '' }); refused({ windowRef: '../20261228T0945Z-x.md' });
  refused({ windowRef: '_docs/agent-mailbox/20261228T0945Z-x.md' }); refused({ windowRef: '20261228T0945Z-a\\b.md' });
  refused({ windowRef: 'not-a-mailbox-file.md' }); refused({ windowRef: 42 }); refused({ windowRef: WREF + '\n' });
  assert.ok(convert(good()).record.notes.includes(WREF));
});
test('CLI: missing --window-ref exits 2, ref recorded, traversal rejected, repeated --before/--after rejected', () => {
  const b = put('bw.json', rep('before')); const a = put('aw.json', rep('after'));
  const noRef = base(b, a); const i = noRef.indexOf('--window-ref'); noRef.splice(i, 2);
  assert.equal(run(noRef).status, 2);
  const ok = run(base(b, a)); assert.equal(ok.status, 0, ok.stderr); assert.ok(JSON.parse(ok.stdout).notes.includes(WREF));
  const bad = base(b, a); bad[bad.indexOf('--window-ref') + 1] = '../x.md'; assert.equal(run(bad).status, 2);
  assert.equal(run([...base(b, a), '--before', b]).status, 2);
  assert.equal(run([...base(b, a), '--after', a]).status, 2);
});
