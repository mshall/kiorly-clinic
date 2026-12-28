#!/usr/bin/env node
// AH-C2 criterion 9: payment ledger baseline tool (task T9-a of the W715 ranking).
// Produces a counts-and-sums baseline of the 14 money tables, so a "before" and an "after" run (restored copy,
// Phase B copy, switch) can be compared byte for byte. Read-only. No row value, no id, no name, no amount of a single
// row ever reaches the output: only counts, sums by (currency, status, tenant bucket), the double-entry difference per
// transaction group, duplicate idempotency keys, and one SHA-256 of the canonical output.
//
// LIMITS: scratch-size databases only (psql output is capped at 256 MiB, the shared scratch-db-guard cap; beyond it the run FAILS with exit 2, it never truncates;
// larger copies need a server-side aggregation follow-up with GROUP BY).
// Only schema `public` is read (a table in another schema is reported absent). Run on a quiesced scratch copy: all tables are read in ONE read-only
// REPEATABLE READ transaction, so the snapshot is consistent, but concurrent writers would still make before and after differ.
//
// Honest status: BUILT and FIXTURE_TESTED on synthetic rows. A run against a scratch PostgreSQL is a separate step
// (`snapshot --url-env NAME`); a run on TEST or LIVE is NOT_RUN here and never marks criterion 9 MET.
//
// Usage:
//   node scripts/separation/payment-ledger-baseline.mjs selftest                          fixture run with 8 mutations (exit 0 only when every expectation holds)
//   node scripts/separation/payment-ledger-baseline.mjs snapshot --url-env NAME [--out f] [--exclude-tenants-file f] read-only snapshot of a LOCAL scratch database (host must be localhost, 127.0.0.1 or ::1); R9.1/R9.2 optional tenant exclusion
//   node scripts/separation/payment-ledger-baseline.mjs compare before.json after.json    exit 0 equal digest, 1 differences, 2 usage or unreadable input
import { createHash } from 'node:crypto';
import { chmodSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runReadOnlyPsql } from './scratch-db-guard.mjs';
import { loadTenantExclusionFile, EXCLUSION_METHOD } from './identity-consent-db-snapshot.mjs';

export const TOOL_VERSION = '1.0.0-t9a';

/** The 14 guarded money tables (migration 20271225900001). `sums` are integer minor-unit columns; absent columns are reported, not guessed. */
export const MONEY_TABLES = Object.freeze({
  PaymentIntent: { sums: ['amountMinor', 'refundedMinor', 'feeMinor', 'rewardMinor'], status: 'status', currency: 'currency', tenant: 'clinicId', idem: null },
  PaymentAttempt: { sums: ['amountMinor'], status: 'status', currency: 'currency', tenant: null, idem: null },
  PaymentDispute: { sums: ['amountMinor'], status: 'status', currency: 'currency', tenant: null, idem: null },
  PaymentMethodToken: { sums: [], status: 'status', currency: null, tenant: null, idem: null },
  Refund: { sums: ['amountMinor'], status: 'status', currency: null, tenant: null, idem: 'idempotencyKey' },
  Payout: { sums: ['amountMinor', 'commissionDeductedMinor'], status: 'status', currency: 'currency', tenant: 'clinicId', idem: null },
  LedgerTx: { sums: [], status: 'kind', currency: null, tenant: 'clinicId', idem: 'idempotencyKey' },
  LedgerEntry: { sums: ['debitMinor', 'creditMinor'], status: null, currency: 'currency', tenant: null, idem: null },
  PayLink: { sums: [], status: 'status', currency: 'currency', tenant: 'clinicId', idem: null },
  PayLinkIssue: { sums: [], status: 'status', currency: null, tenant: null, idem: null },
  PayRoutingDecision: { sums: [], status: null, currency: null, tenant: null, idem: null },
  PayWebhookInbox: { sums: [], status: 'status', currency: null, tenant: null, idem: null },
  PspSettlementFile: { sums: [], status: 'status', currency: null, tenant: null, idem: null },
  PspSettlementLine: { sums: ['amountMinor', 'feeMinor'], status: 'kind', currency: 'currency', tenant: null, idem: null },
});
export const TABLE_NAMES = Object.freeze(Object.keys(MONEY_TABLES));

const sha256hex = (s) => createHash('sha256').update(s).digest('hex');
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Canonical JSON: sorted keys, no whitespace, so the digest does not depend on key order. */
export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}

