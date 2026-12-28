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
//        [--exclude-tenants-file F] [--out file]   NAME holds an environment variable holding a local scratch URL
//   node scripts/separation/identity-consent-db-snapshot.mjs plan                                  print the SQL (no database touched)
//   node scripts/separation/identity-consent-reconcile.mjs compare before.json after.json           exit 0 equal, 1 differences, 2 usage
// --scope-file {Model:[ids]} limits the 'source without replica' count to those ids; the default is STRICT (every replicated source row needs a replica).
// --exclude-tenants-file F (ruling R9.1/R9.2/R9.4, Q-503, B1): F is kept OUTSIDE every git repository and holds a JSON list of tenant/org ids
//   (or {"tenantIds":[...]}). It is never copied into the output. Only its sha256 and per-table excluded row counts and digests are recorded
//   (numbers and hex only; no id, name or path). Rows are matched only through TABLE_LINK_MAP, the declared per-table org/tenant and subject
//   link map derived from the real platform schema at Marketplace head 2ca9684c. No tenantId or subject field name is assumed outside that map.
//   Fail closed (exit 2, nothing written, no value echoed): a row with none of its table's declared link columns present; no declared
//   org-to-subject path for subject-holding tables; no row linking the excluded tenant/org ids to any subject; a zero-row filter (void proof);
//   or a kept row linked to an excluded tenant/org id or excluded subject (keptRowsLinkedToExcluded must be 0).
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
export const LINK_MAP_SOURCE_PIN = '2ca9684c';
const IDENT = /^[A-Za-z][A-Za-z0-9_]*$/;
const SENSITIVE_ROW_FIELDS = new Set(['id', 'sub', 'subject', 'subjectId', 'patientId', 'patientProfileId', 'userId', 'relatedSub', 'grantee', 'sourceId', 'phone', 'email', 'name', 'nameEn', 'nameAr', 'displayName', 'externalRef']);
const MAX_SCOPE_TENANTS = 10000;
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Declared per-table link map (B1/R9.4), read from the real platform schema:
// mshall/kiorly-marketplace apps/api/prisma/schema.prisma at head 2ca9684c (repository contract; not read at runtime).
// orgColumns: tenant/organisation link columns; subjectColumns: subject link columns. A column is declared once, per table.
// ReplicaRecord is the payload-limited replica table: its source is identified by model + sourceIdColumns and its payload may carry sub fields.
const RAW_LINK_MAP = {
  AuthSession: { orgColumns: [], subjectColumns: ['sub'] },
  CareFamilyGrant: { orgColumns: [], subjectColumns: ['ownerSub', 'memberSub'] },
  ConsentRecord: { orgColumns: [], subjectColumns: ['sub'] },
  Dependant: { orgColumns: [], subjectColumns: ['guardianSub'] },
  FamilyAuthority: { orgColumns: [], subjectColumns: ['ownerSub', 'holderSub'] },
  IdentityAccountClaim: { orgColumns: ['facilityId'], subjectColumns: ['intendedSub', 'claimedBy'] },
  IdentityAccountDispute: { orgColumns: [], subjectColumns: ['practitionerId', 'raisedBy'] },
  IdentityChangeEvent: { orgColumns: [], subjectColumns: ['subjectId', 'actor'] },
  IdentityCredential: { orgColumns: [], subjectColumns: ['subjectId'] },
  IdentityDispute: { orgColumns: [], subjectColumns: ['entityId', 'openedBy'] },
  IdentityDuplicateCandidate: { orgColumns: [], subjectColumns: ['aId', 'bId'] },
  IdentityMapping: { orgColumns: ['sourceOrgRef'], subjectColumns: ['canonicalId', 'originalCanonicalId', 'localId'] },
  IdentityMergeRecord: { orgColumns: [], subjectColumns: ['sourceId', 'targetId', 'undoneBy'] },
  IdentityMigrationItem: { orgColumns: ['sourceOrgRef'], subjectColumns: ['localId'] },
  IdentityMigrationRun: { orgColumns: [], subjectColumns: ['createdBy'] },
  IdentityNotice: { orgColumns: [], subjectColumns: ['recipientId'] },
  IdentityOrgUnit: { orgColumns: ['organizationId'], subjectColumns: [] },
  IdentityProposal: { orgColumns: [], subjectColumns: ['proposedBy', 'decidedBy'] },
  IdentityRelationship: { orgColumns: ['branchId'], subjectColumns: ['sourceId', 'targetId', 'requestedBy', 'decidedBy'] },
  IdentityReviewItem: { orgColumns: [], subjectColumns: ['subjectId', 'resolvedBy'] },
  NotificationPreference: { orgColumns: [], subjectColumns: ['sub'] },
  PassportApproval: { orgColumns: ['providerOrgId'], subjectColumns: ['subjectSub'] },
  PassportShareEvent: { orgColumns: ['providerOrgId'], subjectColumns: ['subjectSub'] },
  PassportShareGrant: { orgColumns: ['providerOrgId'], subjectColumns: ['subjectSub'] },
  PassportTokenIssue: { orgColumns: ['redeemedByOrgId'], subjectColumns: ['subjectSub'] },
  PassportV2HubDelivery: { orgColumns: ['costCentre'], subjectColumns: [] },
  PassportV2HubEvent: { orgColumns: ['orgRef'], subjectColumns: ['recipientRef', 'entityRef'] },
  PatientProfile: { orgColumns: [], subjectColumns: ['sub'] },
  ProviderOtp: { orgColumns: ['tenantId'], subjectColumns: [] },
  WorkforceIdentity: { orgColumns: [], subjectColumns: ['accountSub'] },
  RecordShareConsent: { orgColumns: [], subjectColumns: ['sub'] },
  GrowthVisitorConsent: { orgColumns: [], subjectColumns: ['id'] },
  Pv2PublicationConsent: { orgColumns: ['facilityId'], subjectColumns: ['practitionerId'] },
  PatientNoticePreference: { orgColumns: [], subjectColumns: ['sub'] },
  ReferralIdentitySignal: { orgColumns: [], subjectColumns: ['sub'] },
  IdentityRegistration: { orgColumns: [], subjectColumns: ['entityId', 'createdBy'] },
  KiorlyPatientLink: { orgColumns: ['clinicId'], subjectColumns: ['sub'] },
  PatientAddress: { orgColumns: [], subjectColumns: ['sub'] },
  ReplicaRecord: { orgColumns: [], subjectColumns: [], sourceModelColumn: 'model', sourceIdColumns: ['recordId', 'sourceId'], payloadSubjectColumns: ['sub', 'subjectSub', 'guardianSub', 'ownerSub', 'memberSub', 'holderSub', 'intendedSub', 'accountSub'] },
};
const freezeEntry = (e) => Object.freeze({
  ...e,
  orgColumns: Object.freeze(e.orgColumns),
  subjectColumns: Object.freeze(e.subjectColumns),
  ...(e.sourceIdColumns ? { sourceIdColumns: Object.freeze(e.sourceIdColumns) } : {}),
  ...(e.payloadSubjectColumns ? { payloadSubjectColumns: Object.freeze(e.payloadSubjectColumns) } : {}),
});
export const TABLE_LINK_MAP = Object.freeze(Object.fromEntries(Object.entries(RAW_LINK_MAP).map(([name, e]) => [name, freezeEntry(e)])));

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

