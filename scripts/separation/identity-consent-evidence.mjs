#!/usr/bin/env node
// AH-C2 criterion 10: converts two `identity-consent-db-snapshot.mjs` outputs (a before and an after snapshot) into a strict
// `ah-c2-evidence-record/1` record with the measured { tenant_hash_diffs, rows_lost, rows_duplicated, replica_diffs }.
// Pure, offline: no network, no database, no spawn. BUILT, FIXTURE_TESTED. Never prints MET (only the verifier computes that).
//
// Fail closed: a record is emitted ONLY when both snapshots are database-mode outputs of the same harness version built from
// the current model manifest (not synthetic in-memory fixtures: seed null, no FIXTURE_TESTED label, harness.dbMode present),
// the caller states an accepted evidence class that agrees with the execution environment, a TEST window grant, the snapshot
// identity and dump checksum, and three candidate SHAs, and every C10 metric is exactly 0 with every integrity check clean.
// Any difference, lost/duplicated row, replica discrepancy or failed check refuses (exit 1, metrics printed, nothing written).
// Unusable, synthetic or scratch-declared input exits 2.
//
// PROVENANCE IS AN OPERATOR ASSERTION, NOT A PROOF: --source-environment, --execution-environment, --snapshot-id and
// --snapshot-sha256 are typed by the operator. `identity-consent-db-snapshot.mjs` labels every database run SCRATCH_RUN,
// including a restored TEST dump; the evidence class (TEST_SNAPSHOT_VERIFIED, never LOCAL_VERIFIED) is what separates a
// restored TEST snapshot on local loopback from a synthetic scratch rehearsal. The independent reviewers re-derive the
// snapshot identity/checksum against the Q-382 snapshot record and the TEST dump object. A loopback run can never carry
// TEST_VERIFIED or TEST_RUNTIME_VERIFIED; TEST_RUNTIME_VERIFIED is not emittable by this offline snapshot converter.
//
// Classed record (Q-387, optional): with --schema-version/--migration-version the record carries the class fields checked by
// ah-c2-evidence-record.mjs validateEvidenceClass (all six required, environment derived from the class, so a
// TEST_SNAPSHOT_VERIFIED record says TEST_SNAPSHOT, which a row accepts only after the coordinator registers it). Without
// them the record is the legacy shape, unchanged.
//
// Usage: node identity-consent-evidence.mjs convert --before before.json --after after.json
//          --evidence-class TEST_SNAPSHOT_VERIFIED --source-environment TEST --execution-environment LOCAL_LOOPBACK
//          --snapshot-id ID --snapshot-sha256 HEX64 --window-ref <mailbox file name of the coordinator TEST window grant>
//          --sha clinic=<40hex> --sha marketplace=<40hex> --sha provider-services=<40hex>
//          [--run-id ID] [--now ISO] [--out record.json] [--schema-version <db>=<v> --migration-version <db>=<v>]
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HARNESS_VERSION, compare } from './identity-consent-reconcile.mjs';
import { DB_TOOL_VERSION } from './identity-consent-db-snapshot.mjs';
import { canonical, loadModels, sha256hex } from './identity-consent-seed.mjs';
import { RECORD_VERSION, CLASS_FIELDS, EVIDENCE_CLASSES as CLASS_SPECS, validateEvidenceClass, validateRecord } from './ah-c2-evidence-record.mjs';