/** Tenant ids are never printed: only a short salted-free digest bucket, stable across before and after. */
export const tenantBucket = (v) => (v === null || v === undefined ? 't:none' : `t:${sha256hex(`tenant\u0000${v}`).slice(0, 8)}`);

/** Never put the offending value in the error: it may be an amount. */
const big = (v) => {
  if (v === null || v === undefined || v === '') return 0n;
  if (typeof v === 'bigint') return v;
  if ((typeof v === 'number' && Number.isSafeInteger(v)) || (typeof v === 'string' && /^-?\d+$/.test(v))) return BigInt(v);
  throw new Error('non-integer or unsafe amount value in a money column');
};

/**
 * Pure aggregator over in-memory rows (used by the fixture path; the SQL path produces the same shape).
 * input: { [table]: { columns: string[], rows: object[] } | undefined }  (undefined = table absent)
 */
export function aggregate(input) {
  const tables = {};
  for (const name of TABLE_NAMES) {
    const spec = MONEY_TABLES[name];
    const t = input[name];
    if (!t) { tables[name] = { present: false }; continue; }
    const cols = new Set(t.columns);
    const has = (c) => c && cols.has(c);
    const missing = [spec.status, spec.currency, spec.tenant, spec.idem, ...spec.sums].filter((c) => c && !cols.has(c)).sort();
    const groups = new Map();
    const idemSeen = new Map();
    let idemNull = 0;
    for (const r of t.rows) {
      const key = canonical({
        s: has(spec.status) ? (r[spec.status] ?? null) : null,
        c: has(spec.currency) ? (r[spec.currency] ?? null) : null,
        t: has(spec.tenant) ? tenantBucket(r[spec.tenant]) : null,
      });
      let g = groups.get(key);
      if (!g) { g = { key: JSON.parse(key), count: 0, sums: Object.fromEntries(spec.sums.filter(has).map((c) => [c, 0n])) }; groups.set(key, g); }
      g.count++;
      for (const c of Object.keys(g.sums)) g.sums[c] += big(r[c]);
      if (has(spec.idem)) {
        const k = r[spec.idem];
        if (k === null || k === undefined) idemNull++; else idemSeen.set(k, (idemSeen.get(k) ?? 0) + 1);
      }
    }
    const list = [...groups.values()].map((g) => ({
      status: g.key.s, currency: g.key.c, tenant: g.key.t, count: g.count,
      sums: Object.fromEntries(Object.entries(g.sums).map(([c, v]) => [c, v.toString()])),
    })).sort((a, b) => cmp(canonical(a), canonical(b)));
    const out = { present: true, count: t.rows.length, missing_columns: missing, groups: list };
    if (has(spec.idem)) {
      out.idempotency = { column: spec.idem, null_keys: idemNull, duplicate_keys: [...idemSeen.values()].filter((n) => n > 1).length, rows_minus_distinct: t.rows.length - idemNull - idemSeen.size };
    }
    tables[name] = out;
  }
  return { tables, double_entry: doubleEntry(input.LedgerTx, input.LedgerEntry) };
}

/** Per transaction group: debit minus credit must be 0. Output is counts and net sums only. */
export function doubleEntry(tx, entry) {
  if (!tx || !entry) return { available: false };
  const txIds = new Set(tx.rows.map((r) => r.id));
  const byTx = new Map();
  let orphanEntries = 0;
  for (const e of entry.rows) {
    if (!txIds.has(e.txId)) { orphanEntries++; continue; }
    const k = `${e.txId}\u0000${e.currency ?? ''}`;
    byTx.set(k, (byTx.get(k) ?? 0n) + big(e.debitMinor) - big(e.creditMinor));
  }
  const withEntries = new Set([...byTx.keys()].map((k) => k.split('\u0000')[0]));
  const net = {};
  let unbalanced = 0;
  for (const [k, v] of byTx) {
    if (v !== 0n) { unbalanced++; const cur = k.split('\u0000')[1]; net[cur] = ((net[cur] ?? 0n) + v); }
  }
  return {
    available: true,
    transactions: tx.rows.length,
    transactions_without_entries: tx.rows.filter((r) => !withEntries.has(r.id)).length,
    entries_without_transaction: orphanEntries,
    unbalanced_groups: unbalanced,
    net_difference_by_currency: Object.fromEntries(Object.keys(net).sort().map((c) => [c, net[c].toString()])),
  };
}

