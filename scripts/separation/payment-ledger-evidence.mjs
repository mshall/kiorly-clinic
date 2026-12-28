#!/usr/bin/env node
// AH-C2 criterion 9: converts the payment-ledger-baseline harness output (a before and an after report) into a strict
// `ah-c2-evidence-record/1` record with measured { sum_diffs, duplicate_idempotency_keys, double_entry_diff }.
// Pure, offline: no network, no database, no spawn. BUILT, FIXTURE_TESTED. Never prints MET (the verifier computes that).
//
// Fail closed: a record is emitted ONLY when both reports are valid, labelled before/after, from the same tool version,
// non-empty (real counts), measure all 14 known money tables with their idempotency blocks (an absent table is never
// treated as empty), with all three metrics exactly 0, an explicit TEST-restore declaration and three candidate SHAs.
// Any difference, duplicate key or imbalance refuses (exit 1, metrics printed, nothing written). Unusable input exits 2.
//
// Usage: node payment-ledger-evidence.mjs convert --before before.json --after after.json --test-restore --window-ref <mailbox file name of the coordinator TEST window grant>
//          --sha clinic=<40hex> --sha marketplace=<40hex> --sha provider-services=<40hex> [--run-id ID] [--now ISO] [--out record.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { MONEY_TABLES, TABLE_NAMES, diffReports, validateReport } from './payment-ledger-baseline.mjs';
import { RECORD_VERSION, validateRecord } from './ah-c2-evidence-record.mjs';

