// Q-503 B1 (cursor CHANGES_REQUESTED at 6d8b7a6c, coordinator ORDER 20261228T1429Z) red-first tests.
// Synthetic fixture shaped like the real platform Prisma schema (Marketplace apps/api/prisma/schema.prisma at 2ca9684c):
// identity tables have no tenantId; links use providerOrgId / redeemedByOrgId / organizationId / sourceOrgRef / orgRef and
// subject columns sub / subjectSub / guardianSub / ownerSub / memberSub / holderSub / intendedSub / accountSub.
// No database, no network, no real data.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as snapshotTool from './identity-consent-db-snapshot.mjs';
import { loadModels } from './identity-consent-seed.mjs';

const models = loadModels();
const PROTECTED_ORG = 'org-protected-0001';
const OTHER_ORG = 'org-other-0002';
const PROTECTED_SUB = 'syn-sub-protected-0001';
const OTHER_SUB = 'syn-sub-other-0002';
const SHA = 'b'.repeat(64);

/** Synthetic rows using the real schema column names for all 39 manifest tables. */
function realSchemaDataset() {
  const prot = (extra) => ({ ...extra });
  const other = (extra) => ({ ...extra });
  return {
    AuthSession: [prot({ id: 'as-1', sid: 'sid-1', sub: PROTECTED_SUB }), other({ id: 'as-2', sid: 'sid-2', sub: OTHER_SUB })],
    CareFamilyGrant: [
      prot({ id: 'cfg-1', ownerSub: PROTECTED_SUB, memberSub: OTHER_SUB }),
      other({ id: 'cfg-2', ownerSub: OTHER_SUB, memberSub: OTHER_SUB }),
    ],
    ConsentRecord: [
      prot({ id: 'cr-1', sub: PROTECTED_SUB, purpose: 'P1', granted: true, version: 'v1', createdAt: '2026-01-01T00:00:00.000Z' }),
      other({ id: 'cr-2', sub: OTHER_SUB, purpose: 'P1', granted: true, version: 'v1', createdAt: '2026-01-01T00:01:00.000Z' }),
    ],
    Dependant: [prot({ id: 'dep-1', guardianSub: PROTECTED_SUB, nameEn: 'Synthetic Dependant' }), other({ id: 'dep-2', guardianSub: OTHER_SUB, nameEn: 'Synthetic Other Dependant' })],
    FamilyAuthority: [
      prot({ id: 'fa-1', ownerSub: PROTECTED_SUB, holderSub: OTHER_SUB }),
      other({ id: 'fa-2', ownerSub: OTHER_SUB, holderSub: OTHER_SUB }),
    ],
    IdentityAccountClaim: [
      prot({ id: 'iac-1', facilityId: PROTECTED_ORG, intendedSub: PROTECTED_SUB, claimedBy: PROTECTED_SUB }),
      other({ id: 'iac-2', facilityId: OTHER_ORG, intendedSub: OTHER_SUB, claimedBy: OTHER_SUB }),
    ],
    IdentityAccountDispute: [
      prot({ id: 'iad-1', practitionerId: PROTECTED_SUB, raisedBy: PROTECTED_SUB }),
      other({ id: 'iad-2', practitionerId: OTHER_SUB, raisedBy: OTHER_SUB }),
    ],
    IdentityChangeEvent: [
      prot({ id: 'ice-1', subjectId: PROTECTED_SUB, actor: PROTECTED_SUB }),
      other({ id: 'ice-2', subjectId: OTHER_SUB, actor: OTHER_SUB }),
    ],
    IdentityCredential: [prot({ id: 'ic-1', subjectId: PROTECTED_SUB }), other({ id: 'ic-2', subjectId: OTHER_SUB })],
    IdentityDispute: [prot({ id: 'id-1', entityId: PROTECTED_SUB, openedBy: PROTECTED_SUB }), other({ id: 'id-2', entityId: OTHER_SUB, openedBy: OTHER_SUB })],
    IdentityDuplicateCandidate: [prot({ id: 'idc-1', aId: PROTECTED_SUB, bId: OTHER_SUB }), other({ id: 'idc-2', aId: OTHER_SUB, bId: OTHER_SUB })],
    IdentityMapping: [
      prot({ id: 'im-1', sourceOrgRef: PROTECTED_ORG, canonicalId: PROTECTED_SUB, originalCanonicalId: PROTECTED_SUB, localId: PROTECTED_SUB }),
      other({ id: 'im-2', sourceOrgRef: OTHER_ORG, canonicalId: OTHER_SUB, originalCanonicalId: OTHER_SUB, localId: OTHER_SUB }),
    ],
    IdentityMergeRecord: [
      prot({ id: 'imr-1', sourceId: PROTECTED_SUB, targetId: OTHER_SUB, undoneBy: PROTECTED_SUB }),
      other({ id: 'imr-2', sourceId: OTHER_SUB, targetId: OTHER_SUB, undoneBy: OTHER_SUB }),
    ],
    IdentityMigrationItem: [
      prot({ id: 'imi-1', sourceOrgRef: PROTECTED_ORG, localId: PROTECTED_SUB, candidateIds: [PROTECTED_SUB, OTHER_SUB] }),
      other({ id: 'imi-2', sourceOrgRef: OTHER_ORG, localId: OTHER_SUB, candidateIds: [OTHER_SUB] }),
    ],
    IdentityMigrationRun: [prot({ id: 'imr-1', createdBy: PROTECTED_SUB }), other({ id: 'imr-2', createdBy: OTHER_SUB })],
    IdentityNotice: [prot({ id: 'in-1', recipientId: PROTECTED_SUB }), other({ id: 'in-2', recipientId: OTHER_SUB })],
    IdentityOrgUnit: [prot({ id: 'iou-1', organizationId: PROTECTED_ORG }), other({ id: 'iou-2', organizationId: OTHER_ORG })],
    IdentityProposal: [
      prot({ id: 'ip-1', proposedBy: PROTECTED_SUB, decidedBy: PROTECTED_SUB }),
      other({ id: 'ip-2', proposedBy: OTHER_SUB, decidedBy: OTHER_SUB }),
    ],
    IdentityRelationship: [
      prot({ id: 'ir-1', branchId: PROTECTED_ORG, sourceId: PROTECTED_SUB, targetId: PROTECTED_SUB, requestedBy: PROTECTED_SUB, decidedBy: PROTECTED_SUB }),
      other({ id: 'ir-2', branchId: OTHER_ORG, sourceId: OTHER_SUB, targetId: OTHER_SUB, requestedBy: OTHER_SUB, decidedBy: OTHER_SUB }),
    ],
    IdentityReviewItem: [
      prot({ id: 'iri-1', subjectId: PROTECTED_SUB, resolvedBy: PROTECTED_SUB }),
      other({ id: 'iri-2', subjectId: OTHER_SUB, resolvedBy: OTHER_SUB }),
    ],
    NotificationPreference: [
      prot({ sub: PROTECTED_SUB, channel: 'EMAIL', enabled: true }),
      other({ sub: OTHER_SUB, channel: 'EMAIL', enabled: true }),
    ],
    PassportApproval: [
      prot({ id: 'pa-1', subjectSub: PROTECTED_SUB, providerOrgId: PROTECTED_ORG }),
      other({ id: 'pa-2', subjectSub: OTHER_SUB, providerOrgId: OTHER_ORG }),
    ],
    PassportShareEvent: [
      prot({ id: 'pse-1', subjectSub: PROTECTED_SUB, providerOrgId: PROTECTED_ORG }),
      other({ id: 'pse-2', subjectSub: OTHER_SUB, providerOrgId: OTHER_ORG }),
    ],
    PassportShareGrant: [
      prot({ id: 'psg-1', subjectSub: PROTECTED_SUB, providerOrgId: PROTECTED_ORG }),
      other({ id: 'psg-2', subjectSub: OTHER_SUB, providerOrgId: OTHER_ORG }),
    ],
    PassportTokenIssue: [
      prot({ id: 'pti-1', subjectSub: PROTECTED_SUB, redeemedByOrgId: PROTECTED_ORG }),
      other({ id: 'pti-2', subjectSub: OTHER_SUB, redeemedByOrgId: OTHER_ORG }),
    ],
    PassportV2HubDelivery: [prot({ id: 'pvhd-1', costCentre: PROTECTED_ORG }), other({ id: 'pvhd-2', costCentre: OTHER_ORG })],
    PassportV2HubEvent: [
      prot({ id: 'pvhe-1', orgRef: PROTECTED_ORG, recipientRef: PROTECTED_SUB, entityRef: PROTECTED_SUB }),
      other({ id: 'pvhe-2', orgRef: OTHER_ORG, recipientRef: OTHER_SUB, entityRef: OTHER_SUB }),
    ],
    PatientProfile: [
      prot({ id: PROTECTED_SUB, sub: PROTECTED_SUB, nameEn: 'Synthetic Person' }),
      other({ id: OTHER_SUB, sub: OTHER_SUB, nameEn: 'Synthetic Other Person' }),
    ],
    ProviderOtp: [prot({ id: 'otp-1', tenantId: PROTECTED_ORG }), other({ id: 'otp-2', tenantId: OTHER_ORG })],
    WorkforceIdentity: [prot({ id: 'wi-1', accountSub: PROTECTED_SUB }), other({ id: 'wi-2', accountSub: OTHER_SUB })],
    RecordShareConsent: [
      prot({ sub: PROTECTED_SUB, scope: 'PURPOSE', granted: true, updatedAt: '2026-01-01T00:00:00.000Z' }),
      other({ sub: OTHER_SUB, scope: 'PURPOSE', granted: true, updatedAt: '2026-01-01T00:01:00.000Z' }),
    ],
    GrowthVisitorConsent: [prot({ id: 'gvc-1', market: 'EG', analytics: true }), other({ id: 'gvc-2', market: 'EG', analytics: false })],
    Pv2PublicationConsent: [
      prot({ id: 'pvc-1', facilityId: PROTECTED_ORG, practitionerId: PROTECTED_SUB }),
      other({ id: 'pvc-2', facilityId: OTHER_ORG, practitionerId: OTHER_SUB }),
    ],
    PatientNoticePreference: [
      prot({ sub: PROTECTED_SUB, purpose: 'NOTICE', enabled: true }),
      other({ sub: OTHER_SUB, purpose: 'NOTICE', enabled: true }),
    ],
    ReferralIdentitySignal: [prot({ id: 'ris-1', sub: PROTECTED_SUB }), other({ id: 'ris-2', sub: OTHER_SUB })],
    IdentityRegistration: [
      prot({ id: 'ireg-1', entityId: PROTECTED_SUB, createdBy: PROTECTED_SUB }),
      other({ id: 'ireg-2', entityId: OTHER_SUB, createdBy: OTHER_SUB }),
    ],
    KiorlyPatientLink: [
      prot({ id: 'kpl-1', sub: PROTECTED_SUB, clinicId: PROTECTED_ORG }),
      other({ id: 'kpl-2', sub: OTHER_SUB, clinicId: OTHER_ORG }),
    ],
    PatientAddress: [prot({ id: 'addr-1', sub: PROTECTED_SUB }), other({ id: 'addr-2', sub: OTHER_SUB })],
    ReplicaRecord: [
      prot({ model: 'ConsentRecord', recordId: 'cr-1', sourceDb: 'platform', version: 1, payload: { id: 'cr-1', sub: PROTECTED_SUB, purpose: 'P1', granted: true, version: 'v1' }, deleted: false }),
      other({ model: 'ConsentRecord', recordId: 'cr-2', sourceDb: 'platform', version: 1, payload: { id: 'cr-2', sub: OTHER_SUB, purpose: 'P1', granted: true, version: 'v1' }, deleted: false }),
      prot({ model: 'PatientProfile', recordId: PROTECTED_SUB, sourceDb: 'platform', version: 1, payload: { id: PROTECTED_SUB, name: 'Synthetic Person', status: 'ACTIVE' }, deleted: false }),
      other({ model: 'PatientProfile', recordId: OTHER_SUB, sourceDb: 'platform', version: 1, payload: { id: OTHER_SUB, name: 'Synthetic Other Person', status: 'ACTIVE' }, deleted: false }),
    ],
  };
}