const EXCLUSION_PROOF_KEYS = ['method', 'scopeFileSha256', 'excludedRows', 'keptRowsLinkedToExcluded', 'rowDeltas', 'tables'].sort();
const DIRECT_PARENT_TABLES = ['PaymentIntent', 'LedgerTx'];

/**
 * Q-502 (R9.1) in-memory tenant exclusion on parsed snapshot rows — tenant ids are NEVER interpolated into SQL and never echoed.
 * Filters declared `MONEY_TABLES[name].tenant` (clinicId on PaymentIntent, Payout, LedgerTx, PayLink), plus rows linked to an excluded
 * parent row: `Refund.paymentId` -> excluded `PaymentIntent.id` and `LedgerEntry.txId` -> excluded `LedgerTx.id` so the kept double-entry
 * set has no filter-induced orphan journal lines. Returns fresh `{ columns, rows }` arrays and never mutates `input`.
 */
export function applyTenantExclusion(input, tenantIds) {
  if (!Array.isArray(tenantIds) || tenantIds.length === 0 || tenantIds.some((t) => typeof t !== 'string' || t.length === 0)) {
    throw new Error('tenant exclusion needs a non-empty array of tenant id strings');
  }
  const tenantSet = new Set(tenantIds);
  const kept = {};
  for (const name of TABLE_NAMES) {
    const t = input[name];
    if (!t) { kept[name] = undefined; continue; }
    const spec = MONEY_TABLES[name];
    const hasTenant = Boolean(spec.tenant) && t.columns.includes(spec.tenant);
    const rows = hasTenant ? t.rows.filter((r) => !tenantSet.has(r[spec.tenant])) : [...t.rows];
    kept[name] = { columns: [...t.columns], rows };
  }
  const excludedPayIds = new Set((input.PaymentIntent?.rows ?? []).filter((r) => !kept.PaymentIntent?.rows.includes(r)).map((r) => r.id));
  const excludedTxIds = new Set((input.LedgerTx?.rows ?? []).filter((r) => !kept.LedgerTx?.rows.includes(r)).map((r) => r.id));
  if (kept.Refund) kept.Refund = { columns: kept.Refund.columns, rows: kept.Refund.rows.filter((r) => r.paymentId === undefined || r.paymentId === null || !excludedPayIds.has(r.paymentId)) };
  if (kept.LedgerEntry) kept.LedgerEntry = { columns: kept.LedgerEntry.columns, rows: kept.LedgerEntry.rows.filter((r) => r.txId === undefined || r.txId === null || !excludedTxIds.has(r.txId)) };
  return { kept };
}

const rowHash = (r) => sha256hex(canonical(r));

/** Multiset difference all minus kept -> list of excluded rows (order-independent, handles duplicate content and cloned row objects). Throws if kept is not a subset of all. */
function excludedRowsOf(allRows, keptRows) {
  const counts = new Map();
  for (const r of keptRows) { const h = rowHash(r); counts.set(h, (counts.get(h) ?? 0) + 1); }
  const out = [];
  for (const r of allRows) {
    const h = rowHash(r);
    const c = counts.get(h) ?? 0;
    if (c > 0) counts.set(h, c - 1);
    else out.push(r);
  }
  for (const c of counts.values()) if (c !== 0) throw new Error('tenant exclusion post-check failed: kept set is not a subset of source rows');
  return out;
}

const digestExcluded = (rows) => sha256hex(rows.map(rowHash).sort(cmp).join(''));

/**
 * R9.2 proof over input-shaped { [table]: { columns, rows } | undefined } objects: only scope-file sha256, numeric counts/deltas and
 * per-table digests of the excluded set — never ids, names, tenant buckets or scope path. Post-check refuses keptRowsLinkedToExcluded != 0
 * (kept Refund/LedgerEntry pointing at an excluded parent id) and refuses a void exclusion that removed 0 rows.
 */