export const REQUIRED_REPOS = Object.freeze(['clinic', 'marketplace', 'provider-services']);
export const VALIDITY_HOURS = 72;
export const EVIDENCE_CLASSES = Object.freeze(['LOCAL_VERIFIED', 'TEST_SNAPSHOT_VERIFIED', 'TEST_VERIFIED', 'TEST_RUNTIME_VERIFIED']);
export const WINDOW_REF = /^\d{8}T\d{4}Z-[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.md$/;
export const SNAPSHOT_ID = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{2,199}$/;
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const ENV_TOKEN = /^[A-Z][A-Z0-9_]{1,39}$/;
const SYNTHETIC_LABEL = /FIXTURE_TESTED|synthetic|in-memory/i;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonNegInt = (v) => Number.isSafeInteger(v) && v >= 0;
const isHex64 = (v) => typeof v === 'string' && HEX64.test(v);

const MODELS = loadModels();
const MODEL_TABLES = MODELS.models.map((m) => m.name);
const TABLE_NAMES = [...MODEL_TABLES, MODELS.replicaTable.name];

/**
 * Structural + provenance-shape validation of ONE database snapshot output. Returns error strings (empty = valid).
 * Rejects synthetic in-memory fixtures (non-null seed, FIXTURE_TESTED/synthetic label, no harness.dbMode), foreign harness
 * versions, another model manifest, missing/extra tables, malformed counters/digests, partition sums that do not add up,
 * failed P1 model coverage, and snapshots in which every table is empty.
 */
export function snapshotErrors(snap) {
  const errs = [];
  if (!isObj(snap)) return ['snapshot must be a JSON object'];
  const h = snap.harness;
  if (!isObj(h)) errs.push('harness block missing');
  else {
    if (h.name !== 'identity-consent-reconcile') errs.push('harness.name must be identity-consent-reconcile');
    if (h.version !== HARNESS_VERSION) errs.push(`harness.version must be ${HARNESS_VERSION}`);
    if (h.dbMode !== DB_TOOL_VERSION) errs.push(`not a database-mode snapshot: harness.dbMode must be ${DB_TOOL_VERSION} (synthetic in-memory output is refused)`);
  }
  if (snap.seed !== null) errs.push('snapshot carries a seed or no seed marker (seed must be null: database snapshots only; synthetic in-memory fixtures are refused)');
  if (typeof snap.label !== 'string' || !snap.label.trim()) errs.push('label missing');
  else if (SYNTHETIC_LABEL.test(snap.label)) errs.push('snapshot label identifies synthetic/fixture output; refused');
  if (!isHex64(snap.fixtureSha256)) errs.push('fixtureSha256 must be 64 lowercase hex');
  else if (snap.fixtureSha256 !== MODELS.fixtureSha256) errs.push('fixtureSha256 differs from the current identity-consent model manifest; stale or foreign snapshot');

  let totalRows = 0;
  if (!isObj(snap.tables)) errs.push('tables missing');
  else {
    for (const n of Object.keys(snap.tables)) if (!TABLE_NAMES.includes(n)) errs.push(`unexpected table ${n} in snapshot`);
    for (const name of TABLE_NAMES) {
      const t = snap.tables[name];
      if (!isObj(t)) { errs.push(`table ${name} missing or malformed`); continue; }
      if (!nonNegInt(t.count)) errs.push(`table ${name} count must be a non-negative integer`);
      else totalRows += t.count;
      if (!nonNegInt(t.duplicatePk)) errs.push(`table ${name} duplicatePk must be a non-negative integer`);
      if (!isHex64(t.digest)) errs.push(`table ${name} digest must be 64 lowercase hex`);
      if (!isObj(t.partitions)) { errs.push(`table ${name} partitions missing`); continue; }
      let sum = 0;
      for (const [p, part] of Object.entries(t.partitions)) {
        if (!isObj(part) || !nonNegInt(part.count) || !isHex64(part.digest)) { errs.push(`table ${name} partition ${p} malformed`); continue; }
        sum += part.count;
      }
      if (nonNegInt(t.count) && sum !== t.count) errs.push(`table ${name} partition counts sum ${sum} do not equal its count ${t.count}`);
    }
  }

  const e = snap.effectiveConsent;
  if (!isObj(e)) errs.push('effectiveConsent missing');
  else {
    if (!nonNegInt(e.count)) errs.push('effectiveConsent.count must be a non-negative integer');
    if (!nonNegInt(e.grantedFalse)) errs.push('effectiveConsent.grantedFalse must be a non-negative integer');
    if (!isObj(e.partitions)) errs.push('effectiveConsent.partitions missing');
    else {
      let sum = 0; let sumFalse = 0;
      for (const [p, part] of Object.entries(e.partitions)) {
        if (!isObj(part) || !nonNegInt(part.count) || !nonNegInt(part.grantedFalse) || !isHex64(part.digest)) { errs.push(`effectiveConsent partition ${p} malformed`); continue; }
        sum += part.count; sumFalse += part.grantedFalse;
      }
      if (nonNegInt(e.count) && sum !== e.count) errs.push(`effectiveConsent partition counts sum ${sum} do not equal its count ${e.count}`);
      if (nonNegInt(e.grantedFalse) && sumFalse !== e.grantedFalse) errs.push(`effectiveConsent partition grantedFalse sum ${sumFalse} does not equal grantedFalse ${e.grantedFalse}`);
    }
  }
  if (!nonNegInt(snap.consentRowsGrantedFalse)) errs.push('consentRowsGrantedFalse must be a non-negative integer');

  const c = snap.checks;
  if (!isObj(c)) errs.push('checks missing');
  else {
    const p1 = c.p1;
    if (!isObj(p1) || !nonNegInt(p1.expected) || !nonNegInt(p1.present) || !Array.isArray(p1.missing) || !Array.isArray(p1.extra)) errs.push('checks.p1 malformed');
    else {
      if (p1.expected !== MODELS.models.length || p1.present !== MODELS.models.length) errs.push(`checks.p1 does not cover all ${MODELS.models.length} models`);
      if (p1.missing.length || p1.extra.length) errs.push('checks.p1 reports missing or extra models; the snapshot is incomplete');
    }
    const p5 = c.p5;
    if (!isObj(p5)) errs.push('checks.p5 missing');
    else for (const k of ['replicaWithoutSource', 'sourceWithoutReplica', 'payloadMismatch', 'versionMismatch', 'fieldsOutsideContract']) {
      if (!nonNegInt(p5[k])) errs.push(`checks.p5.${k} must be a non-negative integer`);
    }
    const p6 = c.p6;
    if (!isObj(p6)) errs.push('checks.p6 missing');
    else {
      if (!nonNegInt(p6.orphanRows)) errs.push('checks.p6.orphanRows must be a non-negative integer');
      if (!isObj(p6.orphansByModel) || Object.values(p6.orphansByModel).some((v) => !nonNegInt(v))) errs.push('checks.p6.orphansByModel must map model names to non-negative integers');
      if (!nonNegInt(p6.staleRevokedLinks)) errs.push('checks.p6.staleRevokedLinks must be a non-negative integer');
    }
  }
  if (errs.length === 0 && totalRows === 0) errs.push('every table is empty: the snapshot measured nothing');
  return errs;
}

const validateSnapshot = (s) => snapshotErrors(s).length === 0;

/**
 * C10 metrics for one before/after pair, computed with the harness's own `compare()` (never a copied diff).
 * Returns { errors, metrics, comparison }. `errors` non-empty (metrics null) means an input is unusable (exit 2 material).
 * Metrics:
 *  tenant_hash_diffs  partition digest/count differences of every table and of EffectiveConsent, plus a nonzero grantedFalseDelta
 *                     and any whole-table digest difference that no partition difference explains
 *  rows_lost          rows in before that are absent or reduced in after (a removed table counts all its before rows)
 *  rows_duplicated    rows in after in excess of before, plus duplicate primary keys reported in before or after
 *  replica_diffs      P5 counters of both snapshots (replica without source, source without replica, payload/version mismatch, fields outside contract)
 */
export function snapshotMetrics(before, after) {
  const errs = [];
  const bErrs = snapshotErrors(before); const aErrs = snapshotErrors(after);
  for (const e of bErrs) errs.push(`before: ${e}`);
  for (const e of aErrs) errs.push(`after: ${e}`);
  if (errs.length) return { errors: errs, metrics: null, comparison: null };
  if (before.harness.version !== after.harness.version) errs.push('snapshots come from different harness versions');
  if (before.harness.dbMode !== after.harness.dbMode) errs.push('snapshots come from different database tool versions');
  if (before.fixtureSha256 !== after.fixtureSha256) errs.push('snapshots were built from different model manifests');
  if (errs.length) return { errors: errs, metrics: null, comparison: null };

  let cmp;
  try { cmp = compare(before, after); } catch (e) { return { errors: [`compare failed: ${e.message}`], metrics: null, comparison: null }; }
  if (cmp.verdict !== 'PASS' && cmp.verdict !== 'FAIL') return { errors: ['compare returned an unknown verdict'], metrics: null, comparison: null };

  const p5sum = (s) => { const p = s.checks.p5; return p.replicaWithoutSource + p.sourceWithoutReplica + p.payloadMismatch + p.versionMismatch + p.fieldsOutsideContract; };
  let rowsLost = 0; let rowsDuplicated = 0; let duplicatePk = 0; let wholeTableDigestOnly = 0;
  const tableNames = [...new Set([...Object.keys(before.tables), ...Object.keys(after.tables)])];
  for (const t of tableNames) {
    const b = before.tables[t]; const a = after.tables[t];
    const bc = b ? b.count : 0; const ac = a ? a.count : 0;
    rowsLost += Math.max(0, bc - ac);
    rowsDuplicated += Math.max(0, ac - bc);
    duplicatePk += (b ? b.duplicatePk : 0) + (a ? a.duplicatePk : 0);
    if (b && a && b.digest !== a.digest && !cmp.differences.some((d) => d.table === t)) wholeTableDigestOnly += 1;
  }
  const metrics = {
    tenant_hash_diffs: cmp.digestDifferences + cmp.effectiveConsentDifferences + (cmp.grantedFalseDelta !== 0 ? 1 : 0) + wholeTableDigestOnly,
    rows_lost: rowsLost,
    rows_duplicated: rowsDuplicated + duplicatePk,
    replica_diffs: p5sum(before) + p5sum(after),
  };
  return { errors: [], metrics, comparison: cmp };
}

const zeroMetrics = { tenant_hash_diffs: 0, rows_lost: 0, rows_duplicated: 0, replica_diffs: 0 };
const metricsText = (m) => `tenant_hash_diffs=${m.tenant_hash_diffs} rows_lost=${m.rows_lost} rows_duplicated=${m.rows_duplicated} replica_diffs=${m.replica_diffs}`;
const snapshotContentDigest = (s) => sha256hex(canonical({
  harness: s.harness, fixtureSha256: s.fixtureSha256, tables: s.tables,
  effectiveConsent: s.effectiveConsent, consentRowsGrantedFalse: s.consentRowsGrantedFalse, checks: s.checks,
}));

/**
 * Pure converter. input: { before, after, evidenceClass, sourceEnvironment, executionEnvironment, snapshotId,
 * snapshotSha256, windowRef, shaSet, runId?, now?, schemaVersions?, migrationVersions? } -> { ok, errors, metrics, record, meta }.
 * ok is true only when the record is emitted (all four metrics are 0, every integrity check is clean and validateRecord passes).
 */
export function convert({
  before, after, evidenceClass, sourceEnvironment, executionEnvironment, snapshotId, snapshotSha256,
  windowRef, shaSet, runId, now = new Date(), ...rest
} = {}) {
  const refuse = (errors, metrics = null) => ({ ok: false, errors, metrics, record: null, meta: null });
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return refuse(['now must be a valid Date']);
  const unknownInput = Object.keys(rest).filter((k) => !['schemaVersions', 'migrationVersions'].includes(k));
  if (unknownInput.length) return refuse([`unknown input ${unknownInput.join(', ')}`]);

  // Classed record: the shared record check decides class/environment agreement before the converter's own guards.
  let classSpec = null; let classInput = null;
  if (rest.schemaVersions !== undefined || rest.migrationVersions !== undefined) {
    const given = { evidenceClass, sourceEnvironment, executionEnvironment, snapshotId, snapshotSha256, ...rest };
    classInput = Object.fromEntries(CLASS_FIELDS.filter((k) => given[k] !== undefined).map((k) => [k, given[k]]));
    classSpec = typeof evidenceClass === 'string' && Object.hasOwn(CLASS_SPECS, evidenceClass) ? CLASS_SPECS[evidenceClass] : null;
    const cErrs = validateEvidenceClass({ ...classInput, environment: classSpec?.environment });
    if (cErrs.length) return refuse(cErrs.map((e) => `evidence class: ${e}`));
    if (!classSpec.criterionEvidence) return refuse([`evidence class: ${evidenceClass} is never criterion evidence; this converter emits criterion 10 records only`]);
  }

  // Evidence class: the class must be known, must not be a scratch/synthetic rehearsal, and must agree with the environment.
  if (!EVIDENCE_CLASSES.includes(evidenceClass)) return refuse([`evidenceClass must be one of ${EVIDENCE_CLASSES.join('|')}`]);
  if (evidenceClass === 'LOCAL_VERIFIED') return refuse(['LOCAL_VERIFIED is a local synthetic/scratch rehearsal class and is never criterion evidence; refused']);
  if (evidenceClass === 'TEST_RUNTIME_VERIFIED') return refuse(['TEST_RUNTIME_VERIFIED covers deployed TEST service behaviour; this offline snapshot-reconciliation converter cannot emit it']);
  if (sourceEnvironment !== 'TEST') return refuse(['sourceEnvironment must be TEST: only a restored TEST snapshot is approved for criterion 10; LIVE or unknown sources are refused']);
  if (typeof executionEnvironment !== 'string' || !ENV_TOKEN.test(executionEnvironment)) return refuse(['executionEnvironment must be an uppercase environment token such as LOCAL_LOOPBACK']);
  if (evidenceClass === 'TEST_SNAPSHOT_VERIFIED' && executionEnvironment !== 'LOCAL_LOOPBACK') return refuse(['TEST_SNAPSHOT_VERIFIED requires executionEnvironment LOCAL_LOOPBACK (a restored TEST snapshot in an isolated local environment, never AWS TEST runtime)']);
  if (evidenceClass === 'TEST_VERIFIED' && executionEnvironment === 'LOCAL_LOOPBACK') return refuse(['a loopback run can never carry TEST_VERIFIED; use TEST_SNAPSHOT_VERIFIED']);

  if (typeof windowRef !== 'string' || !WINDOW_REF.test(windowRef)) return refuse(['a coordinator TEST window grant is required: windowRef must be a mailbox file name like 20261228T0945Z-<from>-to-<to>-<slug>.md (no path, no traversal); a loopback restore alone is not TEST']);
  if (typeof snapshotId !== 'string' || !SNAPSHOT_ID.test(snapshotId) || snapshotId.includes('..')) return refuse(['snapshotId must be 3..200 characters of a safe object key (letters, digits, . _ : / @ + -), no whitespace or traversal']);
  if (!isHex64(snapshotSha256)) return refuse(['snapshotSha256 must be 64 lowercase hex (sha256 of the restored TEST dump object)']);
  if (!isObj(shaSet)) return refuse(['shaSet is required']);
  const shaErrs = [];
  for (const r of REQUIRED_REPOS) if (!HEX40.test(shaSet[r] ?? '')) shaErrs.push(`shaSet.${r} must be 40 lowercase hex`);
  for (const r of Object.keys(shaSet)) if (!REQUIRED_REPOS.includes(r)) shaErrs.push(`unknown repo ${r} in shaSet`);
  if (shaErrs.length) return refuse(shaErrs);
  if (runId !== undefined && (typeof runId !== 'string' || !/^[A-Za-z0-9._:-]{1,80}$/.test(runId))) return refuse(['runId must be 1..80 characters of A-Za-z0-9._:-']);

  if (!validateSnapshot(before)) { const e = snapshotErrors(before); return refuse(e.map((x) => `before: ${x}`)); }
  if (!validateSnapshot(after)) { const e = snapshotErrors(after); return refuse(e.map((x) => `after: ${x}`)); }
  if (before.harness.version !== after.harness.version) return refuse(['reports come from different tool versions']);
  if (before.harness.dbMode !== after.harness.dbMode) return refuse(['reports come from different database tool versions']);
  if (before.fixtureSha256 !== after.fixtureSha256) return refuse(['snapshots were built from different model manifests']);

  const m = snapshotMetrics(before, after);
  if (m.metrics === null) return refuse(m.errors); // unusable input: no metrics printed, exit 2
  const metrics = m.metrics; const cmp = m.comparison;
  const errs = [];
  const bad = Object.entries(metrics).filter(([, v]) => v !== 0).map(([k, v]) => `${k}=${v}`);
  if (bad.length) errs.push(`harness shows differences: ${bad.join(', ')}; no passing record is emitted`);
  if (cmp.verdict !== 'PASS') errs.push(`harness compare verdict is ${cmp.verdict}`);
  for (const f of cmp.baselineFailures ?? []) errs.push(`before integrity check failed: ${JSON.stringify(f)}`);
  for (const f of cmp.failures ?? []) errs.push(`after integrity check failed: ${JSON.stringify(f)}`);
  if (errs.length) return refuse(errs, metrics);
  if (before.tables && after.tables) {
    for (const t of Object.keys(before.tables)) {
      if (after.tables[t] && before.tables[t].digest !== after.tables[t].digest) return refuse([`table ${t} digests differ; no passing record is emitted`], metrics);
    }
  }
  if (metricsText(metrics) !== metricsText(zeroMetrics)) return refuse(['metrics are not zero; no passing record is emitted'], metrics);

  const executedAtUtc = now.toISOString().replace(/\.\d+Z$/, 'Z');
  const validUntilUtc = new Date(now.getTime() + VALIDITY_HOURS * 3600 * 1000).toISOString().replace(/\.\d+Z$/, 'Z');
  const rowsBefore = TABLE_NAMES.reduce((a, n) => a + before.tables[n].count, 0);
  const rowsAfter = TABLE_NAMES.reduce((a, n) => a + after.tables[n].count, 0);
  const beforeDigest = snapshotContentDigest(before); const afterDigest = snapshotContentDigest(after);
  const record = {
    criterion: 10,
    kind: 'MEASURED',
    environment: classSpec ? classSpec.environment : 'TEST',
    ...(classSpec ? Object.fromEntries(CLASS_FIELDS.map((k) => [k, classInput[k]])) : {}),
    command: 'node scripts/separation/identity-consent-reconcile.mjs compare before.json after.json; node scripts/separation/identity-consent-evidence.mjs convert',
    expected: metricsText(zeroMetrics),
    actual: metricsText(metrics),
    skipped: 0,
    measured: { ...metrics },
    shaSet: Object.fromEntries(REQUIRED_REPOS.map((r) => [r, shaSet[r]])),
    executedAtUtc,
    validUntilUtc,
    mockOnly: false,
    notes: `${RECORD_VERSION}; evidenceClass ${evidenceClass}; sourceEnvironment ${sourceEnvironment}; executionEnvironment ${executionEnvironment}; snapshotId ${snapshotId}; snapshotSha256 ${snapshotSha256}; before content sha256 ${beforeDigest}; after content sha256 ${afterDigest}; window grant ${windowRef}; rows before ${rowsBefore} after ${rowsAfter} across ${TABLE_NAMES.length} tables; counts and digests only, no row values`,
  };
  if (runId !== undefined) record.runId = runId;
  const rErrs = validateRecord(record);
  if (rErrs.length) return refuse(rErrs.map((e) => `record: ${e}`), metrics);
  const meta = {
    evidenceClass, sourceEnvironment, executionEnvironment, snapshotId, snapshotSha256,
    windowRef, beforeContentSha256: beforeDigest, afterContentSha256: afterDigest,
  };
  return { ok: true, errors: [], metrics, record, meta };
}

function cli(argv) {
  const [cmd, ...rest] = argv;
  const usage = 'usage: convert --before f --after f --evidence-class TEST_SNAPSHOT_VERIFIED|TEST_VERIFIED --source-environment TEST --execution-environment LOCAL_LOOPBACK --snapshot-id ID --snapshot-sha256 HEX64 --window-ref FILE.md --sha clinic=H --sha marketplace=H --sha provider-services=H [--run-id ID] [--now ISO] [--out file] [--schema-version db=V --migration-version db=V]';
  if (cmd !== 'convert') { console.error(usage); return 2; }
  const o = { sha: {} };
  const vers = { 'schema-version': [], 'migration-version': [] };
  const valueFlags = ['--before', '--after', '--run-id', '--now', '--out', '--sha', '--window-ref', '--evidence-class',
    '--source-environment', '--execution-environment', '--snapshot-id', '--snapshot-sha256', '--schema-version', '--migration-version'];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (valueFlags.includes(a) && i + 1 < rest.length && !rest[i + 1].startsWith('--')) {
      const v = rest[++i];
      const key = a.slice(2);
      if (key in vers) { const m = /^([^=]+)=(.*)$/.exec(v); if (!m || vers[key].some(([db]) => db === m[1])) { console.error(`bad or repeated ${a}`); return 2; } vers[key].push([m[1], m[2]]); continue; }
      if (a !== '--sha' && key in o) { console.error(`repeated option ${a}`); return 2; }
      if (a === '--sha') { const m = /^([a-z-]+)=(.*)$/.exec(v); if (!m || m[1] in o.sha) { console.error(`bad or repeated --sha ${a}`); return 2; } o.sha[m[1]] = m[2]; } else o[a.slice(2)] = v;
    } else { console.error(`unknown or incomplete option ${a}; ${usage}`); return 2; }
  }
  if (!o.before || !o.after) { console.error(usage); return 2; }
  if (o.now !== undefined && !ISO.test(o.now)) { console.error('--now must be an ISO UTC timestamp ending in Z'); return 2; }
  let before; let after;
  try { before = JSON.parse(readFileSync(o.before, 'utf8')); after = JSON.parse(readFileSync(o.after, 'utf8')); } catch { console.error('before or after snapshot unreadable or not JSON'); return 2; }
  const res = convert({
    before, after,
    evidenceClass: o['evidence-class'], sourceEnvironment: o['source-environment'], executionEnvironment: o['execution-environment'],
    snapshotId: o['snapshot-id'], snapshotSha256: o['snapshot-sha256'], windowRef: o['window-ref'], shaSet: o.sha,
    runId: o['run-id'], now: o.now ? new Date(o.now) : new Date(),
    ...(vers['schema-version'].length ? { schemaVersions: Object.fromEntries(vers['schema-version']) } : {}),
    ...(vers['migration-version'].length ? { migrationVersions: Object.fromEntries(vers['migration-version']) } : {}),
  });
  if (!res.ok) {
    for (const e of res.errors) console.error(`REFUSED: ${e}`);
    if (res.metrics) console.error(JSON.stringify(res.metrics));
    return res.metrics ? 1 : 2;
  }
  const text = `${JSON.stringify(res.record, null, 2)}\n`;
  if (o.out) { try { writeFileSync(o.out, text, { flag: 'wx', mode: 0o600 }); } catch { console.error('cannot create --out (exists or not writable); never overwrites'); return 2; } console.log(`${RECORD_VERSION} written ${o.out}; run ah-c2-evidence-record.mjs check next; criterion 10 not marked MET`); } else process.stdout.write(text);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = cli(process.argv.slice(2));
