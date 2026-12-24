import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ForbiddenException, HttpException, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { FhirController } from "./fhir.controller";
import { FHIR_EXPORT_LIMITS } from "./fhir-export-throttle";
import { FhirExportService } from "./fhir-export.service";

/** E12 on real Postgres: content, draft exclusion, tenant isolation, role gate, branch scope, audit, flag OFF = 404, and no writes by an export. */
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const svc = new FhirExportService(p, new AuditService(p));
const ctl = new FhirController(svc);
const stamp = Date.now();

describe("E12 FHIR export", () => {
  let a: { id: string; clinicId: string; patientId: string; admin: JwtUser; desk: JwtUser; doc: JwtUser };
  let b: { admin: JwtUser };
  const user = (tenantId: string, userId: string, role: UserRole, email: string) => ({ userId, tenantId, email, role, additionalRoles: [] }) as unknown as JwtUser;
  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const mkOrg = async (tag: string) => {
      const tenantId = (await prisma.tenant.create({ data: { name: `E12 ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
      const clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: `E12 ${tag}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "S", addressAr: "ش", locationUrl: "https://maps.example/e12", timezone: base.timezone, phone: base.phone, email: `e12.${tag}.${stamp}@example.com`, licenseNumber: `E12${tag}-${stamp}`, defaultCurrency: base.defaultCurrency } })).id;
      const mk = async (role: UserRole, n: string) => { const u = await prisma.user.create({ data: { tenantId, email: `e12.${tag}.${n}.${stamp}@example.com`, passwordHash: "x", displayName: n, role } }); return user(tenantId, u.id, role, u.email); };
      const admin = await mk(UserRole.GROUP_ADMIN, "admin"), desk = await mk(UserRole.RECEPTIONIST, "desk"), doc = await mk(UserRole.PHYSICIAN, "doc");
      // D-45/D-46: a physician's clinic scope comes from an explicit active HR assignment; without it the export is denied.
      await prisma.employee.create({ data: { tenantId, clinicId, userId: doc.userId, employeeNumber: `E12-${tag}-${stamp}`, firstNameEn: "E12", lastNameEn: "Doc", phone: "+201077712009", jobTitle: "Physician", employmentType: "FULL_TIME", hireDate: new Date(), salaryBase: 0 } });
      return { tenantId, clinicId, admin, desk, doc };
    };
    const A = await mkOrg("A"); const B = await mkOrg("B");
    const patient = await prisma.patient.create({ data: { tenantId: A.tenantId, mrn: `E12-${stamp}`, firstNameEn: "Fhir", lastNameEn: "Test", gender: "F", phone: "+201077712001", dob: new Date("1985-03-04"), nationalId: "29001010101010" } });
    await prisma.patientAllergy.create({ data: { tenantId: A.tenantId, patientId: patient.id, code: "PENICILLIN" } });
    const enc = (status: "FINALIZED" | "DRAFT", cc: string) => prisma.encounter.create({ data: { tenantId: A.tenantId, clinicId: A.clinicId, patientId: patient.id, clinicianId: A.doc.userId, status, visitType: "CONSULT", chiefComplaint: cc, finalizedAt: status === "FINALIZED" ? new Date() : null } });
    const done = await enc("FINALIZED", "cough"); const draft = await enc("DRAFT", "draft-only-complaint");
    await prisma.diagnosis.create({ data: { tenantId: A.tenantId, encounterId: done.id, icd10Code: "J20.9", descriptionEn: "Acute bronchitis", isPrimary: true } });
    await prisma.diagnosis.create({ data: { tenantId: A.tenantId, encounterId: draft.id, icd10Code: "Z00", descriptionEn: "draft-diagnosis" } });
    await prisma.encounterMedication.create({ data: { tenantId: A.tenantId, encounterId: done.id, drugName: "Amoxicillin 500mg", dosage: "1 cap" } });
    a = { id: A.tenantId, clinicId: A.clinicId, patientId: patient.id, admin: A.admin, desk: A.desk, doc: A.doc };
    b = { admin: B.admin };
  });
  after(async () => { delete process.env.FHIR_EXPORT_ENABLED; await prisma.$disconnect(); });

  it("kill switch FHIR_EXPORT_ENABLED=false: 404 and no audit row", async () => {
    process.env.FHIR_EXPORT_ENABLED = "false";
    assert.throws(() => ctl.bundle(a.admin, a.patientId), NotFoundException);
    assert.equal(await prisma.auditLog.count({ where: { tenantId: a.id, action: "FHIR_EXPORT" } }), 0);
  });

  it("default ON (flag unset): bundle holds the finalized record only, omits national id, and the export is audited and writes nothing else", async () => {
    delete process.env.FHIR_EXPORT_ENABLED; // founder order 26 Dec 2026: unset means ON
    const before = await prisma.encounter.count({ where: { tenantId: a.id } });
    const bundle = (await ctl.bundle(a.admin, a.patientId)) as Awaited<ReturnType<FhirExportService["patientBundle"]>>;
    const types = bundle.entry.map((e) => e.resource.resourceType).sort();
    assert.deepEqual(types, ["AllergyIntolerance", "Condition", "Encounter", "MedicationRequest", "Patient"]);
    const s = JSON.stringify(bundle);
    for (const leak of ["29001010101010", "draft-only-complaint", "draft-diagnosis"]) assert.ok(!s.includes(leak), leak);
    assert.equal(await prisma.encounter.count({ where: { tenantId: a.id } }), before);
    const log = await prisma.auditLog.findMany({ where: { tenantId: a.id, action: "FHIR_EXPORT" } });
    assert.equal(log.length, 1);
    assert.equal(log[0].resourceId, a.patientId);
    assert.equal(log[0].actorId, a.admin.userId);
  });

  it("roles: reception is refused, a physician with branch access is served", async () => {
    process.env.FHIR_EXPORT_ENABLED = "true";
    await assert.rejects(() => svc.patientBundle(a.desk, a.patientId), ForbiddenException);
    assert.equal((await svc.patientBundle(a.doc, a.patientId)).resourceType, "Bundle");
  });

  it("another organisation, an unknown id and a soft-deleted patient all answer 404", async () => {
    process.env.FHIR_EXPORT_ENABLED = "true";
    await assert.rejects(() => svc.patientBundle(b.admin, a.patientId), NotFoundException);
    await assert.rejects(() => svc.patientBundle(a.admin, "nope"), NotFoundException);
    const gone = await prisma.patient.create({ data: { tenantId: a.id, mrn: `E12G-${stamp}`, firstNameEn: "G", lastNameEn: "One", gender: "M", phone: "+201077712002", deletedAt: new Date() } });
    await assert.rejects(() => svc.patientBundle(a.admin, gone.id), NotFoundException);
  });

  it("rate limited per user on the shared Postgres limiter: 429 after the budget, another user of the organisation is still served, nothing extra is audited for refused calls", async () => {
    delete process.env.FHIR_EXPORT_ENABLED;
    const before = await prisma.auditLog.count({ where: { tenantId: a.id, action: "FHIR_EXPORT" } });
    let served = 0;
    let refused: unknown;
    for (let i = 0; i < FHIR_EXPORT_LIMITS.user.limit + 5; i++) {
      try { await svc.patientBundle(a.doc, a.patientId); served++; } catch (e) { refused = e; break; }
    }
    assert.ok(refused instanceof HttpException && refused.getStatus() === 429, "the user is refused with 429");
    assert.ok(served >= 1 && served <= FHIR_EXPORT_LIMITS.user.limit, `served ${served} within the budget`);
    assert.equal((await svc.patientBundle(a.admin, a.patientId)).resourceType, "Bundle", "a different user is not affected");
    assert.equal(await prisma.auditLog.count({ where: { tenantId: a.id, action: "FHIR_EXPORT" } }), before + served + 1);
  });
});
