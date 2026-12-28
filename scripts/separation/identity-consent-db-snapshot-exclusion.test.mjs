// Q-503 (criterion 10, ruling R9.1-R9.4): red-first acceptance tests for tenant exclusion in the
// identity/consent database snapshot. Synthetic fixture only; no database, no network, no real data.
// The private scope file is created under the OS temp directory (outside every git repository) and removed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  EXCLUSION_METHOD, applyTenantExclusion, assertNoRowValues, buildExclusionProof, loadTenantExclusionFile,
  main, snapshotFromTables,
} from './identity-consent-db-snapshot.mjs';
import { missingModels, snapshot } from './identity-consent-reconcile.mjs';
import { snapshotErrors } from './identity-consent-evidence.mjs';
import { generateDataset, loadModels, sha256hex } from './identity-consent-seed.mjs';

const models = loadModels();
const io = () => { const o = { out: '', err: '' }; return { o, io: { out: (s) => { o.out += s; }, err: (s) => { o.err += s; } } }; };
const scratch = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'q503-c10-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const writePrivate = (dir, value, name = 'tenant-exclusion.json') => {
  const file = join(dir, name);
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value), { mode: 0o600 });
  return file;
};
const EXCLUDED_TENANT = 'ten-0';
const OTHER_TENANTS = ['ten-1', 'ten-2'];

test('R9.1: private scope file accepts a tenant-id list or {tenantIds}, records only its sha256', () => scratch((dir) => {
  const list = writePrivate(dir, [EXCLUDED_TENANT], 'list.json');
  const object = writePrivate(dir, { tenantIds: [EXCLUDED_TENANT] }, 'object.json');
  const a = loadTenantExclusionFile(list);
  const b = loadTenantExclusionFile(object);
  assert.deepEqual(a.tenantIds, [EXCLUDED_TENANT]);
  assert.deepEqual(b.tenantIds, [EXCLUDED_TENANT]);
  assert.equal(a.sha256, createHash('sha256').update(JSON.stringify([EXCLUDED_TENANT])).digest('hex'));
  assert.equal(b.sha256, createHash('sha256').update(JSON.stringify({ tenantIds: [EXCLUDED_TENANT] })).digest('hex'));
  assert.notEqual(a.sha256, b.sha256);
  assert.deepEqual(Object.keys(a).sort(), ['sha256', 'tenantIds']);
}));

test('R9.1: scope file inside any git repository is refused (including via symlink); no id or path in the error', () => scratch((dir) => {
  const repo = join(dir, 'repo');
  mkdirSync(join(repo, '.git'), { recursive: true });
  const inside = writePrivate(repo, [EXCLUDED_TENANT]);
  const outside = writePrivate(dir, [EXCLUDED_TENANT], 'outside.json');
  const link = join(dir, 'link.json');
  symlinkSync(inside, link);
  for (const file of [inside, link]) {
    assert.throws(() => loadTenantExclusionFile(file), (e) => {
      assert.match(e.message, /outside every git repository/);
      assert.ok(!e.message.includes(EXCLUDED_TENANT));
      assert.ok(!e.message.includes(repo));
      return true;
    });
  }
  assert.equal(loadTenantExclusionFile(outside).tenantIds[0], EXCLUDED_TENANT);
}));

test('R9.1: malformed scope files fail closed without echoing any tenant id', () => scratch((dir) => {
  const bad = [
    'not json', '', '[]', '{}', { tenantIds: [] }, { tenantIds: ['ok-id', 'ok-id'] }, { tenantIds: ['ok-id', ''] },
    { tenantIds: ['ok-id', ' padded '] }, { tenantIds: [5] }, { tenantIds: ['ok-id'], extra: true },
    ['secret-tenant-id-1', 7],
  ];
  for (const value of bad) {
    const file = writePrivate(dir, value);
    assert.throws(() => loadTenantExclusionFile(file), (e) => {
      assert.ok(!e.message.includes('secret-tenant-id-1'));
      assert.ok(!e.message.includes('ok-id'));
      assert.ok(!e.message.includes(file));
      return true;
    });
  }
  assert.throws(() => loadTenantExclusionFile(join(dir, 'missing.json')), /missing or unreadable/);
}));

