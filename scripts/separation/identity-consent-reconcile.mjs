#!/usr/bin/env node
// AH-C2 criterion 10: identity and consent reconcile harness core (task T1, PROPOSAL plan 2026-12-27).
// Offline and in-memory: a synthetic dataset goes in, counts and digests come out. No database, no network, no AWS,
// no row value, no subject id, no name, no phone in any output. Time is injected (SIMULATED), never waited.
//
// Honest status: this harness is FIXTURE_TESTED logic only. It never claims criterion 10 MET. A run against a real
// scratch database, a split rehearsal and a TEST window are NOT_RUN here and are reported as such.
//
// Usage:
//   node scripts/separation/identity-consent-reconcile.mjs selftest [--seed N]     report with the 8 mutations (exit 0 only when all expectations hold)
//   node scripts/separation/identity-consent-reconcile.mjs snapshot [--seed N] [--out file]   digests and counts of the seeded dataset
//   node scripts/separation/identity-consent-reconcile.mjs compare before.json after.json     exit 0 equal, 1 differences, 2 usage or missing model
import { writeFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  DEFAULT_SEED, bucket16, canonical, cloneDataset, generateDataset, loadModels, mergeDatabases, projectReplica, sha256hex, splitDataset,
} from './identity-consent-seed.mjs';

export const HARNESS_VERSION = '1.1.0-t1';
export const MUTATIONS = Object.freeze([
  'delete-consent-row', 'duplicate-mapping-row', 'flip-latest-granted', 'move-row-tenant',
  'remove-replica', 'change-replica-payload', 'swap-tie-ids', 'resurrect-older-grant',
]);

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** (createdAt, id) order; `tieBreak: false` exists only so a test can prove the seed exercises the tie-break. */
export function effectiveConsent(rows, { tieBreak = true } = {}) {
  const latest = new Map();
  rows.forEach((r, idx) => {
    const key = `${r.sub}\u0000${r.purpose}`;
    const cur = latest.get(key);
    let newer = !cur;
    if (cur) {
      const c = cmp(r.createdAt, cur.row.createdAt);
      newer = c > 0 || (c === 0 && (tieBreak ? cmp(r.id, cur.row.id) > 0 : idx > cur.idx));
    }
    if (newer) latest.set(key, { row: r, idx });
  });
  return [...latest.values()].map(({ row }) => ({ sub: row.sub, purpose: row.purpose, granted: row.granted === true, version: row.version ?? null }));
}

// Tenant partition labels are pseudonymous (salted-free digest of the tenant id, as in the C9 baseline):
// the snapshot output must never carry a raw tenant id, row id, subject id or name.
const tenantLabel = (v) => (v === null || v === undefined ? 't:none' : `t:${sha256hex(`tenant\u0000${v}`).slice(0, 16)}`);
const partitionLabel = (model, row) => (model.partition === 'tenant' ? tenantLabel(row.tenantId) : `b:${pad2(bucket16(row.sub ?? row.id))}`);
const pad2 = (n) => String(n).padStart(2, '0');
const rowDigest = (row) => sha256hex(canonical(row));
const groupDigest = (rows) => sha256hex(rows.map(rowDigest).join(''));

function summarizeTable(rows, model) {
  const sorted = [...rows].sort((a, b) => cmp(String(a.id), String(b.id)));
  const parts = new Map();
  const seen = new Set();
  let duplicatePk = 0;
  for (const r of sorted) {
    if (seen.has(r.id)) duplicatePk++; else seen.add(r.id);
    const p = partitionLabel(model, r);
    if (!parts.has(p)) parts.set(p, []);
    parts.get(p).push(r);
  }
  const partitions = {};
  for (const p of [...parts.keys()].sort()) partitions[p] = { count: parts.get(p).length, digest: groupDigest(parts.get(p)) };
  return { count: sorted.length, duplicatePk, digest: groupDigest(sorted), partitions };
}