export function buildExclusionProof(allInput, keptInput, scopeFileSha256) {
  if (typeof scopeFileSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(scopeFileSha256)) throw new Error('tenant exclusion proof needs the private scope file sha256');
  const tables = {};
  const rowDeltas = {};
  let excludedRows = 0;
  for (const name of TABLE_NAMES) {
    const t = allInput[name];
    if (!t) continue;
    const keptRows = keptInput[name]?.rows ?? [];
    const ex = excludedRowsOf(t.rows, keptRows);
    const excludedCount = ex.length;
    tables[name] = { excludedCount, excludedDigest: digestExcluded(ex) };
    rowDeltas[name] = keptRows.length - t.rows.length;
    excludedRows += excludedCount;
  }
  if (excludedRows === 0) throw new Error('tenant exclusion proof is void: the filter removed 0 rows');

  const keptIds = (name) => new Set((keptInput[name]?.rows ?? []).map((r) => r.id));
  const excludedParentIds = (name) => {
    const kIds = keptIds(name);
    return new Set((allInput[name]?.rows ?? []).filter((r) => !kIds.has(r.id)).map((r) => r.id));
  };
  const exPay = excludedParentIds('PaymentIntent');
  const exTx = excludedParentIds('LedgerTx');
  let keptLinked = 0;
  for (const r of (keptInput.Refund?.rows ?? [])) if (r.paymentId !== undefined && r.paymentId !== null && exPay.has(r.paymentId)) keptLinked++;
  for (const r of (keptInput.LedgerEntry?.rows ?? [])) if (r.txId !== undefined && r.txId !== null && exTx.has(r.txId)) keptLinked++;
  if (keptLinked !== 0) throw new Error(`tenant exclusion post-check failed: keptRowsLinkedToExcluded=${keptLinked}`);

  return { method: EXCLUSION_METHOD, scopeFileSha256, excludedRows, keptRowsLinkedToExcluded: keptLinked, rowDeltas, tables };
}

/** Strict shape check of the exclusion proof: exact keys (no room for tenantIds/paths), hex sha/digests, integer counts/deltas consistent, non-void. */
export function validateExclusionProof(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  let keys;
  try { keys = Object.keys(x); } catch { return false; }
  if (keys.length !== EXCLUSION_PROOF_KEYS.length || keys.some((k) => !EXCLUSION_PROOF_KEYS.includes(k))) return false;
  if (x.method !== EXCLUSION_METHOD) return false;
  if (typeof x.scopeFileSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(x.scopeFileSha256)) return false;
  if (!Number.isSafeInteger(x.excludedRows) || x.excludedRows <= 0) return false;
  if (x.keptRowsLinkedToExcluded !== 0) return false;
  if (!x.tables || typeof x.tables !== 'object' || Array.isArray(x.tables) || !x.rowDeltas || typeof x.rowDeltas !== 'object' || Array.isArray(x.rowDeltas)) return false;
  const tk = Object.keys(x.tables), rk = Object.keys(x.rowDeltas);
  if (tk.length !== rk.length || tk.some((n) => !TABLE_NAMES.includes(n) || !rk.includes(n))) return false;
  let sum = 0;
  for (const n of tk) {
    const e = x.tables[n];
    if (!e || typeof e !== 'object' || Array.isArray(e)) return false;
    const ek = Object.keys(e);
    if (ek.length !== 2 || !ek.includes('excludedCount') || !ek.includes('excludedDigest')) return false;
    if (!Number.isSafeInteger(e.excludedCount) || e.excludedCount < 0) return false;
    if (typeof e.excludedDigest !== 'string' || !/^[0-9a-f]{64}$/.test(e.excludedDigest)) return false;
    if (!Number.isSafeInteger(x.rowDeltas[n]) || x.rowDeltas[n] > 0 || x.rowDeltas[n] !== -e.excludedCount) return false;
    sum += e.excludedCount;
  }
  return sum === x.excludedRows;
}

/** True when two reports are directly comparable for tenant exclusion: both omit exclusion, or both carry the same method and scope-file sha256. */
export function sameExclusionScope(a, b) {
  const ea = a?.exclusion, eb = b?.exclusion;
  if (ea === undefined && eb === undefined) return true;
  if (ea === undefined || eb === undefined || !ea || !eb) return false;
  return ea.method === eb.method && ea.scopeFileSha256 === eb.scopeFileSha256;
}

const bodyDigest = (body, exclusion) => sha256hex(canonical(exclusion === undefined ? { tables: body.tables, double_entry: body.double_entry } : { tables: body.tables, double_entry: body.double_entry, exclusion }));

