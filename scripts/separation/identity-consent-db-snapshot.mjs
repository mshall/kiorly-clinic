#!/usr/bin/env node
// AH-C2 criterion 10, database mode (W772). Reads the 38 identity and consent models plus the replica table from a LOCAL SCRATCH PostgreSQL
// (a restored copy or a dry split) in one READ ONLY transaction, builds the same dataset shape the in-memory harness uses, and calls the same
// `snapshot()` of `identity-consent-reconcile.mjs`. The output file is therefore comparable with `identity-consent-reconcile.mjs compare`.
//
// Output carries counts and digests only (never a row value, subject id, tenant id, phone or name; the privacy scan below checks the written text).
// Tenant partition labels are pseudonymous hashes of the tenant id.
// LABELS: BUILT and FIXTURE_TESTED. A run on a scratch copy proves nothing about TEST or LIVE; criterion 10 is NEVER marked MET here.
//
// Usage:
//   node scripts/separation/identity-consent-db-snapshot.mjs snapshot --url-env NAME [--label L] [--scope-file f]
//        [--exclude-tenants-file F] [--out file]   NAME holds a local scratch URL
//   node scripts/separation/identity-consent-db-snapshot.mjs plan                                  print the SQL (no database touched)
//   node scripts/separation/identity-consent-reconcile.mjs compare before.json after.json           exit 0 equal, 1 differences, 2 usage
// --scope-file {Model:[ids]} limits the 'source without replica' count to those ids; the default is STRICT (every replicated source row needs a replica).
// --exclude-tenants-file F (ruling R9.1/R9.2, Q-503): F is kept OUTSIDE every git repository and holds a JSON list of tenant ids
//   (or {"tenantIds":[...]}). It is never copied into the output. Only its sha256 and per-table excluded row counts and digests are recorded
//   (numbers and hex only; no id, name or path). Rows are excluded by tenantId, and rows of the excluded tenants' subjects are excluded
//   from bucket-partitioned tables and replicas as well. If the filter removes 0 rows the proof is VOID (exit 2, nothing written).
//   R9.4: the C10 BEFORE scope is the platform restore only; run in STRICT replica mode (omit --scope-file) until the coordinator table-list DOC.
// Exit: 0 snapshot written and every in-snapshot check clean, 1 snapshot written but a check failed (orphans, replica drift, duplicate pk), 2 usage, refused URL or missing model.
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { snapshot, missingModels, checkFailures, HARNESS_VERSION } from './identity-consent-reconcile.mjs';
import { canonical, loadModels, sha256hex } from './identity-consent-seed.mjs';
import { runReadOnlyPsql } from './scratch-db-guard.mjs';

export const DB_TOOL_VERSION = '1.1.0-w772';
export const EXCLUSION_METHOD = 'tenant-exclusion/v1';
const IDENT = /^[A-Za-z][A-Za-z0-9_]*$/;
const PRIMARY_SUBJECT_FIELDS = Object.freeze(['sub', 'subject', 'subjectId', 'patientId', 'patientProfileId', 'userId']);
const SECONDARY_SUBJECT_FIELDS = Object.freeze(['relatedSub', 'grantee']);
const SENSITIVE_ROW_FIELDS = new Set(['id', 'sub', 'subject', 'subjectId', 'patientId', 'patientProfileId', 'userId', 'relatedSub', 'grantee', 'sourceId', 'phone', 'email', 'name', 'displayName', 'externalRef']);
const MAX_SCOPE_TENANTS = 10000;
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Statements for every model name plus the replica table. A table that does not exist emits nothing (reported as missing, exit 2). */
export function buildStatements(models = loadModels()) {
  const names = [...models.models.map((m) => m.name), models.replicaTable.name];
  return names.map((n) => {
    if (!IDENT.test(n)) throw new Error('unsafe table name in the fixture');
    return `SELECT format($q$SELECT 'R|%1$s|' || coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb)::text FROM public.%1$I t$q$, '${n}') WHERE to_regclass('public."${n}"') IS NOT NULL \\gexec`;
  });
}

export function parseRows(stdout, models = loadModels()) {
  const known = new Set([...models.models.map((m) => m.name), models.replicaTable.name]);
  const tables = {};
  for (const line of stdout.split('\n')) {
    const m = /^R\|([A-Za-z][A-Za-z0-9_]*)\|(.*)$/.exec(line);
    if (!m || !known.has(m[1])) continue;
    try { tables[m[1]] = JSON.parse(m[2]); } catch { throw new Error('unparseable psql output'); }
  }
  return tables;
}