function effectiveSummary(consentRows) {
  const eff = effectiveConsent(consentRows);
  const buckets = new Map();
  for (const e of eff) {
    const b = `b:${pad2(bucket16(e.sub))}`;
    if (!buckets.has(b)) buckets.set(b, []);
    buckets.get(b).push(e);
  }
  const partitions = {};
  for (const b of [...buckets.keys()].sort()) {
    const list = buckets.get(b).sort((x, y) => cmp(`${x.sub}|${x.purpose}`, `${y.sub}|${y.purpose}`));
    partitions[b] = { count: list.length, grantedFalse: list.filter((e) => !e.granted).length, digest: sha256hex(list.map((e) => `${e.sub}|${e.purpose}|${e.granted}|${e.version}`).join('\n')) };
  }
  return { count: eff.length, grantedFalse: eff.filter((e) => !e.granted).length, partitions };
}

function replicaChecks(tables, models, scope) {
  const out = { replicaWithoutSource: 0, sourceWithoutReplica: 0, payloadMismatch: 0, versionMismatch: 0, fieldsOutsideContract: 0 };
  const replicas = tables[models.replicaTable.name] ?? [];
  const replicated = models.models.filter((m) => m.replicated).map((m) => m.name);
  const sources = {};
  for (const name of replicated) sources[name] = new Map((tables[name] ?? []).map((r) => [r.id, r]));
  const have = new Set();
  for (const rep of replicas) {
    const src = sources[rep.model]?.get(rep.sourceId);
    have.add(`${rep.model}\u0000${rep.sourceId}`);
    if (!src) { out.replicaWithoutSource++; continue; }
    const allowed = new Set(models.replicaContract.fields[rep.model]);
    if (Object.keys(rep.payload ?? {}).some((k) => !allowed.has(k))) out.fieldsOutsideContract++;
    if (sha256hex(canonical(rep.payload ?? null)) !== sha256hex(canonical(projectReplica(rep.model, src, models)))) out.payloadMismatch++;
    if ((rep.version ?? null) !== (src.version ?? null)) out.versionMismatch++;
  }
  for (const name of replicated) {
    const ids = scope?.[name] ?? [...sources[name].keys()];
    for (const id of ids) if (sources[name].has(id) && !have.has(`${name}\u0000${id}`)) out.sourceWithoutReplica++;
  }
  return out;
}

function orphanChecks(tables, eff) {
  const subjects = new Set((tables.PatientProfile ?? []).map((r) => r.id));
  const byModel = {};
  let orphanRows = 0;
  for (const name of ['IdentityMapping', 'IdentityRelationship', 'ConsentRecord', 'Dependant', 'CareFamilyGrant', 'KiorlyPatientLink']) {
    const n = (tables[name] ?? []).filter((r) => !subjects.has(r.sub)).length;
    if (n) byModel[name] = n;
    orphanRows += n;
  }
  const grant = new Map(eff.map((e) => [`${e.sub}\u0000${e.purpose}`, e.granted]));
  const staleRevokedLinks = (tables.KiorlyPatientLink ?? []).filter((l) => l.status === 'CONSENT_REVOKED' && grant.get(`${l.sub}\u0000${l.purpose}`) === true).length;
  return { orphanRows, orphansByModel: byModel, staleRevokedLinks };
}

/** Digests and counts for one dataset (the "before" or the "after" file). */
export function snapshot(dataset, { models = loadModels() } = {}) {
  const tables = {};
  const missing = [];
  for (const m of models.models) {
    if (!dataset.tables[m.name]) missing.push(m.name);
    else tables[m.name] = summarizeTable(dataset.tables[m.name], m);
  }
  const rt = models.replicaTable.name;
  if (dataset.tables[rt]) tables[rt] = summarizeTable(dataset.tables[rt], { partition: 'tenant' });
  const known = new Set([...models.models.map((m) => m.name), rt]);
  const extra = Object.keys(dataset.tables).filter((n) => !known.has(n)).sort();
  const consent = dataset.tables.ConsentRecord ?? [];
  const effective = effectiveSummary(consent);
  const eff = effectiveConsent(consent);
  const snap = {
    harness: { name: 'identity-consent-reconcile', version: HARNESS_VERSION },
    fixtureSha256: models.fixtureSha256,
    seed: dataset.meta?.seed ?? null,
    label: 'FIXTURE_TESTED scope: harness logic on synthetic in-memory data; counts and digests only',
    tables,
    effectiveConsent: effective,
    consentRowsGrantedFalse: consent.filter((r) => r.granted === false).length,
    checks: {
      p1: { expected: models.expectedCounts.total, present: models.models.length - missing.length, missing: missing.sort(), extra },
      p5: replicaChecks(dataset.tables, models, dataset.meta?.replicationScope),
      p6: orphanChecks(dataset.tables, eff),
    },
  };
  return snap;
}

