/**
 * G-P0-02 (remaining revocation points): a patient who leaves the record keeps no active consent, and every withdrawal is published.
 * Soft delete, bulk delete (ids and "all") and the merged-away side of a merge each withdraw the patient's active record-share grants,
 * granted PatientConsent purposes and granted messaging consents in the same transaction, publish one PatientConsentRevoked per consent,
 * send the legacy RECORD_SHARE_REVOKED, and cancel queued governed shares. Already-withdrawn consents publish nothing. Real Postgres.
 * Red on the previous code: no Revoked event, grants stayed active on a deleted patient.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Gender, MessageChannel, RecordShareScope, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { MpiLineageService } from "../patients/mpi-lineage.service";
import { Patient360Service } from "../patients/patient-360.service";
import { PatientsService } from "../patients/patients.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const audit = new AuditService(p);
const navTabs = { assertMutateTab: async () => undefined, assertDeleteTab: async () => undefined, assertViewTab: async () => undefined, canViewTab: async () => true } as never;
const patients = new PatientsService(p, {} as never, navTabs, {} as never, audit);
const p360 = new Patient360Service(p, {} as never, new MpiLineageService(p));

describe("G-P0-02 consent is withdrawn and published when a patient leaves the record", () => {
  const stamp = Date.now();
  let tenantId = ""; let clinicId = ""; let user: JwtUser; let n = 0;
  const mkPatient = async () => {
    const k = ++n;
    const pt = await prisma.patient.create({ data: { tenantId, mrn: `GP02R-${stamp}-${k}`, firstNameEn: "Synthetic", lastNameEn: `Removal${k}`, gender: Gender.F, phone: `+2015${String(stamp).slice(-6)}${String(k).padStart(2, "0")}`, homeBranchId: clinicId } });
    await prisma.patientRecordShareConsent.create({ data: { tenantId, patientId: pt.id, scope: RecordShareScope.LAB_RESULTS, granted: true, source: "test" } });
    await prisma.patientRecordShareConsent.create({ data: { tenantId, patientId: pt.id, scope: RecordShareScope.VISIT_SUMMARY, granted: false, source: "test", revokedAt: new Date() } }); // already withdrawn
    await prisma.patientConsent.create({ data: { tenantId, patientId: pt.id, purpose: "DATA_PROCESSING", granted: true, source: "test" } });
    await prisma.messagingConsent.create({ data: { tenantId, patientId: pt.id, channel: MessageChannel.WHATSAPP, purpose: "MARKETING", granted: true, source: "test" } });
    await prisma.outboxEvent.create({ data: { tenantId, type: "LabOrderPlaced", aggregateType: "ClinicalOrder", aggregateId: `o-${pt.id}`, payload: { patientId: pt.id }, target: "KIOREX", status: "PENDING", attempts: 0, nextAttemptAt: new Date(Date.now() + 3_600_000) } });
    return pt.id;
  };
  const revoked = (patientId: string) => prisma.outboxEvent.findMany({ where: { tenantId, type: "PatientConsentRevoked", payload: { path: ["patientId"], equals: patientId } } });
  const assertWithdrawn = async (patientId: string) => {
    const ev = await revoked(patientId);
    assert.deepEqual(ev.map((e) => (e.payload as { purposeCode: string }).purposeCode).sort(), ["DATA_PROCESSING", "MESSAGING_MARKETING", "RECORD_SHARE_LAB_RESULTS"], "one Revoked per active consent, none for the already-withdrawn one");
    assert.ok(ev.every((e) => e.target === "KIOREX" && e.aggregateType === "PatientConsent"));
    assert.ok(!JSON.stringify(ev.map((e) => e.payload)).includes("Synthetic"), "ids and codes only");
    assert.equal(await prisma.patientRecordShareConsent.count({ where: { patientId, granted: true } }), 0);
    assert.equal(await prisma.patientConsent.count({ where: { patientId, granted: true } }), 0);
    assert.equal(await prisma.messagingConsent.count({ where: { patientId, granted: true } }), 0);
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId, type: "RECORD_SHARE_REVOKED", aggregateId: patientId } }), 1);
    assert.equal((await prisma.outboxEvent.findFirstOrThrow({ where: { tenantId, aggregateId: `o-${patientId}` } })).status, "CANCELLED", "a queued governed share never leaves");
  };

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `GP02R ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "GP02R", nameAr: "ع", country: "EG", city: "Cairo", addressEn: "St", addressAr: "ش", locationUrl: "https://maps.example/r", phone: "+201000000055", email: `gp02r-${stamp}@example.com`, licenseNumber: "GP02R", defaultCurrency: "EGP" } })).id;
    const u = await prisma.user.create({ data: { tenantId, email: `gp02r.${stamp}@example.test`, passwordHash: "x", displayName: "Owner", role: UserRole.GROUP_ADMIN, isTenantOwner: true } });
    user = { userId: u.id, tenantId, email: u.email, role: UserRole.GROUP_ADMIN, additionalRoles: [], isTenantOwner: true } as JwtUser;
  });
  after(async () => {
    for (const m of ["outboxEvent", "auditLog", "messagingConsent", "patientConsent", "patientRecordShareConsent", "patient", "user", "clinic"] as const) await (prisma[m] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }).deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("soft delete withdraws and publishes every active consent, once", async () => {
    const id = await mkPatient();
    await patients.softDelete(tenantId, id, user);
    await assertWithdrawn(id);
  });

  it("bulk delete by ids and by 'all' do the same for every patient", async () => {
    const a = await mkPatient(); const b = await mkPatient();
    const r = await patients.softDeleteMany(tenantId, { ids: [a, b] } as never, user);
    assert.equal(r.deleted, 2);
    await assertWithdrawn(a); await assertWithdrawn(b);
    const c = await mkPatient();
    await patients.softDeleteMany(tenantId, { all: true } as never, user);
    await assertWithdrawn(c);
  });

  it("merge: the merged-away patient's consents are withdrawn and published; the survivor's are untouched", async () => {
    const survivor = await mkPatient(); const merged = await mkPatient();
    await p360.mergePatients(tenantId, user, survivor, merged);
    await assertWithdrawn(merged);
    assert.equal((await revoked(survivor)).length, 0);
    assert.equal(await prisma.patientRecordShareConsent.count({ where: { patientId: survivor, granted: true } }), 1);
  });
});