function insideGitRepo(realFile) {
  let dir = dirname(realFile);
  for (;;) {
    if (existsSync(join(dir, '.git'))) return true;
    const parent = dirname(dir);
    if (parent === dir) return false;
    dir = parent;
  }
}

/** Load the private tenant-id scope file (R9.1). Returns {tenantIds, sha256} only; never records the path or echoes an id. */
export function loadTenantExclusionFile(filePath) {
  if (typeof filePath !== 'string' || filePath.length === 0) throw new Error('tenant exclusion file path missing');
  let real; let st;
  try { real = realpathSync(resolve(filePath)); } catch { throw new Error('tenant exclusion file is missing or unreadable'); }
  try { st = statSync(real); } catch { throw new Error('tenant exclusion file is missing or unreadable'); }
  if (!st.isFile()) throw new Error('tenant exclusion file is not a regular file');
  if (insideGitRepo(real)) throw new Error('refused: tenant exclusion file must be kept outside every git repository');
  let bytes;
  try { bytes = readFileSync(real); } catch { throw new Error('tenant exclusion file is missing or unreadable'); }
  let parsed;
  try { parsed = JSON.parse(bytes.toString('utf8')); } catch { throw new Error('tenant exclusion file is not valid JSON'); }
  let list;
  if (Array.isArray(parsed)) list = parsed;
  else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.keys(parsed).length === 1 && Array.isArray(parsed.tenantIds)) list = parsed.tenantIds;
  else throw new Error('tenant exclusion file must hold a JSON list of tenant ids or {"tenantIds":[...]}');
  if (list.length === 0) throw new Error('tenant exclusion file contains no tenant ids');
  if (list.length > MAX_SCOPE_TENANTS) throw new Error('tenant exclusion file holds too many tenant ids');
  const seen = new Set();
  for (const v of list) {
    if (typeof v !== 'string' || v.length === 0 || v.length > 256 || v.trim() !== v) throw new Error('tenant exclusion file tenant ids must be non-empty strings without surrounding whitespace');
    if (seen.has(v)) throw new Error('tenant exclusion file contains a duplicate tenant id');
    seen.add(v);
  }
  return { tenantIds: [...list], sha256: createHash('sha256').update(bytes).digest('hex') };
}

/**
 * Pure tenant-exclusion filter (R9.1/R9.2). A row is excluded when its tenantId is in the scope list, or when it is linked
 * (primary or secondary subject reference, bucket partition key, or replica source/payload) to a subject of an excluded tenant.
 * Returns {kept, excluded, totals} with all row arrays; no identifier is serialized by the proof builder below.
 */