/** Exit 2 material: a manifest model absent from the data. */
export const missingModels = (snap) => snap.checks.p1.missing;

export function checkFailures(snap) {
  const f = [];
  const { p1, p5, p6 } = snap.checks;
  if (p1.missing.length || p1.extra.length) f.push({ check: 'P1', missing: p1.missing.length, extra: p1.extra.length });
  for (const [k, v] of Object.entries(p5)) if (v) f.push({ check: 'P5', kind: k, count: v });
  if (p6.orphanRows) f.push({ check: 'P6', kind: 'orphanRows', count: p6.orphanRows });
  if (p6.staleRevokedLinks) f.push({ check: 'P6', kind: 'staleRevokedLinks', count: p6.staleRevokedLinks });
  for (const [t, s] of Object.entries(snap.tables)) if (s.duplicatePk) f.push({ check: 'P3', kind: 'duplicatePk', table: t, count: s.duplicatePk });
  return f;
}

function diffPartitions(a, b, table, kindPrefix, out) {
  for (const p of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    const x = a[p]; const y = b[p];
    if (!x) out.push({ table, partition: p, kind: `${kindPrefix}partition-added` });
    else if (!y) out.push({ table, partition: p, kind: `${kindPrefix}partition-removed` });
    else if (x.count !== y.count) out.push({ table, partition: p, kind: `${kindPrefix}count` });
    else if (x.digest !== y.digest) out.push({ table, partition: p, kind: `${kindPrefix}digest` });
  }
}

/** P3, P4, P5, P6 compare. exit 0 only when every digest and count is equal and the after checks are clean. */
export function compare(before, after) {
  const differences = [];
  let rowsLost = 0; let rowsDuplicated = 0;
  for (const t of [...new Set([...Object.keys(before.tables), ...Object.keys(after.tables)])].sort()) {
    const a = before.tables[t]; const b = after.tables[t];
    if (!a || !b) { differences.push({ table: t, partition: '*', kind: a ? 'table-removed' : 'table-added' }); continue; }
    rowsLost += Math.max(0, a.count - b.count);
    rowsDuplicated += Math.max(0, b.count - a.count);
    diffPartitions(a.partitions, b.partitions, t, '', differences);
  }
  const effectiveDifferences = [];
  diffPartitions(before.effectiveConsent.partitions, after.effectiveConsent.partitions, 'EffectiveConsent', 'effective-', effectiveDifferences);
  const grantedFalseDelta = after.consentRowsGrantedFalse - before.consentRowsGrantedFalse;
  const failures = checkFailures(after);
  const baselineFailures = checkFailures(before);
  const red = differences.length + effectiveDifferences.length + failures.length + (grantedFalseDelta ? 1 : 0);
  return {
    verdict: red ? 'FAIL' : 'PASS',
    digestDifferences: differences.length,
    effectiveConsentDifferences: effectiveDifferences.length,
    rowsLost, rowsDuplicated, grantedFalseDelta,
    differences, effectiveDifferences, failures, baselineFailures,
  };
}

// ---- P2 ownership, P10 revocation (SIMULATED clock), P12 privacy -------------------------------------------------

/** Each manifest model exists in exactly its owner database. Input: { PLATFORM: {tables}, MARKETPLACE: ..., PROVIDER: ... }. */
export function checkOwnership(dbs, models = loadModels()) {
  const misplaced = [];
  const absent = [];
  for (const m of models.models) {
    for (const [owner, db] of Object.entries(dbs)) {
      const present = Object.hasOwn(db.tables, m.name);
      if (owner === m.owner && !present) absent.push(m.name);
      if (owner !== m.owner && present) misplaced.push({ model: m.name, foundIn: owner });
    }
  }
  return { models: models.models.length, absentFromOwner: absent.length, presentInNonOwner: misplaced.length, misplaced, ok: !absent.length && !misplaced.length };
}