/** Load the private tenant/org-id scope file (R9.1). Returns {tenantIds, sha256} only; never records the path or echoes an id. */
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

const tableNames = (models) => [...models.models.map((m) => m.name), models.replicaTable.name];

/** Validate the declared link map against the model manifest; fail closed when a subject-holding table has no org-to-subject path. */
export function validateDeclaredLinkMap(models = loadModels(), linkMap = TABLE_LINK_MAP) {
  if (!linkMap || typeof linkMap !== 'object') throw new Error('tenant exclusion refused: declared link map missing');
  const names = tableNames(models).sort();
  const keys = Object.keys(linkMap).sort();
  if (keys.length !== names.length || keys.some((k, i) => k !== names[i])) throw new Error('tenant exclusion refused: declared link map does not match the model manifest');
  const subjectTables = []; const linkTables = [];
  for (const name of names) {
    const e = linkMap[name];
    if (!e || !Array.isArray(e.orgColumns) || !Array.isArray(e.subjectColumns)) throw new Error(`tenant exclusion refused: table ${name} has an invalid declared link map`);
    if (e.orgColumns.some((c) => typeof c !== 'string' || !c) || e.subjectColumns.some((c) => typeof c !== 'string' || !c)) throw new Error(`tenant exclusion refused: table ${name} has an invalid declared link map`);
    if (e.subjectColumns.length) subjectTables.push(name);
    if (e.orgColumns.length && e.subjectColumns.length) linkTables.push(name);
  }
  if (subjectTables.length && linkTables.length === 0) throw new Error('tenant exclusion refused: no subject-to-tenant path is declared for tables holding subjects');
  return { subjectTables, linkTables };
}

function flattened(value) {
  if (typeof value === 'string') return value.length ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(flattened);
  return [];
}

function columnValues(row, columns) {
  const out = [];
  if (!row || typeof row !== 'object') return out;
  for (const c of columns) if (Object.hasOwn(row, c)) out.push(...flattened(row[c]));
  return out;
}