const run = (extra = {}) => snapshotTool.snapshotFromTables(realSchemaDataset(), {
  label: 'before', tenantExclusion: { tenantIds: [PROTECTED_ORG], sha256: SHA }, ...extra,
});

test('B1 red: real-schema fixture excludes the protected organisation across declared table links', () => {
  const { snap, allTables } = run();
  assert.equal(snap.exclusion.method, 'tenant-exclusion/v1');
  assert.equal(snap.exclusion.scopeFileSha256, SHA);
  assert.equal(snap.exclusion.keptRowsLinkedToExcluded, 0);
  assert.deepEqual(Object.keys(snap.exclusion).sort(), ['excludedRows', 'keptRowsLinkedToExcluded', 'method', 'scopeFileSha256', 'tables']);
  assert.ok(snap.exclusion.excludedRows > 0);
  for (const e of Object.values(snap.exclusion.tables)) assert.deepEqual(Object.keys(e).sort(), ['excludedCount', 'excludedDigest']);
  const counts = {
    PatientProfile: 1, ConsentRecord: 1, Dependant: 1, AuthSession: 1, CareFamilyGrant: 1, FamilyAuthority: 1,
    PassportApproval: 1, PassportShareEvent: 1, PassportShareGrant: 1, PassportTokenIssue: 1, KiorlyPatientLink: 1,
    ProviderOtp: 1, IdentityOrgUnit: 1, IdentityMapping: 1, IdentityMigrationItem: 1, PassportV2HubEvent: 1,
    WorkforceIdentity: 1, ReplicaRecord: 2,
  };
  for (const [name, n] of Object.entries(counts)) {
    assert.equal(snap.exclusion.tables[name].excludedCount, n, name);
    assert.equal(snap.tables[name].count, allTables[name].length - n, `${name} kept count`);
  }
  // Both rows of a cross-subject grant/link stay separated: the row carrying the excluded subject is removed, the other kept.
  assert.equal(snap.tables.CareFamilyGrant.count, 1);
  assert.equal(snap.tables.FamilyAuthority.count, 1);
  assert.equal(snap.tables.PassportShareGrant.count, 1);
  assert.equal(snap.tables.ReplicaRecord.count, 2);
  const text = `${JSON.stringify(snap, null, 2)}\n`;
  for (const v of [PROTECTED_ORG, OTHER_ORG, PROTECTED_SUB, OTHER_SUB, 'Synthetic Person', 'Synthetic Other']) {
    assert.ok(!text.includes(v), 'snapshot output leaked an identifier or name');
  }
  assert.doesNotThrow(() => snapshotTool.assertNoRowValues(text, allTables, [PROTECTED_ORG]));
  for (const name of Object.keys(realSchemaDataset())) {
    assert.ok(snap.exclusion.tables[name], `proof missing table ${name}`);
    assert.match(snap.exclusion.tables[name].excludedDigest, /^[0-9a-f]{64}$/);
  }
  assert.equal(Object.values(snap.exclusion.tables).reduce((a, t) => a + t.excludedCount, 0), snap.exclusion.excludedRows);
});