/** One synthetic revocation in the kernel, outbox replay with an injected clock, then N consumer reads each. */
export function revocationScenario(dataset, { reads = 200, consumers, now0 = Date.UTC(2026, 6, 1) } = {}) {
  const eff = effectiveConsent(dataset.tables.ConsentRecord).filter((e) => e.granted && e.purpose === 'MARKETPLACE_PROCESSING');
  if (!eff.length) return { status: 'NOT_RUN', reason: 'no effective grant to revoke in this dataset' };
  const target = eff[0];
  const kernel = cloneDataset(dataset).tables.ConsentRecord;
  const revokeAt = new Date(now0 + 1000).toISOString();
  kernel.push({ id: 'cr-scenario-revoke', tenantId: 'ten-0', sub: target.sub, purpose: target.purpose, granted: false, version: target.version, createdAt: revokeAt });
  const outbox = [{ type: 'consent.revoked-scope.v1', sub: target.sub, purpose: target.purpose, deliverAt: now0 + 5000 }];
  const mk = (name, base) => {
    const state = new Map(effectiveConsent(base).map((e) => [`${e.sub}\u0000${e.purpose}`, e.granted]));
    return { name, apply: (ev) => state.set(`${ev.sub}\u0000${ev.purpose}`, false), read: (s, p) => state.get(`${s}\u0000${p}`) === true };
  };
  const base = dataset.tables.ConsentRecord;
  const live = consumers ?? [mk('provider', base), mk('marketplace', base)];
  const replayClock = now0 + 10000; // SIMULATED
  for (const ev of outbox) if (ev.deliverAt <= replayClock) for (const c of live) c.apply?.(ev, c);
  const perConsumer = {};
  let stale = 0;
  for (const c of live) {
    let s = 0;
    for (let i = 0; i < reads; i++) if (c.read(target.sub, target.purpose)) s++;
    perConsumer[c.name] = { reads, staleReads: s };
    stale += s;
  }
  const kernelSaysGranted = effectiveConsent(kernel).find((e) => e.sub === target.sub && e.purpose === target.purpose).granted;
  return { status: stale === 0 && !kernelSaysGranted ? 'PASS' : 'FAIL', clock: 'SIMULATED', reads, staleReads: stale, perConsumer };
}