function linkColumns(name, entry, replicaName) {
  const cols = [...(entry.orgColumns ?? []), ...(entry.subjectColumns ?? [])];
  if (name === replicaName) {
    for (const c of entry.sourceIdColumns ?? []) cols.push(c);
    if ((entry.payloadSubjectColumns ?? []).length) cols.push('payload');
  }
  return cols;
}

/** Rows of a table with data must carry at least one declared link column key (schema drift / wrong table fails closed). */
function assertRowsDeclareLinks(tables, linkMap, models) {
  const replicaName = models.replicaTable.name;
  for (const [name, rows] of Object.entries(tables)) {
    const entry = linkMap[name];
    if (!entry) throw new Error(`tenant exclusion refused: table ${name} is not in the declared link map`);
    if (!Array.isArray(rows)) throw new Error(`tenant exclusion refused: table ${name} rows are malformed`);
    const cols = linkColumns(name, entry, replicaName);
    for (const row of rows) {
      if (!row || typeof row !== 'object') throw new Error(`tenant exclusion refused: table ${name} has a malformed row`);
      if (!cols.some((c) => Object.hasOwn(row, c))) throw new Error(`tenant exclusion refused: table ${name} has rows but none of its declared link columns are present`);
    }
  }
}

/**
 * Pure declared-map tenant exclusion (B1). A row is matched only through the declared org/subject columns of its table:
 * a tenant/org id matched anywhere declares the row excluded and seeds the excluded-subject set from that row's declared
 * subject columns; every row carrying an excluded tenant/org id or excluded subject in a declared link column is removed;
 * replica rows follow their excluded source record or payload subject. No column name is hard-coded here.
 */
export function applyTenantExclusion(tables, tenantIds, models = loadModels(), linkMap = TABLE_LINK_MAP) {
  const tenantSet = new Set(Array.isArray(tenantIds) ? tenantIds : []);
  const names = Object.keys(tables);
  const replicaName = models.replicaTable.name;
  const { subjectTables } = validateDeclaredLinkMap(models, linkMap);
  assertRowsDeclareLinks(tables, linkMap, models);
  const excludedSubjects = new Set();
  let anyTenantMatch = false;
  for (const name of names) {
    if (name === replicaName) continue;
    const entry = linkMap[name];
    const subjectCols = entry.subjectColumns ?? [];
    for (const row of tables[name] ?? []) {
      const vals = columnValues(row, [...(entry.orgColumns ?? []), ...subjectCols]);
      if (vals.some((v) => tenantSet.has(v))) {
        anyTenantMatch = true;
        for (const s of columnValues(row, subjectCols)) if (!tenantSet.has(s)) excludedSubjects.add(s);
      }
    }
  }
  const anySubjectRows = subjectTables.some((name) => (tables[name] ?? []).length > 0);
  if (anyTenantMatch && anySubjectRows && excludedSubjects.size === 0) throw new Error('tenant exclusion refused: no table links the excluded tenant ids to any subject');
  const excluded = {}; const kept = {};
  const excludedRows = new Set();
  for (const name of names) { excluded[name] = []; kept[name] = []; }
  const add = (name, row) => { excluded[name].push(row); excludedRows.add(row); };
  const matches = (v) => tenantSet.has(v) || excludedSubjects.has(v);
  // Non-replica tables: exclude any row carrying an excluded tenant/org id or an excluded subject in a declared link column.
  for (const name of names) {
    if (name === replicaName) continue;
    const entry = linkMap[name];
    const cols = [...(entry.orgColumns ?? []), ...(entry.subjectColumns ?? [])];
    for (const row of tables[name] ?? []) {
      if (columnValues(row, cols).some(matches)) add(name, row); else kept[name].push(row);
    }
  }
  const excludedSourceIds = new Map();
  for (const name of names) {
    if (name === replicaName) continue;
    const ids = new Set(excluded[name].map((r) => r?.id).filter((v) => typeof v === 'string' && v.length));
    if (ids.size) excludedSourceIds.set(name, ids);
  }
  // Replicas: excluded when their source record is excluded, or when their top-level/payload declared columns match.
  const rep = linkMap[replicaName];
  const modelCol = rep.sourceModelColumn ?? 'model';
  const sourceIdCols = rep.sourceIdColumns ?? [];
  const payloadSubCols = rep.payloadSubjectColumns ?? [];
  for (const row of tables[replicaName] ?? []) {
    let hit = false;
    const srcIds = excludedSourceIds.get(row?.[modelCol]);
    if (srcIds) for (const c of sourceIdCols) { const v = row[c]; if (typeof v === 'string' && srcIds.has(v)) { hit = true; break; } }
    if (!hit && row?.payload && typeof row.payload === 'object') {
      for (const c of payloadSubCols) { const v = row.payload[c]; if (typeof v === 'string' && matches(v)) { hit = true; break; } }
    }
    if (!hit) hit = columnValues(row, [...(rep.orgColumns ?? []), ...(rep.subjectColumns ?? [])]).some(matches);
    if (hit) add(replicaName, row); else kept[replicaName].push(row);
  }
  const inputRows = names.reduce((a, n) => a + (tables[n] ?? []).length, 0);
  const excludedCount = names.reduce((a, n) => a + excluded[n].length, 0);
  return { kept, excluded, excludedSubjects, excludedSourceIds, totals: { inputRows, excludedRows: excludedCount, remainingRows: inputRows - excludedCount } };
}