export function applyTenantExclusion(tables, tenantIds, models = loadModels()) {
  const tenantSet = new Set(Array.isArray(tenantIds) ? tenantIds : []);
  const names = Object.keys(tables);
  const modelByName = new Map(models.models.map((m) => [m.name, m]));
  const replicaName = models.replicaTable.name;
  const excluded = {}; const kept = {};
  const excludedSubjects = new Set();
  const excludedRows = new Set();
  const add = (name, row) => { excluded[name].push(row); excludedRows.add(row); };
  for (const name of names) {
    if (!Array.isArray(tables[name])) throw new Error('tenant exclusion expects an array of rows per table');
    excluded[name] = []; kept[name] = [];
  }
  // Pass 1: direct tenant matches are excluded. The authoritative subject-to-tenant link is PatientProfile:
  // its rows seed the excluded-subject set, so a cross-tenant link row never pulls another tenant's whole profile in.
  // A primary subject of a directly excluded row is seeded only when no PatientProfile owns it (orphan subject).
  const profileTenant = new Map();
  for (const p of tables.PatientProfile ?? []) if (p && typeof p === 'object' && typeof p.id === 'string') profileTenant.set(p.id, p.tenantId);
  for (const name of names) {
    if (name === replicaName) continue;
    for (const row of tables[name]) {
      if (row && typeof row === 'object' && tenantSet.has(row.tenantId)) {
        add(name, row);
        if (name === 'PatientProfile') {
          if (typeof row.id === 'string' && row.id.length) excludedSubjects.add(row.id);
          for (const f of PRIMARY_SUBJECT_FIELDS) if (typeof row[f] === 'string' && row[f].length) excludedSubjects.add(row[f]);
        } else {
          for (const f of PRIMARY_SUBJECT_FIELDS) {
            const v = row[f];
            if (typeof v === 'string' && v.length && !profileTenant.has(v)) excludedSubjects.add(v);
          }
        }
      }
    }
  }
  // Pass 2: rows linked to an excluded tenant's subject (bucket-partitioned tables, other tenants' references to that
  // subject, and PatientProfile itself if only its subject id matched). Secondary references exclude the referencing row
  // only; they never expand the excluded-subject set into another tenant.
  for (const name of names) {
    if (name === replicaName) continue;
    const model = modelByName.get(name);
    for (const row of tables[name]) {
      if (excludedRows.has(row) || !row || typeof row !== 'object') continue;
      let hit = false;
      for (const f of PRIMARY_SUBJECT_FIELDS) if (excludedSubjects.has(row[f])) { hit = true; break; }
      if (!hit) for (const f of SECONDARY_SUBJECT_FIELDS) if (excludedSubjects.has(row[f])) { hit = true; break; }
      if (!hit && model && model.partition === 'bucket' && excludedSubjects.has(row.sub ?? row.id)) hit = true;
      if (!hit && name === 'PatientProfile' && excludedSubjects.has(row.id)) hit = true;
      if (hit) add(name, row);
    }
  }
  // Pass 3: replicas of excluded source rows, and replicas whose payload references an excluded subject.
  const excludedSourceIds = new Map();
  for (const name of names) {
    if (name === replicaName) continue;
    if (excluded[name].length) excludedSourceIds.set(name, new Set(excluded[name].map((r) => r.id)));
  }
  for (const row of tables[replicaName] ?? []) {
    if (excludedRows.has(row) || !row || typeof row !== 'object') continue;
    let hit = tenantSet.has(row.tenantId);
    if (!hit && excludedSourceIds.get(row.model)?.has(row.sourceId)) hit = true;
    const payload = row.payload;
    if (!hit && payload && typeof payload === 'object') {
      for (const f of PRIMARY_SUBJECT_FIELDS) if (excludedSubjects.has(payload[f])) { hit = true; break; }
      if (!hit && row.model === 'PatientProfile' && (excludedSubjects.has(payload.id) || excludedSubjects.has(payload.sub))) hit = true;
    }
    if (hit) add(replicaName, row);
  }
  for (const name of names) for (const row of tables[name]) if (!excludedRows.has(row)) kept[name].push(row);
  const inputRows = names.reduce((a, n) => a + tables[n].length, 0);
  const excludedCount = names.reduce((a, n) => a + excluded[n].length, 0);
  return { kept, excluded, totals: { inputRows, excludedRows: excludedCount, remainingRows: inputRows - excludedCount } };
}

const digestRows = (rows) => sha256hex([...rows].sort((a, b) => cmp(String(a?.id), String(b?.id))).map((r) => sha256hex(canonical(r))).join(''));

/** R9.2 proof: per table, the excluded set's row count and ordered digest. Numbers and hex only; no id, name or path. */
export function buildExclusionProof(allTables, keptTables, scopeFileSha256, models = loadModels()) {
  if (typeof scopeFileSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(scopeFileSha256)) throw new Error('tenant exclusion proof needs the private scope file sha256');
  const names = [...models.models.map((m) => m.name), models.replicaTable.name].filter((n) => Array.isArray(allTables[n]));
  const tables = {};
  let total = 0;
  for (const name of names) {
    const keptSet = new Set(keptTables[name] ?? []);
    const ex = allTables[name].filter((r) => !keptSet.has(r));
    total += ex.length;
    tables[name] = { excludedCount: ex.length, excludedDigest: digestRows(ex) };
  }
  return { method: EXCLUSION_METHOD, scopeFileSha256, excludedRows: total, tables };
}