test('R9.2 negative control: synthetic fixture removes at least one row (and a non-matching tenant is void)', () => {
  const ds = generateDataset({});
  const applied = applyTenantExclusion(ds.tables, [EXCLUDED_TENANT], models);
  assert.ok(applied.totals.excludedRows > 0, 'filter must remove at least one row in the synthetic fixture');
  assert.equal(applied.totals.excludedRows + applied.totals.remainingRows, applied.totals.inputRows);
  assert.ok(applied.excluded.PatientProfile.length > 0);
  assert.ok(applied.excluded.PatientProfile.every((r) => r.tenantId === EXCLUDED_TENANT));
  // Subject-linked exclusion reaches bucket-partitioned tables that have no tenantId column in the fixture.
  assert.ok(ds.tables.AuthSession.length > 0 && ds.tables.AuthSession.every((r) => !('tenantId' in r)));
  assert.equal(applied.excluded.AuthSession.length, ds.tables.AuthSession.length);
  assert.equal(applied.excluded.ReplicaRecord.length > 0, true);

  const none = applyTenantExclusion(ds.tables, ['tenant-absent-0001'], models);
  assert.equal(none.totals.excludedRows, 0);
  assert.equal(none.kept.PatientProfile.length, ds.tables.PatientProfile.length);
  const proof = buildExclusionProof(ds.tables, none.kept, 'a'.repeat(64), models);
  assert.equal(proof.excludedRows, 0);
  const voidRun = () => snapshotFromTables(ds.tables, { tenantExclusion: { tenantIds: ['tenant-absent-0001'], sha256: 'a'.repeat(64) } });
  assert.throws(voidRun, /void|removed 0 rows/);
});

test('tenant exclusion does not over-cascade from a secondary cross-tenant reference', () => {
  const ds = generateDataset({});
  const applied = applyTenantExclusion(ds.tables, [EXCLUDED_TENANT], models);
  const keptSubjects = new Set(applied.kept.PatientProfile.map((r) => r.id));
  // Fixture rows: IdentityRelationship 0 is tenant ten-0/sub0 -> relatedSub sub1 (another tenant);
  // CareFamilyGrant 0 is tenant ten-0/sub0 -> grantee sub20 (another tenant). Those other subjects are not excluded.
  assert.ok(keptSubjects.has('syn-sub-0001'));
  assert.ok(keptSubjects.has('syn-sub-0020'));
  // Every kept row is neither directly in the excluded tenant nor linked by a primary subject reference.
  const excludedSubjects = new Set(applied.excluded.PatientProfile.map((r) => r.id));
  assert.ok(excludedSubjects.size > 0);
  assert.ok(applied.kept.PatientProfile.every((r) => r.tenantId !== EXCLUDED_TENANT));
  assert.ok(applied.kept.ConsentRecord.every((r) => !excludedSubjects.has(r.sub) && r.tenantId !== EXCLUDED_TENANT));
  assert.ok(applied.kept.AuthSession.every((r) => !excludedSubjects.has(r.sub)));
  assert.ok(applied.kept.ReplicaRecord.every((r) => r.tenantId !== EXCLUDED_TENANT && !excludedSubjects.has(r.payload?.sub)));
});