export const REQUIRED_REPOS = Object.freeze(['clinic', 'marketplace', 'provider-services']);
export const VALIDITY_HOURS = 72;
export const WINDOW_REF = /^\d{8}T\d{4}Z-[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.md$/;
const HEX40 = /^[0-9a-f]{40}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonNegInt = (v) => Number.isSafeInteger(v) && v >= 0;

/** Counts of the three metrics for one report; throws nothing, returns { errors, ... }. */
export function reportMetrics(r) {
  const errors = [];
  let duplicateKeys = 0;
  let totalRows = 0;
  for (const name of Object.keys(r.tables)) {
    if (!Object.hasOwn(MONEY_TABLES, name)) errors.push(`unknown table ${name} in the report; only the 14 money tables are expected`);
  }
  for (const name of TABLE_NAMES) {
    const t = r.tables[name];
    if (!isObj(t) || typeof t.present !== 'boolean') { errors.push(`table ${name} is malformed or absent from the report`); continue; }
    if (!t.present) { errors.push(`table ${name} is absent from the database snapshot; all 14 money tables must be measured`); continue; }
    if (!nonNegInt(t.count)) { errors.push(`table ${name} has no valid row count`); continue; }
    totalRows += t.count;
    if (!Array.isArray(t.missing_columns)) errors.push(`table ${name} lacks missing_columns`);
    else if (t.missing_columns.length > 0) errors.push(`table ${name} has missing columns; the count is not trustworthy`);
    const idemExpected = MONEY_TABLES[name].idem !== null;
    if (t.idempotency !== undefined) {
      if (!isObj(t.idempotency) || !nonNegInt(t.idempotency.duplicate_keys)) errors.push(`table ${name} idempotency block is malformed`);
      else duplicateKeys += t.idempotency.duplicate_keys;
    } else if (idemExpected) {
      errors.push(`table ${name} idempotency block is missing; its ${MONEY_TABLES[name].idem} duplicates cannot be counted`);
    }
  }
  const de = r.double_entry;
  let doubleEntry = 0;
  if (de.available !== true) errors.push('double entry was not measurable (LedgerTx or LedgerEntry absent)');
  else {
    for (const k of ['transactions', 'transactions_without_entries', 'entries_without_transaction', 'unbalanced_groups']) if (!nonNegInt(de[k])) errors.push(`double_entry.${k} is not a non-negative integer`);
    if (!isObj(de.net_difference_by_currency)) errors.push('double_entry.net_difference_by_currency is malformed');
    else for (const [c, v] of Object.entries(de.net_difference_by_currency)) {
      if (typeof v !== 'string' || !/^-?\d+$/.test(v)) errors.push(`double_entry net for ${c} is not an integer string`);
      else if (BigInt(v) !== 0n) doubleEntry += 1;
    }
    if (errors.length === 0) doubleEntry += de.transactions_without_entries + de.entries_without_transaction + de.unbalanced_groups;
    if (nonNegInt(de.transactions) && de.transactions === 0) errors.push('no ledger transactions: the harness measured nothing');
  }
  if (totalRows === 0) errors.push('every table is empty or absent: the harness measured nothing');
  return { errors, duplicateKeys, doubleEntry, totalRows };
}

/**
 * Pure converter. input: { before, after, testRestore, shaSet, runId?, now? } -> { ok, errors, metrics, record }
 * ok is true only when the record is emitted (all three metrics are 0 and the record passes validateRecord).
 */
export function convert({ before, after, testRestore, windowRef, shaSet, runId, now = new Date() } = {}) {
  const refuse = (errors, metrics = null) => ({ ok: false, errors, metrics, record: null });
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return refuse(['now must be a valid Date']);
  if (testRestore !== true) return refuse(['environment TEST is only declared with an explicit test-restore flag; scratch or unknown copies are not accepted for criterion 9']);
  if (typeof windowRef !== 'string' || !WINDOW_REF.test(windowRef)) return refuse(['a coordinator TEST window grant is required: windowRef must be a mailbox file name like 20261228T0945Z-<from>-to-<to>-<slug>.md (no path, no traversal); a loopback restore alone is not TEST']);
  if (!validateReport(before)) return refuse(['before report is invalid or tampered (tool, digest, tables, double_entry)']);
  if (!validateReport(after)) return refuse(['after report is invalid or tampered (tool, digest, tables, double_entry)']);
  if (before.label !== 'before') return refuse([`before report label must be "before", got ${JSON.stringify(before.label)}`]);
  if (after.label !== 'after') return refuse([`after report label must be "after", got ${JSON.stringify(after.label)}`]);
  if (before.version !== after.version) return refuse(['reports come from different tool versions']);
  if (!isObj(shaSet)) return refuse(['shaSet is required']);
  const shaErrs = [];
  for (const r of REQUIRED_REPOS) if (!HEX40.test(shaSet[r] ?? '')) shaErrs.push(`shaSet.${r} must be 40 lowercase hex`);
  for (const r of Object.keys(shaSet)) if (!REQUIRED_REPOS.includes(r)) shaErrs.push(`unknown repo ${r} in shaSet`);
  if (shaErrs.length) return refuse(shaErrs);
  if (runId !== undefined && (typeof runId !== 'string' || !/^[A-Za-z0-9._:-]{1,80}$/.test(runId))) return refuse(['runId must be 1..80 characters of A-Za-z0-9._:-']);

  const mb = reportMetrics(before);
  const ma = reportMetrics(after);
  const errs = [...mb.errors.map((e) => `before: ${e}`), ...ma.errors.map((e) => `after: ${e}`)];
  if (errs.length) return refuse(errs);
  const sumDiffs = diffReports(before, after).filter((p) => p.startsWith('tables')).length;
  const metrics = {
    sum_diffs: sumDiffs,
    duplicate_idempotency_keys: mb.duplicateKeys + ma.duplicateKeys,
    double_entry_diff: mb.doubleEntry + ma.doubleEntry + diffReports(before, after).filter((p) => p.startsWith('double_entry')).length,
  };
  if (before.digest !== after.digest && sumDiffs === 0 && metrics.double_entry_diff === 0) return refuse(['digests differ but no difference path was found; refusing', ], metrics);
  const bad = Object.entries(metrics).filter(([, v]) => v !== 0).map(([k, v]) => `${k}=${v}`);
  if (bad.length) return refuse([`harness shows differences: ${bad.join(', ')}; no passing record is emitted`], metrics);

  const executedAtUtc = now.toISOString().replace(/\.\d+Z$/, 'Z');
  const validUntilUtc = new Date(now.getTime() + VALIDITY_HOURS * 3600 * 1000).toISOString().replace(/\.\d+Z$/, 'Z');
  const actual = `sum_diffs=${metrics.sum_diffs} duplicate_idempotency_keys=${metrics.duplicate_idempotency_keys} double_entry_diff=${metrics.double_entry_diff}`;
  const record = {
    criterion: 9,
    kind: 'MEASURED',
    environment: 'TEST',
    command: 'node scripts/separation/payment-ledger-baseline.mjs compare before.json after.json; node scripts/separation/payment-ledger-evidence.mjs convert',
    expected: 'sum_diffs=0 duplicate_idempotency_keys=0 double_entry_diff=0',
    actual,
    skipped: 0,
    measured: { ...metrics },
    shaSet: Object.fromEntries(REQUIRED_REPOS.map((r) => [r, shaSet[r]])),
    executedAtUtc,
    validUntilUtc,
    mockOnly: false,
    notes: `${RECORD_VERSION}; before digest ${before.digest}; after digest ${after.digest}; window grant ${windowRef}; rows before ${mb.totalRows} after ${ma.totalRows}; counts only, no row values`,
  };
  if (runId !== undefined) record.runId = runId;
  const rErrs = validateRecord(record);
  if (rErrs.length) return refuse(rErrs.map((e) => `record: ${e}`), metrics);
  return { ok: true, errors: [], metrics, record };
}

function cli(argv) {
  const [cmd, ...rest] = argv;
  const usage = 'usage: convert --before f --after f --test-restore --window-ref FILE.md --sha clinic=H --sha marketplace=H --sha provider-services=H [--run-id ID] [--now ISO] [--out file]';
  if (cmd !== 'convert') { console.error(usage); return 2; }
  const o = { sha: {} }; let testRestore = false;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--test-restore') testRestore = true;
    else if (['--before', '--after', '--run-id', '--now', '--out', '--sha', '--window-ref'].includes(a) && i + 1 < rest.length && !rest[i + 1].startsWith('--')) {
      const v = rest[++i];
      if (a !== '--sha' && a.slice(2) in o) { console.error(`repeated option ${a}`); return 2; }
      if (a === '--sha') { const m = /^([a-z-]+)=(.*)$/.exec(v); if (!m || m[1] in o.sha) { console.error(`bad or repeated --sha ${a}`); return 2; } o.sha[m[1]] = m[2]; } else o[a.slice(2)] = v;
    } else { console.error(`unknown or incomplete option ${a}; ${usage}`); return 2; }
  }
  if (!o.before || !o.after) { console.error(usage); return 2; }
  if (o.now !== undefined && !ISO.test(o.now)) { console.error('--now must be an ISO UTC timestamp ending in Z'); return 2; }
  let before; let after;
  try { before = JSON.parse(readFileSync(o.before, 'utf8')); after = JSON.parse(readFileSync(o.after, 'utf8')); } catch { console.error('before or after report unreadable or not JSON'); return 2; }
  const res = convert({ before, after, testRestore, windowRef: o['window-ref'], shaSet: o.sha, runId: o['run-id'], now: o.now ? new Date(o.now) : new Date() });
  if (!res.ok) {
    for (const e of res.errors) console.error(`REFUSED: ${e}`);
    if (res.metrics) console.error(JSON.stringify(res.metrics));
    return res.metrics ? 1 : 2;
  }
  const text = `${JSON.stringify(res.record, null, 2)}\n`;
  if (o.out) { try { writeFileSync(o.out, text, { flag: 'wx', mode: 0o600 }); } catch { console.error('cannot create --out (exists or not writable); never overwrites'); return 2; } console.log(`${RECORD_VERSION} written ${o.out}; run ah-c2-evidence-record.mjs check next; criterion 9 not marked MET`); } else process.stdout.write(text);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = cli(process.argv.slice(2));