test('R9.2 negative control: a tenant id that matches no row is a void proof (exit 2 material, no values echoed)', () => {
  assert.throws(
    () => snapshotTool.snapshotFromTables(realSchemaDataset(), { tenantExclusion: { tenantIds: ['tenant-absent-9999'], sha256: SHA } }),
    (e) => {
      assert.match(e.message, /void|removed 0 rows/);
      assert.ok(!e.message.includes(PROTECTED_ORG));
      assert.ok(!e.message.includes('tenant-absent-9999'));
      assert.ok(!e.message.includes(PROTECTED_SUB));
      return true;
    },
  );
});

test('B1 map: declared per-table link map covers every manifest table and the real schema columns', () => {
  const map = snapshotTool.TABLE_LINK_MAP;
  assert.ok(map && typeof map === 'object');
  assert.equal(snapshotTool.LINK_MAP_SOURCE_PIN, '2ca9684c');
  const names = [...models.models.map((m) => m.name), models.replicaTable.name].sort();
  assert.deepEqual(Object.keys(map).sort(), names);
  for (const [name, e] of Object.entries(map)) {
    assert.ok(Array.isArray(e.orgColumns), `${name}.orgColumns`);
    assert.ok(Array.isArray(e.subjectColumns), `${name}.subjectColumns`);
  }
  assert.deepEqual(map.ProviderOtp.orgColumns, ['tenantId']);
  assert.deepEqual(map.PatientProfile.orgColumns, []);
  assert.ok(map.PatientProfile.subjectColumns.includes('sub'));
  assert.ok(map.PassportShareGrant.orgColumns.includes('providerOrgId'));
  assert.ok(map.PassportShareGrant.subjectColumns.includes('subjectSub'));
  assert.ok(map.PassportApproval.subjectColumns.includes('subjectSub'));
  assert.ok(map.PassportShareEvent.subjectColumns.includes('subjectSub'));
  assert.ok(map.PassportTokenIssue.orgColumns.includes('redeemedByOrgId'));
  assert.ok(map.PassportTokenIssue.subjectColumns.includes('subjectSub'));
  assert.ok(map.IdentityOrgUnit.orgColumns.includes('organizationId'));
  assert.ok(map.IdentityMapping.orgColumns.includes('sourceOrgRef'));
  assert.ok(map.IdentityMigrationItem.orgColumns.includes('sourceOrgRef'));
  assert.ok(map.PassportV2HubEvent.orgColumns.includes('orgRef'));
  assert.ok(map.Dependant.subjectColumns.includes('guardianSub'));
  assert.ok(map.CareFamilyGrant.subjectColumns.includes('ownerSub') && map.CareFamilyGrant.subjectColumns.includes('memberSub'));
  assert.ok(map.FamilyAuthority.subjectColumns.includes('holderSub'));
  assert.ok(map.IdentityAccountClaim.subjectColumns.includes('intendedSub'));
  assert.ok(map.WorkforceIdentity.subjectColumns.includes('accountSub'));
  assert.ok(map.AuthSession.subjectColumns.includes('sub'));
  assert.ok(map.ConsentRecord.subjectColumns.includes('sub'));
  assert.ok(map.ReplicaRecord.sourceIdColumns.includes('recordId'));
});

