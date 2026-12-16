/**
 * CM04 on a real database: flag OFF refuses and the patient record is untouched; the address and emergency contact are stored encrypted (no plain text in
 * the row or the audit metadata); memberships validate the payer per organisation, keep one active primary, end without deleting; a merge moves them.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AuditService } from "../audit/audit.service";
import { buildKit, buildWorld, cleanup, snapshotFor, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { MpiLineageService } from "./mpi-lineage.service";
import { Patient360Service } from "./patient-360.service";
import { PatientProfileService } from "./patient-profile.service";
import { PatientsService } from "./patients.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const navTabs = { assertMutateTab: async () => undefined, assertDeleteTab: async () => undefined, assertViewTab: async () => undefined } as never;
const code = async (x: Promise<unknown>) => {
  try {
    await x;
    return "OK";
  } catch (e) {
    const r = (e as { getResponse?: () => { code?: string } | string }).getResponse?.();
    return (typeof r === "object" && r?.code) || (e as { status?: number }).status || String(e);
  }
};

describe("CM04 patient profile v2", () => {
  let w: World, other: World;
  let on: PatientProfileService, off: PatientProfileService;
  let payerId = "", payer2 = "", otherPayer = "";
  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}pp`);
    other = await buildWorld(prisma, `${suffix}po`);
    // a clinic admin sees the patients of the branches in their scope (PatientsService.getById, unchanged)
    await prisma.clinicAdminScope.create({ data: { tenantId: w.tenantId, userId: w.admin.row.id, clinicId: w.clinicId } });
    await prisma.patient.update({ where: { id: w.patient.id }, data: { homeBranchId: w.clinicId } });
    payerId = (await prisma.payerCompany.create({ data: { tenantId: w.tenantId, nameEn: `Acme ${suffix}`, nameAr: "أكمي" } })).id;
    payer2 = (await prisma.payerCompany.create({ data: { tenantId: w.tenantId, nameEn: `Beta ${suffix}` } })).id;
    otherPayer = (await prisma.payerCompany.create({ data: { tenantId: other.tenantId, nameEn: `Other ${suffix}` } })).id;
    const audit = new AuditService(p);
    const patients = new PatientsService(p, {} as never, navTabs, {} as never, audit);
    on = new PatientProfileService(p, patients, audit, (await buildKit(prisma, snapshotFor({ gates: { "clinic.patient_profile_v2": true } }))).flags);
    off = new PatientProfileService(p, patients, audit, (await buildKit(prisma, snapshotFor({ off: ["clinic.patient_profile_v2"] }))).flags);
  });
  after(async () => {
    for (const x of [w, other]) await cleanup(prisma, x.tenantId);
    await prisma.$disconnect();
  });

  it("flag OFF refuses every call and writes nothing", async () => {
    assert.equal(await code(off.get(w.tenantId, w.admin.jwt, w.patient.id)), "FEATURE_DISABLED");
    assert.equal(await code(off.updateDetails(w.tenantId, w.admin.jwt, w.patient.id, { preferredLanguage: "ar" })), "FEATURE_DISABLED");
    assert.equal(await code(off.addMembership(w.tenantId, w.admin.jwt, w.patient.id, { payerCompanyId: payerId, memberNumber: "M1" })), "FEATURE_DISABLED");
    assert.equal(await prisma.patientProfileDetails.count({ where: { tenantId: w.tenantId } }), 0);
  });

  it("details: optional, encrypted at rest, partial updates keep other fields, null clears; the patient row is unchanged", async () => {
    const before = await prisma.patient.findUniqueOrThrow({ where: { id: w.patient.id } });
    const empty = await on.get(w.tenantId, w.admin.jwt, w.patient.id);
    assert.deepEqual([empty.address, empty.emergencyContact, empty.preferredLanguage, empty.memberships.length], [null, null, null, 0]);
    const r = await on.updateDetails(w.tenantId, w.admin.jwt, w.patient.id, { address: { line1: "12 Tahrir Street", city: "Cairo" }, emergencyContact: { name: "Mona Hassan", phone: "+201001234567", relation: "Sister" }, preferredLanguage: "ar", preferredChannel: "WHATSAPP" });
    assert.deepEqual(r.address, { line1: "12 Tahrir Street", city: "Cairo" });
    assert.equal(r.emergencyContact?.name, "Mona Hassan");
    const row = await prisma.patientProfileDetails.findUniqueOrThrow({ where: { patientId: w.patient.id } });
    const raw = JSON.stringify(row);
    for (const plain of ["Tahrir", "Mona", "201001234567"]) assert.ok(!raw.includes(plain), `${plain} is not stored in plain text`);
    const audits = await prisma.auditLog.findMany({ where: { tenantId: w.tenantId, action: "patient.profile_details.update" } });
    assert.ok(audits.length === 1 && !JSON.stringify(audits[0]!.metadata).includes("Tahrir"), "audit holds field names only");
    const r2 = await on.updateDetails(w.tenantId, w.admin.jwt, w.patient.id, { preferredChannel: "SMS", emergencyContact: null });
    assert.deepEqual([r2.preferredChannel, r2.preferredLanguage, r2.emergencyContact, r2.address?.city], ["SMS", "ar", null, "Cairo"]);
    assert.equal(await code(on.updateDetails(w.tenantId, w.admin.jwt, w.patient.id, { emergencyContact: { name: "Only name" } })), "EMERGENCY_CONTACT_INCOMPLETE");
    assert.equal(await code(on.updateDetails(w.tenantId, w.admin.jwt, w.patient.id, { preferredLanguage: "de" })), "PROFILE_FIELD_INVALID");
    assert.equal((await on.updateDetails(w.tenantId, w.admin.jwt, w.patient.id, { preferredLanguage: "fr" })).preferredLanguage, "fr"); // W2-CL-API: fr and es are accepted additively
    await on.updateDetails(w.tenantId, w.admin.jwt, w.patient.id, { preferredLanguage: "ar" });
    const after = await prisma.patient.findUniqueOrThrow({ where: { id: w.patient.id } });
    assert.deepEqual({ ...after, updatedAt: null }, { ...before, updatedAt: null }, "the patient record itself is not touched");
    assert.equal(await code(on.get(other.tenantId, other.admin.jwt, w.patient.id)), 404, "another organisation cannot read it");
  });

  it("memberships: payer of this organisation only, first is primary, one active primary, end keeps history, status by date", async () => {
    const pid = w.patient.id;
    assert.equal(await code(on.addMembership(w.tenantId, w.admin.jwt, pid, { payerCompanyId: otherPayer, memberNumber: "X" })), "PAYER_NOT_FOUND");
    assert.equal(await code(on.addMembership(w.tenantId, w.admin.jwt, pid, { payerCompanyId: payerId, memberNumber: "" })), "MEMBER_NUMBER_REQUIRED");
    assert.equal(await code(on.addMembership(w.tenantId, w.admin.jwt, pid, { payerCompanyId: payerId, memberNumber: "A1", validFrom: "2027-03-01", validUntil: "2027-01-01" })), "MEMBERSHIP_DATES_INVALID");
    let r = await on.addMembership(w.tenantId, w.admin.jwt, pid, { payerCompanyId: payerId, memberNumber: "A-1001", validUntil: "2020-01-01" });
    assert.equal(r.memberships[0]!.isPrimary, true, "the first card is primary");
    assert.equal(r.memberships[0]!.status, "EXPIRED");
    r = await on.addMembership(w.tenantId, w.admin.jwt, pid, { payerCompanyId: payer2, memberNumber: "B-2002", isPrimary: true });
    assert.equal(r.memberships.filter((m) => m.isPrimary).length, 1);
    const b = r.memberships.find((m) => m.memberNumber === "B-2002")!;
    assert.equal(b.isPrimary, true);
    assert.equal(b.status, "ACTIVE");
    r = await on.updateMembership(w.tenantId, w.admin.jwt, pid, b.id, { validUntil: "2099-12-31", planRef: "GOLD" });
    assert.deepEqual([r.memberships.find((m) => m.id === b.id)!.validUntil, r.memberships.find((m) => m.id === b.id)!.planRef], ["2099-12-31", "GOLD"]);
    r = await on.endMembership(w.tenantId, w.admin.jwt, pid, b.id);
    const ended = r.memberships.find((m) => m.id === b.id)!;
    assert.deepEqual([ended.status, ended.isPrimary, r.memberships.length], ["ENDED", false, 2], "ended, kept as history");
    assert.equal(await code(on.updateMembership(w.tenantId, w.admin.jwt, pid, b.id, { memberNumber: "Z" })), "MEMBERSHIP_ENDED");
  });

  it("a patient merge moves memberships to the survivor (secondary when it has a primary) and details only when it has none", async () => {
    const survivor = await prisma.patient.create({ data: { tenantId: w.tenantId, mrn: `MRN-S-${suffix}`, firstNameEn: "Sur", lastNameEn: "Vivor", gender: "F", phone: `+2011${suffix}`, homeBranchId: w.clinicId } });
    await on.addMembership(w.tenantId, w.admin.jwt, survivor.id, { payerCompanyId: payerId, memberNumber: "S-1" });
    const before = await prisma.patientInsuranceMembership.count({ where: { patientId: w.patient.id } });
    await new Patient360Service(p, {} as never, new MpiLineageService(p)).mergePatients(w.tenantId, w.admin.jwt, survivor.id, w.patient.id);
    const r = await on.get(w.tenantId, w.admin.jwt, survivor.id);
    assert.equal(r.memberships.length, before + 1);
    assert.equal(r.memberships.filter((m) => m.isPrimary && m.active).length, 1, "still one active primary");
    assert.equal(r.address?.city, "Cairo", "the survivor had no details: the merged patient's move over");
  });
});