export function buildReport(input, { label = 'unlabelled', tenantExclusion = undefined } = {}) {
  if (tenantExclusion === undefined) {
    const body = aggregate(input);
    const digest = bodyDigest(body, undefined);
    return { tool: 'payment-ledger-baseline', version: TOOL_VERSION, label, evidence: 'SNAPSHOT_COUNTS_AND_SUMS_ONLY', digest, ...body };
  }
  if (!tenantExclusion || typeof tenantExclusion !== 'object' || typeof tenantExclusion.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(tenantExclusion.sha256) || !Array.isArray(tenantExclusion.tenantIds)) {
    throw new Error('tenantExclusion option needs { tenantIds, sha256 } from the private scope file');
  }
  const { kept } = applyTenantExclusion(input, tenantExclusion.tenantIds);
  const proof = buildExclusionProof(input, kept, tenantExclusion.sha256);
  const body = aggregate(kept);
  const digest = bodyDigest(body, proof);
  return { tool: 'payment-ledger-baseline', version: TOOL_VERSION, label, evidence: 'SNAPSHOT_COUNTS_AND_SUMS_ONLY', digest, ...body, exclusion: proof };
}

/** Differences between two reports as a list of short paths; empty list means equal. Never prints values of single rows (there are none). */
export function diffReports(a, b) {
  const out = [];
  const walk = (x, y, path) => {
    if (canonical(x) === canonical(y)) return;
    if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) {
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], `${path}.${k}`);
    } else out.push(path);
  };
  walk(a.tables, b.tables, 'tables');
  walk(a.double_entry, b.double_entry, 'double_entry');
  return out.sort();
}

// ---------------------------------------------------------------- fixture and mutations
export function fixtureInput() {
  const mk = (columns, rows) => ({ columns, rows });
  const intents = [];
  for (let i = 0; i < 12; i++) intents.push({ id: `pay_${i}`, clinicId: `clinic_${i % 3}`, amountMinor: 10000 + i * 250, refundedMinor: i % 4 === 0 ? 1000 : 0, feeMinor: 150, rewardMinor: 0, currency: i % 5 === 0 ? 'USD' : 'EGP', status: ['CAPTURED', 'CREATED', 'REFUNDED'][i % 3] });
  const tx = [], entries = [], refunds = [];
  for (let i = 0; i < 12; i++) {
    tx.push({ id: `tx_${i}`, idempotencyKey: `idem_${i}`, kind: i % 2 ? 'CAPTURE' : 'REFUND', clinicId: `clinic_${i % 3}` });
    const amt = 10000 + i * 250;
    entries.push({ id: `e_${i}_d`, txId: `tx_${i}`, account: 'psp', debitMinor: amt, creditMinor: 0, currency: i % 5 === 0 ? 'USD' : 'EGP' });
    entries.push({ id: `e_${i}_c`, txId: `tx_${i}`, account: 'clinic', debitMinor: 0, creditMinor: amt, currency: i % 5 === 0 ? 'USD' : 'EGP' });
  }
  for (let i = 0; i < 3; i++) refunds.push({ id: `rf_${i}`, paymentId: `pay_${i}`, amountMinor: 1000, status: 'SETTLED', idempotencyKey: `rfidem_${i}` });
  const input = {};
  for (const n of TABLE_NAMES) input[n] = mk(MONEY_TABLES[n].sums.concat(['id', MONEY_TABLES[n].status, MONEY_TABLES[n].currency, MONEY_TABLES[n].tenant, MONEY_TABLES[n].idem].filter(Boolean)), []);
  input.PaymentIntent.rows = intents;
  input.LedgerTx.rows = tx;
  input.LedgerEntry.columns = [...input.LedgerEntry.columns, 'txId', 'account'];
  input.LedgerEntry.rows = entries;
  input.Refund.rows = refunds;
  return input;
}