test('B1 fail closed: any row with none of its table declared link columns is refused (nothing echoed)', () => {
  const ds = realSchemaDataset();
  ds.PassportShareGrant = [{ id: 'psg-1' }];
  assert.throws(() => snapshotTool.snapshotFromTables(ds, { tenantExclusion: { tenantIds: [PROTECTED_ORG], sha256: SHA } }), (e) => {
    assert.match(e.message, /declared link columns/);
    assert.ok(!e.message.includes(PROTECTED_ORG));
    assert.ok(!e.message.includes(PROTECTED_SUB));
    assert.ok(!e.message.includes(OTHER_SUB));
    return true;
  });
});

test('B1 fail closed: no subject-to-tenant path for the excluded tenant is refused even when an org-only row matches', () => {
  const ds = realSchemaDataset();
  const scrub = (v) => {
    if (typeof v === 'string') return v.replaceAll(PROTECTED_ORG, OTHER_ORG).replaceAll(PROTECTED_SUB, OTHER_SUB);
    if (Array.isArray(v)) return v.map(scrub);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x)]));
    return v;
  };
  for (const name of Object.keys(ds)) {
    if (name === 'ProviderOtp') { ds[name] = [ds[name][0], scrub(ds[name][1])]; continue; }
    ds[name] = scrub(ds[name]);
  }
  // Only ProviderOtp now carries the protected org: it has no subject column, so no table links the tenant to any subject.
  assert.throws(() => snapshotTool.snapshotFromTables(ds, { tenantExclusion: { tenantIds: [PROTECTED_ORG], sha256: SHA } }), (e) => {
    assert.match(e.message, /no table links|subject-to-tenant|subject .*path/i);
    assert.ok(!e.message.includes(PROTECTED_ORG));
    assert.ok(!e.message.includes(PROTECTED_SUB));
    return true;
  });
});