test('R9.2 proof: per-table counts and digests of the excluded set are numbers/hex only; sha256 only', () => {
  const ds = generateDataset({});
  const applied = applyTenantExclusion(ds.tables, [EXCLUDED_TENANT], models);
  const sha = 'b'.repeat(64);
  const proof = buildExclusionProof(ds.tables, applied.kept, sha, models);
  assert.equal(proof.method, EXCLUSION_METHOD);
  assert.equal(proof.scopeFileSha256, sha);
  assert.equal(proof.excludedRows, applied.totals.excludedRows);
  assert.deepEqual(Object.keys(proof).sort(), ['excludedRows', 'method', 'scopeFileSha256', 'tables']);
  const names = [...models.models.map((m) => m.name), models.replicaTable.name];
  assert.deepEqual(Object.keys(proof.tables).sort(), [...names].sort());
  let sum = 0;
  for (const name of names) {
    const e = proof.tables[name];
    assert.deepEqual(Object.keys(e).sort(), ['excludedCount', 'excludedDigest']);
    assert.equal(Number.isInteger(e.excludedCount) && e.excludedCount >= 0, true);
    assert.match(e.excludedDigest, /^[0-9a-f]{64}$/);
    assert.equal(e.excludedCount, applied.excluded[name].length);
    sum += e.excludedCount;
    if (e.excludedCount === 0) assert.equal(e.excludedDigest, sha256hex(''));
  }
  assert.equal(sum, proof.excludedRows);
  // Deterministic for the same tenant list; different list gives a different excluded slice.
  const again = buildExclusionProof(ds.tables, applyTenantExclusion(ds.tables, [EXCLUDED_TENANT], models).kept, sha, models);
  assert.deepEqual(again, proof);
  const other = buildExclusionProof(ds.tables, applyTenantExclusion(ds.tables, ['ten-1'], models).kept, sha, models);
  assert.notDeepEqual(other.tables, proof.tables);
  assert.ok(other.excludedRows > 0);
  // The proof object never carries the tenant id or any row value.
  const text = JSON.stringify(proof);
  for (const id of [EXCLUDED_TENANT, ...OTHER_TENANTS]) assert.ok(!text.includes(id));
  for (const r of ds.tables.PatientProfile) assert.ok(!text.includes(r.id) && !text.includes(r.name) && !text.includes(r.phone));
});

test('snapshot with exclusion: output has no tenant id, subject id, name or phone; downstream evidence shape accepts it', () => scratch((dir) => {
  const ds = generateDataset({});
  const file = writePrivate(dir, [EXCLUDED_TENANT]);
  const privateData = loadTenantExclusionFile(file);
  const { snap, tables, allTables } = snapshotFromTables(ds.tables, {
    label: 'before', scope: ds.meta.replicationScope,
    tenantExclusion: { tenantIds: privateData.tenantIds, sha256: privateData.sha256 },
  });
  const text = `${JSON.stringify(snap, null, 2)}\n`;
  for (const id of [EXCLUDED_TENANT, ...OTHER_TENANTS, 'syn-sub-0000', 'syn-sub-0001', 'Synthetic Person', 'Synthetic Dependant', '+999-000-', 'syn-ext-']) {
    assert.ok(!text.includes(id), 'snapshot output leaked an identifier or private value');
  }
  for (const r of allTables.PatientProfile) {
    assert.ok(!text.includes(r.id)); assert.ok(!text.includes(r.name)); assert.ok(!text.includes(r.phone));
  }
  assert.doesNotThrow(() => assertNoRowValues(text, allTables, [EXCLUDED_TENANT, ...OTHER_TENANTS]));
  assert.equal(snap.exclusion.method, EXCLUSION_METHOD);
  assert.equal(snap.exclusion.scopeFileSha256, privateData.sha256);
  assert.equal(snap.exclusion.excludedRows, applyTenantExclusion(allTables, [EXCLUDED_TENANT], models).totals.excludedRows);
  assert.ok(snap.exclusion.excludedRows > 0);
  assert.ok(!JSON.stringify(snap.exclusion).includes(file));
  assert.ok(!JSON.stringify(snap.exclusion).includes(EXCLUDED_TENANT));
  assert.equal(tables.PatientProfile.length, snap.tables.PatientProfile.count);
  assert.ok(snap.tables.PatientProfile.count < allTables.PatientProfile.length);
  // Existing partition labels are pseudonymous too (hashed tenant label, never the raw tenant id).
  assert.ok(Object.keys(snap.tables.PatientProfile.partitions).every((p) => /^t:[0-9a-f]{16}$/.test(p)));
  assert.deepEqual(snapshotErrors(snap), []);
}));