const clone = (v) => JSON.parse(JSON.stringify(v));
export const MUTATIONS = Object.freeze({
  'delete-ledger-entry': (i) => { i.LedgerEntry.rows.pop(); },
  'flip-debit-amount': (i) => { i.LedgerEntry.rows[0].debitMinor += 1; },
  'duplicate-idempotency-key': (i) => { i.LedgerTx.rows[1].idempotencyKey = i.LedgerTx.rows[0].idempotencyKey; },
  'change-intent-amount': (i) => { i.PaymentIntent.rows[2].amountMinor += 1; },
  'change-intent-status': (i) => { i.PaymentIntent.rows[0].status = 'FAILED'; },
  'change-currency': (i) => { i.PaymentIntent.rows[1].currency = 'USD'; },
  'move-tenant': (i) => { i.PaymentIntent.rows[0].clinicId = 'clinic_other'; },
  'delete-transaction': (i) => { i.LedgerTx.rows.pop(); },
  'duplicate-refund-key': (i) => { i.Refund.rows[1].idempotencyKey = i.Refund.rows[0].idempotencyKey; },
  'change-fee': (i) => { i.PaymentIntent.rows[3].feeMinor += 1; },
  'delete-intent': (i) => { i.PaymentIntent.rows.pop(); },
  'orphan-entry': (i) => { i.LedgerEntry.rows[0].txId = 'tx_missing'; },
  'null-idempotency-key': (i) => { i.LedgerTx.rows[0].idempotencyKey = null; },
});

export function selftest() {
  const results = [];
  const base = fixtureInput();
  const r0 = buildReport(clone(base), { label: 'before' });
  const r1 = buildReport(clone(base), { label: 'after' });
  results.push({ name: 'identical input gives equal digest and no differences', ok: r0.digest === r1.digest && diffReports(r0, r1).length === 0 });
  results.push({ name: 'fixture is balanced and has no duplicate idempotency key', ok: r0.double_entry.unbalanced_groups === 0 && r0.tables.LedgerTx.idempotency.duplicate_keys === 0 && r0.tables.Refund.idempotency.rows_minus_distinct === 0 });
  results.push({ name: 'output contains no row id and no raw tenant id', ok: !/pay_\d|tx_\d|clinic_\d/.test(JSON.stringify(r0)) });
  results.push({ name: 'key order of input rows does not change the digest', ok: buildReport({ ...clone(base), PaymentIntent: { columns: base.PaymentIntent.columns, rows: [...clone(base.PaymentIntent.rows)].reverse() } }).digest === r0.digest });
  for (const [name, fn] of Object.entries(MUTATIONS)) {
    const m = clone(base); fn(m);
    const rm = buildReport(m);
    results.push({ name: `mutation ${name} changes the digest and reports a difference`, ok: rm.digest !== r0.digest && diffReports(r0, rm).length > 0 });
  }
  const good = buildReport(clone(base));
  const tampered = clone(good); tampered.tables.PaymentIntent.count += 1;
  results.push({ name: 'validateReport accepts a real report and refuses {}, null, wrong tool, bad digest and a hand-edited body',
    ok: validateReport(good) && !validateReport({}) && !validateReport(null) && !validateReport({ ...good, tool: 'x' }) && !validateReport({ ...good, digest: 'abc' }) && !validateReport(tampered) });
  results.push({ name: 'the local-only guard refuses query parameters, wrong scheme and remote hosts',
    ok: ['postgres://u@localhost/x?host=db.example.com', 'postgres://u@localhost/x?hostaddr=192.0.2.1', 'postgres://u@localhost/x?service=s', 'postgres://u@localhost/x?options=-c%20x=y', 'http://localhost/x', 'postgres://u@db.example.com/x'].every((u) => { try { assertLocalUrl(u); return false; } catch { return true; } }) });
  const absent = clone(base); absent.Payout = undefined;
  const ra = buildReport(absent);
  results.push({ name: 'an absent table is reported absent, not as empty', ok: ra.tables.Payout.present === false && diffReports(r0, ra).some((p) => p.startsWith('tables.Payout')) });
  {
    const exIn = clone(base);
    exIn.PaymentIntent.rows.push({ ...exIn.PaymentIntent.rows[0], id: 'pay_canary_excl', clinicId: 'clinic_excl_probe' });
    const exRep = buildReport(exIn, { tenantExclusion: { tenantIds: ['clinic_excl_probe'], sha256: 'a'.repeat(64) } });
    const voidRefused = (() => { try { buildReport(exIn, { tenantExclusion: { tenantIds: ['clinic_missing_probe'], sha256: 'a'.repeat(64) } }); return false; } catch { return true; } })();
    results.push({ name: 'tenant exclusion removes the probe rows with 0 kept links and refuses a 0-row void exclusion without echoing ids',
      ok: exRep.exclusion.excludedRows > 0 && exRep.exclusion.keptRowsLinkedToExcluded === 0 && validateReport(exRep) && !JSON.stringify(exRep).includes('clinic_excl_probe') && voidRefused });
  }
  return { ok: results.every((r) => r.ok), results };
}

