// AH-C2 criterion 10: synthetic seed for the identity and consent reconcile harness (task T1).
// FIXTURE only: seeded generator, in-memory rows, 0 real values, 0 credentials, no network.
// Every name, phone and subject id is pattern-generated and marked synthetic.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const DEFAULT_SEED = 20261227;
export const FIXTURE_PATH = new URL('./fixtures/identity-consent-models.json', import.meta.url);

export function sha256hex(text) {
  return createHash('sha256').update(text).digest('hex');
}

/** Stable JSON: object keys sorted, arrays kept in order. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value === undefined ? null : value);
}

export function loadModels() {
  const text = readFileSync(FIXTURE_PATH, 'utf8');
  const models = JSON.parse(text);
  models.fixtureSha256 = sha256hex(text);
  return models;
}

/** 16 buckets from the first byte of sha256(sub), as in the plan section 4. */
export function bucket16(key) {
  return createHash('sha256').update(String(key), 'utf8').digest()[0] % 16;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Project a source row to the fields the port contract allows a replica to hold. */
export function projectReplica(model, row, models = loadModels()) {
  const fields = models.replicaContract.fields[model];
  const out = {};
  for (const f of fields) out[f] = row[f] === undefined ? null : row[f];
  return out;
}

export function cloneDataset(ds) {
  return structuredClone(ds);
}

const pad = (n, w) => String(n).padStart(w, '0');
const BASE_MS = Date.UTC(2026, 0, 1); // SIMULATED clock origin, never the wall clock
const iso = (minutes) => new Date(BASE_MS + minutes * 60000).toISOString();

export const COUNTS = Object.freeze({
  tenants: 3, subjects: 200, dependants: 40, mappings: 20, relationships: 20, familyGrants: 10, replicasPerModel: 12,
  revokedAfterGrant: 10, tiePairs: 5, fillerPerModel: 5, marketplaceConsentPerModel: 8, providerRows: 10,
});

export function generateDataset({ seed = DEFAULT_SEED, models = loadModels() } = {}) {
  const rnd = mulberry32(seed);
  const tenants = Array.from({ length: COUNTS.tenants }, (_, i) => `ten-${i}`);
  const tables = {};
  for (const m of models.models) tables[m.name] = [];
  tables[models.replicaTable.name] = [];
  const P = models.purposes;
  const subs = Array.from({ length: COUNTS.subjects }, (_, i) => `syn-sub-${pad(i, 4)}`);
  const tenantOf = (i) => tenants[i % tenants.length];

  subs.forEach((id, i) => tables.PatientProfile.push({
    id, tenantId: tenantOf(i), name: `Synthetic Person ${pad(i, 4)}`, phone: `+999-000-${pad(i * 37 + 1, 7)}`,
    status: i % 17 === 0 ? 'INACTIVE' : 'ACTIVE', version: 1, createdAt: iso(i),
  }));
  for (let i = 0; i < COUNTS.dependants; i++) {
    tables.Dependant.push({ id: `syn-dep-${pad(i, 4)}`, tenantId: tenantOf(i), sub: subs[i], displayName: `Synthetic Dependant ${pad(i, 4)}`, version: 1, createdAt: iso(i) });
  }

  // Consent rows: 3 to 6 distinct purposes per subject; pair and tie subjects get their special rows.
  const pairPurpose = 'PROVIDER_SHARING';
  const tiePurpose = 'MARKETING';
  let n = 0;
  const addConsent = (row) => tables.ConsentRecord.push(row);
  subs.forEach((sub, i) => {
    const tenantId = tenantOf(i);
    const special = i < COUNTS.revokedAfterGrant ? pairPurpose : (i < COUNTS.revokedAfterGrant + COUNTS.tiePairs ? tiePurpose : null);
    const k = 3 + Math.floor(rnd() * 4);
    const pool = P.filter((p) => p !== special);
    for (let j = pool.length - 1; j > 0; j--) { const r = Math.floor(rnd() * (j + 1)); [pool[j], pool[r]] = [pool[r], pool[j]]; }
    for (const purpose of pool.slice(0, k - (special ? 1 : 0))) {
      addConsent({ id: `cr-${pad(++n, 5)}`, tenantId, sub, purpose, granted: rnd() < 0.7, version: 'TODO_NEEDS_HUMAN_v0', createdAt: iso(1000 + Math.floor(rnd() * 5000)) });
    }
    if (special === pairPurpose) {
      addConsent({ id: `cr-${pad(++n, 5)}`, tenantId, sub, purpose: pairPurpose, granted: true, version: 'TODO_NEEDS_HUMAN_v0', createdAt: iso(7000 + i) });
      addConsent({ id: `cr-${pad(++n, 5)}`, tenantId, sub, purpose: pairPurpose, granted: false, version: 'TODO_NEEDS_HUMAN_v0', createdAt: iso(7100 + i) });
    } else if (special === tiePurpose) {
      // equal createdAt: only the id tie-break decides; the later id is the revoke
      // insertion order alternates so neither "first row wins" nor "last row wins" can pass for the wrong reason
      const a = { id: `cr-tie-${pad(i, 2)}-a`, tenantId, sub, purpose: tiePurpose, granted: true, version: 'TODO_NEEDS_HUMAN_v0', createdAt: iso(8000 + i) };
      const b = { id: `cr-tie-${pad(i, 2)}-b`, tenantId, sub, purpose: tiePurpose, granted: false, version: 'TODO_NEEDS_HUMAN_v0', createdAt: iso(8000 + i) };
      for (const r of (i % 2 === 0 ? [b, a] : [a, b])) addConsent(r);
    }
  });

  for (let i = 0; i < COUNTS.mappings; i++) tables.IdentityMapping.push({ id: `syn-map-${pad(i, 3)}`, tenantId: tenantOf(i), sub: subs[i], externalRef: `syn-ext-${pad(i, 3)}`, version: 1, createdAt: iso(i) });
  for (let i = 0; i < COUNTS.relationships; i++) tables.IdentityRelationship.push({ id: `syn-rel-${pad(i, 3)}`, tenantId: tenantOf(i), sub: subs[i], relatedSub: subs[i + 1], kind: 'GUARDIAN', createdAt: iso(i) });
  for (let i = 0; i < COUNTS.familyGrants; i++) tables.CareFamilyGrant.push({ id: `syn-cfg-${pad(i, 3)}`, tenantId: tenantOf(i), sub: subs[i], grantee: subs[i + 20], createdAt: iso(i) });
  for (let i = 0; i < 20; i++) tables.IdentityCredential.push({ id: `syn-cred-${pad(i, 3)}`, tenantId: tenantOf(i), sub: subs[i], kind: 'PASSKEY_REF', version: 1, createdAt: iso(i) });

  // Marketplace-owned consent and Provider-owned rows (bucketed or tenant partitioned by the fixture).
  const handled = new Set(['PatientProfile', 'Dependant', 'ConsentRecord', 'IdentityMapping', 'IdentityRelationship', 'CareFamilyGrant', 'IdentityCredential']);
  for (const m of models.models) {
    if (handled.has(m.name)) continue;
    const count = m.owner === 'MARKETPLACE' ? COUNTS.marketplaceConsentPerModel : (m.owner === 'PROVIDER' ? COUNTS.providerRows : COUNTS.fillerPerModel);
    for (let i = 0; i < count; i++) {
      const row = { id: `syn-${m.name.toLowerCase()}-${pad(i, 3)}`, sub: subs[(i * 3) % subs.length], createdAt: iso(i) };
      if (m.partition === 'tenant') row.tenantId = tenantOf(i);
      tables[m.name].push(row);
    }
  }
  // Provider links: CONSENT_REVOKED only for subjects whose effective PROVIDER_SHARING is revoked (subjects 0..4).
  tables.KiorlyPatientLink = tables.KiorlyPatientLink.map((r, i) => (
    i < 5 ? { ...r, sub: subs[i], purpose: pairPurpose, status: 'CONSENT_REVOKED' } : { ...r, sub: subs[100 + i], purpose: pairPurpose, status: 'ACTIVE' }
  ));
  // A few ACTIVE links have no consent row for the purpose; that is not a stale revocation.

  // Replicas: 12 source rows of each of the 5 replicated models (60 rows), field-limited to the port contract.
  const replicationScope = {};
  for (const m of models.models.filter((x) => x.replicated)) {
    const src = tables[m.name].slice(0, COUNTS.replicasPerModel);
    replicationScope[m.name] = src.map((r) => r.id);
    for (const r of src) {
      tables.ReplicaRecord.push({
        id: `rep-${m.name}-${r.id}`, tenantId: r.tenantId, model: m.name, sourceId: r.id,
        version: r.version ?? null, payload: projectReplica(m.name, r, models),
      });
    }
  }
  return { meta: { seed, synthetic: true, simulatedClock: true, replicationScope }, tables };
}

/** Split a pre-split dataset into the three owner databases (owned tables only). */
export function splitDataset(ds, models = loadModels()) {
  const dbs = { PLATFORM: { tables: {} }, MARKETPLACE: { tables: {} }, PROVIDER: { tables: {} } };
  for (const m of models.models) dbs[m.owner].tables[m.name] = ds.tables[m.name] ?? [];
  dbs[models.replicaTable.owner].tables[models.replicaTable.name] = ds.tables[models.replicaTable.name] ?? [];
  for (const d of Object.values(dbs)) d.meta = ds.meta;
  return dbs;
}

export function mergeDatabases(dbs) {
  const tables = {};
  for (const d of Object.values(dbs)) Object.assign(tables, d.tables);
  return { meta: Object.values(dbs)[0].meta, tables };
}