test('no exclusion option: snapshot shape and strict replica default are unchanged; provider-only restore stays incomplete', () => {
  const ds = generateDataset({});
  const plain = snapshot(ds, { models });
  const { snap } = snapshotFromTables(ds.tables, { label: 'scratch', scope: ds.meta.replicationScope });
  assert.equal(snap.exclusion, undefined);
  assert.deepEqual(snap.tables, plain.tables);
  assert.deepEqual(snap.effectiveConsent, plain.effectiveConsent);
  assert.deepEqual(snap.checks, plain.checks);
  // R9.4: strict mode is the default and is not relaxed by the exclusion option.
  const { snap: strict } = snapshotFromTables(ds.tables, { label: 'scratch' });
  assert.ok(strict.checks.p5.sourceWithoutReplica > 0, 'fixture without scope stays strict (partial replicas counted)');
  const applied = applyTenantExclusion(ds.tables, [EXCLUDED_TENANT], models);
  const { snap: strictExcluded } = snapshotFromTables(ds.tables, {
    label: 'before', tenantExclusion: { tenantIds: [EXCLUDED_TENANT], sha256: 'c'.repeat(64) },
  });
  assert.ok(applied.totals.excludedRows > 0);
  assert.ok(strictExcluded.checks.p5.sourceWithoutReplica > 0, 'exclusion must not silently switch strict mode off');
  // R9.4 platform scope: a provider-only subset is still missing most models; exclusion cannot make it complete.
  const providerNames = new Set(models.models.filter((m) => m.owner === 'PROVIDER').map((m) => m.name));
  const providerTables = Object.fromEntries(Object.entries(ds.tables).filter(([n]) => providerNames.has(n)));
  const { snap: providerOnly } = snapshotFromTables(providerTables, {
    label: 'provider-only', tenantExclusion: { tenantIds: [EXCLUDED_TENANT], sha256: 'c'.repeat(64) },
  });
  assert.equal(missingModels(providerOnly).length, models.models.length - providerNames.size);
});

test('CLI: --exclude-tenants-file validation is exit 2 and never prints an id, path or URL', () => scratch((dir) => {
  const good = writePrivate(dir, [EXCLUDED_TENANT]);
  const badText = writePrivate(dir, '{"tenantIds":["secret-tenant-id-9", 7]}', 'bad.json');
  const repo = join(dir, 'repo'); mkdirSync(join(repo, '.git'), { recursive: true });
  const inside = writePrivate(repo, [EXCLUDED_TENANT], 'inside.json');
  const env = { TARGET: 'postgres://u:pw@db.example.com/x' };
  for (const argv of [
    ['snapshot', '--url-env', 'TARGET', '--exclude-tenants-file', badText],
    ['snapshot', '--url-env', 'TARGET', '--exclude-tenants-file', inside],
    ['snapshot', '--url-env', 'TARGET', '--exclude-tenants-file'],
    ['snapshot', '--url-env', 'TARGET', '--exclude-tenants-file', join(dir, 'missing.json')],
    ['snapshot', '--url-env', 'TARGET', '--exclude-tenants-file', good],
  ]) {
    const a = io();
    assert.equal(main(argv, a.io, env), 2);
    assert.ok(a.o.out === '');
    assert.ok(!a.o.err.includes('secret-tenant-id-9'));
    assert.ok(!a.o.err.includes(EXCLUDED_TENANT));
    assert.ok(!a.o.err.includes('pw'));
    assert.ok(!a.o.err.includes('db.example.com'));
    assert.ok(!a.o.err.includes('q503-c10-'));
  }
}));