// ---------------------------------------------------------------- scratch snapshot through psql (read only, local hosts only)
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];
/** Local scratch only: postgres(ql) scheme, local host, NO query string at all (host, hostaddr, service, options, sslmode... are all refused). Returns the parts. */
export function assertLocalUrl(url) {
  if (typeof url !== 'string' || url.includes('?') || url.includes('#')) throw new Error('refused: the database URL must have no query parameters');
  let u;
  try { u = new URL(url); } catch { throw new Error('database URL is not parseable'); }
  if (u.protocol !== 'postgres:' && u.protocol !== 'postgresql:') throw new Error('refused: scheme must be postgres or postgresql');
  if (u.search || u.hash) throw new Error('refused: the database URL must have no query parameters');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!LOCAL_HOSTS.includes(host)) throw new Error('refused: snapshot runs only against a local scratch database (localhost, 127.0.0.1, ::1)');
  return { host, port: u.port || '5432', database: decodeURIComponent(u.pathname.replace(/^\//, '')) || 'postgres', user: decodeURIComponent(u.username), password: decodeURIComponent(u.password) };
}

/** Environment for psql: nothing inherited that starts with PG (PGHOST, PGHOSTADDR, PGSERVICE, PGOPTIONS, PGPASSFILE...). Credentials come only from the parsed URL. */
export function cleanPsqlEnv(parts, base = process.env) {
  const env = {};
  for (const [k, v] of Object.entries(base)) if (!/^PG/i.test(k) && ['PATH', 'HOME', 'LANG', 'LC_ALL', 'TMPDIR'].includes(k)) env[k] = v;
  env.PGHOST = parts.host; env.PGPORT = parts.port; env.PGDATABASE = parts.database;
  if (parts.user) env.PGUSER = parts.user;
  if (parts.password) env.PGPASSWORD = parts.password;
  return env;
}

/** One psql session, one explicit READ ONLY REPEATABLE READ transaction for every table (server-side enforcement). */
export function buildStatements() {
  const lines = [];
  for (const name of TABLE_NAMES) {
    const spec = MONEY_TABLES[name];
    const keys = [...new Set(['id', 'txId', 'account', 'paymentId', spec.status, spec.currency, spec.tenant, spec.idem, ...spec.sums].filter(Boolean))].map((k) => `'${k}'`).join(',');
    lines.push(`SELECT 'C|${name}|' || coalesce((SELECT json_agg(column_name ORDER BY column_name) FROM information_schema.columns WHERE table_schema='public' AND table_name='${name}'),'[]')::text;`);
    // sums and every other column are selected as text (jsonb_each_text), so no value above 2^53 is rounded by JSON.parse
    lines.push(`SELECT format($q$SELECT 'R|%1$s|' || coalesce(json_agg(r),'[]')::text FROM (SELECT (SELECT json_object_agg(key, value) FROM jsonb_each_text(to_jsonb(t)) WHERE key IN (${keys})) AS r FROM public.%2$I t) q$q$, '${name}', '${name}') WHERE to_regclass('public."${name}"') IS NOT NULL \\gexec`);
  }
  return lines;
}
export const buildScript = () => ['BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;', ...buildStatements(), 'COMMIT;'].join('\n');

export function snapshotFromDatabase(url, label, opts = {}) {
  assertLocalUrl(url);
  // shared guard: local host only, clean env, one READ ONLY transaction; an output above the cap throws (never a truncated snapshot)
  const out = runReadOnlyPsql(url, buildStatements(), opts);
  const cols = {}, rows = {};
  for (const line of out.split('\n')) {
    const m = /^([CR])\|([A-Za-z]+)\|(.*)$/.exec(line);
    if (!m || !TABLE_NAMES.includes(m[2])) continue;
    try { (m[1] === 'C' ? cols : rows)[m[2]] = JSON.parse(m[3]); } catch { throw new Error('unparseable psql output'); }
  }
  const input = {};
  for (const name of TABLE_NAMES) input[name] = cols[name] && cols[name].length ? { columns: cols[name], rows: (rows[name] ?? []).map((r) => r ?? {}) } : undefined;
  return buildReport(input, { label, tenantExclusion: opts.tenantExclusion });
}

/** Strict report check used by compare: tool name, 64-hex digest, object tables, digest recomputed from the body. */
export function validateReport(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
  if (r.tool !== 'payment-ledger-baseline') return false;
  if (typeof r.digest !== 'string' || !/^[0-9a-f]{64}$/.test(r.digest)) return false;
  if (!r.tables || typeof r.tables !== 'object' || Array.isArray(r.tables)) return false;
  if (!r.double_entry || typeof r.double_entry !== 'object' || Array.isArray(r.double_entry)) return false;
  if (r.exclusion !== undefined && !validateExclusionProof(r.exclusion)) return false;
  return bodyDigest(r, r.exclusion) === r.digest;
}

// ---------------------------------------------------------------- CLI
function main(argv) {
  const [cmd, ...rest] = argv;
  const arg = (n) => { const i = rest.indexOf(n); return i >= 0 ? rest[i + 1] : undefined; };
  if (cmd === 'selftest') {
    const r = selftest();
    for (const x of r.results) console.log(`${x.ok ? 'PASS' : 'FAIL'} ${x.name}`);
    console.log(`evidence: FIXTURE_TESTED (synthetic rows); scratch database run NOT_RUN; criterion 9 not marked MET`);
    return r.ok ? 0 : 1;
  }
  if (cmd === 'snapshot') {
    const envName = arg('--url-env');
    if (!envName || !process.env[envName]) { console.error('usage: snapshot --url-env NAME [--label L] [--out file] [--exclude-tenants-file F]  (NAME must be an environment variable holding a local scratch URL)'); return 2; }
    const outFile = arg('--out');
    if (outFile !== undefined && (!outFile || outFile.startsWith('-'))) { console.error('--out needs a file path'); return 2; }
    const ef = arg('--exclude-tenants-file');
    if (rest.includes('--exclude-tenants-file') && (!ef || ef.startsWith('-'))) { console.error('--exclude-tenants-file needs a private file path outside every repository'); return 2; }
    let tenantExclusion;
    if (ef) {
      // R9.1 validated and loaded BEFORE any psql call: file outside every repo, sha256 of raw bytes; error text never contains path or tenant ids
      try { tenantExclusion = loadTenantExclusionFile(ef); } catch (e) { console.error(String(e.message)); return 2; }
    }
    let rep;
    try { rep = snapshotFromDatabase(process.env[envName], arg('--label') ?? 'snapshot', { tenantExclusion }); } catch (e) { console.error(String(e.message).replace(/postgres(ql)?:\/\/\S+/g, '<url>')); return 2; }
    const text = `${JSON.stringify(rep, null, 2)}\n`;
    if (outFile) { writeFileSync(outFile, text, { mode: 0o600 }); chmodSync(outFile, 0o600); } else process.stdout.write(text);
    return 0;
  }
  if (cmd === 'compare') {
    if (rest.length < 2) { console.error('usage: compare before.json after.json'); return 2; }
    let a, b;
    try { a = JSON.parse(readFileSync(rest[0], 'utf8')); b = JSON.parse(readFileSync(rest[1], 'utf8')); } catch { console.error('unreadable input'); return 2; }
    if (!validateReport(a) || !validateReport(b)) { console.error('invalid or tampered report (tool, digest, tables or digest recomputation)'); return 2; }
    if (a.version !== b.version) { console.error('reports come from different tool versions'); return 2; }
    if (!sameExclusionScope(a, b)) { console.error('reports use different tenant exclusion scopes (both omit or share the same scope file sha256)'); return 2; }
    const d = diffReports(a, b);
    console.log(JSON.stringify({ equal: d.length === 0 && a.digest === b.digest, before_digest: a.digest, after_digest: b.digest, differences: d }, null, 2));
    return d.length === 0 && a.digest === b.digest ? 0 : 1;
  }
  console.error('usage: selftest | snapshot --url-env NAME [--exclude-tenants-file F] | compare before.json after.json');
  return 2;
}

// realpath both sides so symlink invocation still runs main() (never a silent exit 0 with no report); unresolved paths fall back to false
function isDirectRun() {
  if (!process.argv[1]) return false;
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]); } catch { return false; }
}
if (isDirectRun()) { process.exitCode = main(process.argv.slice(2)); } // exitCode, not exit(): lets a piped stdout drain