const CREDENTIAL_SHAPES = [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, /AKIA[0-9A-Z]{12,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\b(password|secret|api[_-]?key|bearer)\b\s*[:=]/i];

/** P12: no fixture subject id, name, phone or credential-shaped string in the output text. */
export function privacyScan(text, dataset) {
  const needles = { subjectIds: [], names: [], phones: [] };
  for (const r of dataset.tables.PatientProfile ?? []) {
    needles.subjectIds.push(r.id); if (r.name) needles.names.push(r.name); if (r.phone) needles.phones.push(r.phone);
  }
  const count = (list) => list.filter((n) => text.includes(n)).length;
  const credentialShaped = CREDENTIAL_SHAPES.filter((re) => re.test(text)).length;
  const matches = { subjectIds: count(needles.subjectIds), names: count(needles.names), phones: count(needles.phones), credentialShaped };
  return { ...matches, total: Object.values(matches).reduce((a, b) => a + b, 0) };
}

// ---- P11 mutations -----------------------------------------------------------------------------------------------

const firstWhere = (rows, fn) => rows.find(fn);

/** Return a mutated deep copy. Each mutation must turn compare() red against the unmutated baseline. */
export function applyMutation(dataset, name) {
  const ds = cloneDataset(dataset);
  const t = ds.tables;
  switch (name) {
    case 'delete-consent-row': {
      const i = t.ConsentRecord.findIndex((r) => r.id.startsWith('cr-0'));
      t.ConsentRecord.splice(i, 1);
      break;
    }
    case 'duplicate-mapping-row':
      t.IdentityMapping.push({ ...t.IdentityMapping[0], id: `${t.IdentityMapping[0].id}-dup` });
      break;
    case 'flip-latest-granted': {
      const sub = t.ConsentRecord.find((r) => r.id.startsWith('cr-0')).sub;
      const rows = t.ConsentRecord.filter((r) => r.sub === sub && r.purpose === 'PROVIDER_SHARING').sort((a, b) => cmp(a.createdAt, b.createdAt) || cmp(a.id, b.id));
      const row = rows.length ? rows[rows.length - 1] : t.ConsentRecord.find((r) => r.sub === sub);
      row.granted = !row.granted;
      break;
    }
    case 'move-row-tenant': {
      const r = t.ConsentRecord[0];
      r.tenantId = r.tenantId === 'ten-0' ? 'ten-1' : 'ten-0';
      break;
    }
    case 'remove-replica':
      t.ReplicaRecord.splice(0, 1);
      break;
    case 'change-replica-payload': {
      const rep = t.ReplicaRecord.find((r) => r.model === 'PatientProfile');
      rep.payload.name = 'Synthetic Tampered';
      break;
    }
    case 'swap-tie-ids': {
      const a = firstWhere(t.ConsentRecord, (r) => r.id === 'cr-tie-10-a');
      const b = firstWhere(t.ConsentRecord, (r) => r.id === 'cr-tie-10-b');
      [a.id, b.id] = [b.id, a.id];
      break;
    }
    case 'resurrect-older-grant': {
      const sub = 'syn-sub-0000';
      const rows = t.ConsentRecord.filter((r) => r.sub === sub && r.purpose === 'PROVIDER_SHARING').sort((x, y) => cmp(x.createdAt, y.createdAt));
      const [grant, revoke] = rows;
      grant.createdAt = new Date(Date.parse(revoke.createdAt) + 60000).toISOString();
      break;
    }
    default:
      throw new Error(`unknown mutation: ${name}`);
  }
  return ds;
}

// ---- report ------------------------------------------------------------------------------------------------------

export function runSelfTest({ seed = DEFAULT_SEED, compareFn = compare } = {}) {
  const models = loadModels();
  const ds = generateDataset({ seed, models });
  const base = snapshot(ds, { models });
  const again = snapshot(generateDataset({ seed, models }), { models });
  const deterministic = canonical(base) === canonical(again);
  const control = compare(base, snapshot(cloneDataset(ds), { models }));
  const mutants = MUTATIONS.map((name) => {
    const res = compareFn(base, snapshot(applyMutation(ds, name), { models }));
    return { name, verdict: res.verdict, digestDifferences: res.digestDifferences, effectiveConsentDifferences: res.effectiveConsentDifferences, failures: res.failures.length };
  });
  const split = splitDataset(ds, models);
  const ownership = checkOwnership(split, models);
  const merged = compare(base, snapshot(mergeDatabases(split), { models }));
  const revocation = revocationScenario(ds);
  const wrong = { ...split, PROVIDER: { tables: { ...split.PROVIDER.tables, PatientProfile: [] }, meta: ds.meta } };
  const ownershipNegative = checkOwnership(wrong, models);
  const baselineFailures = checkFailures(base);

  const red = mutants.filter((m) => m.verdict === 'FAIL').length;
  const checks = {
    P1: { status: base.checks.p1.missing.length === 0 && base.checks.p1.extra.length === 0 && base.checks.p1.present === models.expectedCounts.total ? 'PASS' : 'FAIL', models: base.checks.p1.present, missing: base.checks.p1.missing.length, extra: base.checks.p1.extra.length },
    P2: { status: ownership.ok && !ownershipNegative.ok ? 'PASS' : 'FAIL', modelsInNonOwner: ownership.presentInNonOwner, negativeControlDetected: !ownershipNegative.ok },
    P3: { status: control.verdict === 'PASS' && merged.verdict === 'PASS' && deterministic ? 'PASS' : 'FAIL', digestDifferences: control.digestDifferences, rowsLost: control.rowsLost, rowsDuplicated: control.rowsDuplicated, splitMergeDifferences: merged.digestDifferences, twoSeededRunsIdentical: deterministic },
    P4: { status: control.effectiveConsentDifferences === 0 && merged.effectiveConsentDifferences === 0 ? 'PASS' : 'FAIL', differences: control.effectiveConsentDifferences, grantedFalseEffective: base.effectiveConsent.grantedFalse, grantedFalseRows: base.consentRowsGrantedFalse },
    P5: { status: Object.values(base.checks.p5).every((v) => v === 0) ? 'PASS' : 'FAIL', ...base.checks.p5 },
    P6: { status: base.checks.p6.orphanRows === 0 && base.checks.p6.staleRevokedLinks === 0 ? 'PASS' : 'FAIL', orphanRows: base.checks.p6.orphanRows, staleRevokedLinks: base.checks.p6.staleRevokedLinks },
    P7: { status: 'NOT_RUN', reason: 'static reach checker is task T2 (marketplace)' },
    P8: { status: 'NOT_RUN', reason: 'authenticated owned-tables-only boot probe is a T-A8 extension' },
    P9: { status: 'NOT_RUN', reason: 'negative role permissions are measured in the TEST window (rolecheck)' },
    P10: { status: revocation.status, clock: 'SIMULATED', reads: revocation.reads, staleReads: revocation.staleReads },
    P11: { status: red === MUTATIONS.length && control.verdict === 'PASS' ? 'PASS' : 'FAIL', mutationsRed: red, mutationsTotal: MUTATIONS.length, unmutatedGreen: control.verdict === 'PASS' ? 1 : 0, unmutatedTotal: 1 },
  };
  const body = {
    harness: { name: 'identity-consent-reconcile', version: HARNESS_VERSION }, seed, snapshot: base, checks, mutants,
  };
  const privacy = privacyScan(JSON.stringify(body), ds);
  checks.P12 = { status: privacy.total === 0 ? 'PASS' : 'FAIL', ...privacy };
  const ran = Object.values(checks).filter((c) => c.status !== 'NOT_RUN');
  const allPass = ran.every((c) => c.status === 'PASS') && baselineFailures.length === 0;
  return {
    harness: { name: 'identity-consent-reconcile', version: HARNESS_VERSION },
    mode: 'FIXTURE_IN_MEMORY',
    seed,
    fixtureSha256: models.fixtureSha256,
    manifestDeclared: models.source,
    baselineDigest: sha256hex(canonical(base)),
    counts: { models: models.models.length, tables: Object.keys(base.tables).length, consentRows: ds.tables.ConsentRecord.length, effectiveConsentPairs: base.effectiveConsent.count, replicas: ds.tables.ReplicaRecord.length },
    checks,
    mutants,
    status: {
      selfTest: allPass ? 'PASS' : 'FAIL',
      evidenceLabel: allPass ? 'FIXTURE_TESTED' : 'UNVERIFIED',
      realDatabaseRun: 'NOT_RUN',
      splitRehearsalOnScratchDatabases: 'NOT_RUN',
      testWindow: 'NOT_RUN',
      criterion10: 'UNVERIFIED',
    },
    nonClaims: [
      'Criterion 10 is not MET and this output never marks it MET; AH-C2 stays 0 of 15.',
      'In-memory synthetic data only: no scratch database, TEST, LIVE or AWS was touched.',
      'P7, P8 and P9 are NOT_RUN here; P10 uses a SIMULATED clock.',
      'Legal validity of consent wording and any real person data are outside this harness.',
    ],
  };
}

// ---- CLI ---------------------------------------------------------------------------------------------------------

function arg(argv, name) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; }

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const [cmd] = argv;
  const seed = arg(argv, '--seed') === undefined ? DEFAULT_SEED : Number(arg(argv, '--seed'));
  if (!Number.isInteger(seed)) { io.err('usage error: --seed must be an integer\n'); return 2; }
  if (cmd === 'selftest') {
    const report = runSelfTest({ seed });
    io.out(`${JSON.stringify(report, null, 2)}\n`);
    return report.status.selfTest === 'PASS' ? 0 : 1;
  }
  if (cmd === 'snapshot') {
    const snap = snapshot(generateDataset({ seed }));
    const text = `${JSON.stringify(snap, null, 2)}\n`;
    const out = arg(argv, '--out');
    if (out) writeFileSync(out, text); else io.out(text);
    return missingModels(snap).length ? 2 : 0;
  }
  if (cmd === 'compare') {
    const [, fa, fb] = argv;
    if (!fa || !fb) { io.err('usage: compare before.json after.json\n'); return 2; }
    let a; let b;
    try { a = JSON.parse(readFileSync(fa, 'utf8')); b = JSON.parse(readFileSync(fb, 'utf8')); } catch { io.err('usage error: cannot read or parse input\n'); return 2; }
    if (!a?.tables || !b?.tables || !a?.checks || !b?.checks) { io.err('usage error: not a snapshot file\n'); return 2; }
    if (missingModels(a).length || missingModels(b).length) { io.err('manifest model missing from the data\n'); return 2; }
    const res = compare(a, b);
    io.out(`${JSON.stringify(res, null, 2)}\n`);
    return res.verdict === 'PASS' ? 0 : 1;
  }
  io.err('usage: identity-consent-reconcile.mjs selftest|snapshot|compare [--seed N]\n');
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