test('B1 fail closed: a map with no declared org-to-subject link for subject-holding tables is refused', () => {
  const map = snapshotTool.TABLE_LINK_MAP;
  const broken = Object.fromEntries(Object.entries(map).map(([name, e]) => [name, { ...e, orgColumns: [] }]));
  assert.throws(
    () => snapshotTool.applyTenantExclusion(realSchemaDataset(), [PROTECTED_ORG], models, broken),
    /no subject-to-tenant path/,
  );
});

test('B1 runtime post-check: kept rows linked to an excluded tenant/org or subject count is 0 and nonzero is refused', () => {
  const count = snapshotTool.countKeptRowsLinkedToExcluded;
  assert.equal(typeof count, 'function');
  assert.equal(count({ PatientProfile: [{ sub: PROTECTED_SUB }] }, [PROTECTED_ORG], new Set([PROTECTED_SUB]), new Map(), models), 1);
  assert.equal(count({ PassportShareGrant: [{ providerOrgId: PROTECTED_ORG, subjectSub: OTHER_SUB }] }, [PROTECTED_ORG], new Set(), new Map(), models), 1);
  assert.equal(count({ PatientProfile: [{ sub: OTHER_SUB }], PassportShareGrant: [{ providerOrgId: OTHER_ORG, subjectSub: OTHER_SUB }] }, [PROTECTED_ORG], new Set([PROTECTED_SUB]), new Map(), models), 0);
  assert.doesNotThrow(() => snapshotTool.assertExclusionPostCheck(0));
  assert.throws(() => snapshotTool.assertExclusionPostCheck(1), (e) => {
    assert.match(e.message, /keptRowsLinkedToExcluded=1/);
    assert.ok(!e.message.includes(PROTECTED_ORG));
    assert.ok(!e.message.includes(PROTECTED_SUB));
    return true;
  });
  const { snap } = run();
  assert.equal(snap.exclusion.keptRowsLinkedToExcluded, 0);
});

test('B1 privacy scan covers the declared real-schema link columns (subjectSub, providerOrgId, ...)', () => {
  assert.throws(
    () => snapshotTool.assertNoRowValues('{"leak":"sub-secret-xyz"}', { PassportShareGrant: [{ id: 'x1', subjectSub: 'sub-secret-xyz', providerOrgId: 'org-secret-xyz' }] }),
    /privacy scan/,
  );
  assert.throws(
    () => snapshotTool.assertNoRowValues('{"leak":"org-secret-xyz"}', { PassportShareGrant: [{ id: 'x1', subjectSub: 'sub-secret-xyz', providerOrgId: 'org-secret-xyz' }] }),
    /privacy scan/,
  );
  assert.throws(
    () => snapshotTool.assertNoRowValues('{"leak":"guardian-secret-xyz"}', { Dependant: [{ id: 'd1', guardianSub: 'guardian-secret-xyz' }] }),
    /privacy scan/,
  );
});