/** Build the snapshot from already parsed rows (pure; used by the DB path and by offline tests). */
export function snapshotFromTables(allTables, { label = 'scratch', models = loadModels(), scope = undefined, tenantExclusion = undefined } = {}) {
  let tables = allTables;
  let proof;
  if (tenantExclusion) {
    const applied = applyTenantExclusion(allTables, tenantExclusion.tenantIds, models);
    tables = applied.kept;
    proof = buildExclusionProof(allTables, tables, tenantExclusion.sha256, models);
    if (proof.excludedRows === 0) throw new Error('tenant exclusion proof is void: the filter removed 0 rows');
  }
  const snap = snapshot({ tables, meta: { seed: null, replicationScope: scope } }, { models });
  snap.harness = { name: 'identity-consent-reconcile', version: HARNESS_VERSION, dbMode: DB_TOOL_VERSION };
  snap.label = `SCRATCH_RUN (${label}): counts and digests of a local scratch PostgreSQL; not TEST, not LIVE, criterion 10 not MET`;
  if (proof) snap.exclusion = proof;
  return { snap, tables, allTables };
}

export function snapshotFromDatabase(url, { label = 'scratch', models = loadModels(), scope = undefined, tenantExclusion = undefined } = {}) {
  const allTables = parseRows(runReadOnlyPsql(url, buildStatements(models)), models);
  return snapshotFromTables(allTables, { label, models, scope, tenantExclusion });
}

function collectSensitive(value, key, out) {
  if (typeof value === 'string') { if (SENSITIVE_ROW_FIELDS.has(key) && value.length >= 4) out.push(value); return; }
  if (Array.isArray(value)) { for (const v of value) collectSensitive(v, key, out); return; }
  if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) collectSensitive(v, k, out);
}

/** Reject an output that carries a row id/name/value or an excluded tenant id (defence in depth: output is counts and digests only). */
export function assertNoRowValues(text, tables, extraValues = []) {
  for (const rows of Object.values(tables)) for (const r of rows) {
    const values = [];
    collectSensitive(r, '', values);
    for (const v of values) if (text.includes(v)) throw new Error('privacy scan failed: a row value reached the output');
  }
  for (const v of extraValues) if (typeof v === 'string' && v.length >= 4 && text.includes(v)) throw new Error('privacy scan failed: an excluded tenant id reached the output');
}

const arg = (argv, n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }, env = process.env) {
  const [cmd] = argv;
  if (cmd === 'plan') { io.out(`${buildStatements().join('\n')}\n`); return 0; }
  if (cmd === 'snapshot') {
    const name = arg(argv, '--url-env');
    if (!name || !env[name]) { io.err('usage: snapshot --url-env NAME [--label L] [--scope-file f] [--exclude-tenants-file F] [--out file]  (NAME must be an environment variable holding a local scratch URL)\n'); return 2; }
    let snap; let allTables;
    let scope;
    const sf = arg(argv, '--scope-file');
    if (sf) { try { scope = JSON.parse(readFileSync(sf, 'utf8')); } catch { io.err('usage error: cannot read or parse --scope-file\n'); return 2; } }
    let tenantExclusion;
    if (argv.includes('--exclude-tenants-file')) {
      const ef = arg(argv, '--exclude-tenants-file');
      if (!ef) { io.err('usage error: --exclude-tenants-file requires a path outside every git repository\n'); return 2; }
      try {
        const parsed = loadTenantExclusionFile(ef);
        tenantExclusion = { tenantIds: parsed.tenantIds, sha256: parsed.sha256 };
      } catch (e) { io.err(`${String(e.message)}\n`); return 2; }
    }
    try { ({ snap, allTables } = snapshotFromDatabase(env[name], { label: arg(argv, '--label') ?? 'scratch', scope, tenantExclusion })); } catch (e) { io.err(`${String(e.message).replace(/postgres(ql)?:\/\/\S+/g, '<url>')}\n`); return 2; }
    if (missingModels(snap).length) { io.err(`manifest model missing from the database: ${missingModels(snap).join(', ')}\n`); return 2; }
    const text = `${JSON.stringify(snap, null, 2)}\n`;
    try { assertNoRowValues(text, allTables, tenantExclusion?.tenantIds ?? []); } catch (e) { io.err(`${e.message}\n`); return 2; }
    const out = arg(argv, '--out');
    if (out) { writeFileSync(out, text); chmodSync(out, 0o600); } else io.out(text);
    return checkFailures(snap).length ? 1 : 0;
  }
  io.err('usage: identity-consent-db-snapshot.mjs snapshot --url-env NAME [--label L] [--scope-file f] [--exclude-tenants-file F] [--out file] | plan\n');
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