/** Runtime post-check (B1 request 4): count kept rows still carrying an excluded tenant/org id or subject in a declared link column. */
export function countKeptRowsLinkedToExcluded(keptTables, excludedTenantIds, excludedSubjects, excludedSourceIds = new Map(), models = loadModels(), linkMap = TABLE_LINK_MAP) {
  const tenantSet = new Set(Array.isArray(excludedTenantIds) ? excludedTenantIds : []);
  const subjectSet = excludedSubjects instanceof Set ? excludedSubjects : new Set(excludedSubjects ?? []);
  const replicaName = models.replicaTable.name;
  const matches = (v) => tenantSet.has(v) || subjectSet.has(v);
  let count = 0;
  for (const [name, rows] of Object.entries(keptTables)) {
    if (!Array.isArray(rows)) continue;
    const entry = linkMap[name];
    if (!entry) continue;
    if (name === replicaName) {
      const modelCol = entry.sourceModelColumn ?? 'model';
      for (const row of rows) {
        let hit = false;
        const srcIds = excludedSourceIds instanceof Map ? excludedSourceIds.get(row?.[modelCol]) : undefined;
        if (srcIds) for (const c of entry.sourceIdColumns ?? []) { const v = row[c]; if (typeof v === 'string' && srcIds.has(v)) { hit = true; break; } }
        if (!hit && row?.payload && typeof row.payload === 'object') {
          for (const c of entry.payloadSubjectColumns ?? []) { const v = row.payload[c]; if (typeof v === 'string' && matches(v)) { hit = true; break; } }
        }
        if (!hit) hit = columnValues(row, [...(entry.orgColumns ?? []), ...(entry.subjectColumns ?? [])]).some(matches);
        if (hit) count++;
      }
    } else {
      const cols = [...(entry.orgColumns ?? []), ...(entry.subjectColumns ?? [])];
      for (const row of rows) if (columnValues(row, cols).some(matches)) count++;
    }
  }
  return count;
}

/** Nonzero post-check is a refusal: exit 2, nothing written, the number only (no id/name echoed). */
export function assertExclusionPostCheck(count) {
  if (count !== 0) throw new Error(`tenant exclusion post-check failed: keptRowsLinkedToExcluded=${Number(count)}`);
}

const digestRows = (rows) => sha256hex([...rows].sort((a, b) => cmp(String(a?.id), String(b?.id))).map((r) => sha256hex(canonical(r))).join(''));

/** R9.2 proof: per table, the excluded set's row count and ordered digest. Numbers and hex only; no id, name or path. */
export function buildExclusionProof(allTables, keptTables, scopeFileSha256, models = loadModels()) {
  if (typeof scopeFileSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(scopeFileSha256)) throw new Error('tenant exclusion proof needs the private scope file sha256');
  const names = tableNames(models).filter((n) => Array.isArray(allTables[n]));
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
export function snapshotFromTables(allTables, { label = 'scratch', models = loadModels(), scope = undefined, tenantExclusion = undefined, linkMap = TABLE_LINK_MAP } = {}) {
  let tables = allTables;
  let proof;
  if (tenantExclusion) {
    const applied = applyTenantExclusion(allTables, tenantExclusion.tenantIds, models, linkMap);
    tables = applied.kept;
    proof = buildExclusionProof(allTables, tables, tenantExclusion.sha256, models);
    const keptLinked = countKeptRowsLinkedToExcluded(tables, tenantExclusion.tenantIds, applied.excludedSubjects, applied.excludedSourceIds, models, linkMap);
    proof.keptRowsLinkedToExcluded = keptLinked;
    assertExclusionPostCheck(keptLinked);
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

function declaredSensitiveKeys() {
  const keys = new Set(SENSITIVE_ROW_FIELDS);
  for (const e of Object.values(TABLE_LINK_MAP)) {
    for (const c of [...e.orgColumns, ...e.subjectColumns, ...(e.sourceIdColumns ?? []), ...(e.payloadSubjectColumns ?? [])]) keys.add(c);
  }
  return keys;
}
const SENSITIVE_KEYS = declaredSensitiveKeys();

function collectSensitive(value, key, out) {
  if (typeof value === 'string') { if (SENSITIVE_KEYS.has(key) && value.length >= 4) out.push(value); return; }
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
