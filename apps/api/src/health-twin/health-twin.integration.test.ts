/* E51 — body locations: only coded or clinician-confirmed, tenant, clinic, consent, role and flag checks. Synthetic data only. */
import "reflect-metadata";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Reflector } from "@nestjs/core";
import { Gender, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { HealthTwinController } from "./health-twin.controller";
import { HealthTwinService } from "./health-twin.service";

const prisma = createPrismaClient();
const db = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`;

async function seed(tag: string) {
  const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
  const tenantId = (await prisma.tenant.create({ data: { name: `HT ${tag} ${suffix}`, deploymentCell: "frankfurt", marketId: market.id, baseCurrency: "EGP" } })).id;
  const clinic = async (n: string) =>
    (await prisma.clinic.create({
      data: { tenantId, nameEn: `HT ${n}`, nameAr: "م", country: "EG", city: "Cairo", addressEn: "a", addressAr: "ا", locationUrl: "https://maps.example/ht", timezone: "Africa/Cairo", phone: "201000000406", email: `ht.${tag}.${n}.${suffix}@example.com`, licenseNumber: `HT-${tag}-${n}-${suffix}`, defaultCurrency: "EGP" },
    })).id;
  const clinicId = await clinic("main");
  const otherClinicId = await clinic("other");
  const patient = async (n: string) =>
    (await prisma.patient.create({ data: { tenantId, mrn: `HT-${tag}-${n}-${suffix}`, firstNameEn: "Synthetic", lastNameEn: n, gender: Gender.F, homeBranchId: clinicId, phone: `20${n.charCodeAt(0)}${tag.charCodeAt(0)}${suffix.slice(-7)}` } })).id;
  const first = await patient("one");
  const second = await patient("two");
  const problem = async (patientId: string, labelEn: string) =>
    (await prisma.patientActiveProblem.create({ data: { tenantId, patientId, labelEn } })).id;
  return { tenantId, clinicId, otherClinicId, first, second, firstProblem: await problem(first, "Synthetic problem one"), secondProblem: await problem(second, "Synthetic problem two") };
}

describe("health twin marks", () => {
  let a: Awaited<ReturnType<typeof seed>>;
  let b: Awaited<ReturnType<typeof seed>>;
  let entitled = false;
  const audit = new AuditService(db);
  const consent = new ConsentPolicyService(db, audit);
  const svc = new HealthTwinService(db, audit, consent, { isEntitled: async () => entitled } as never);
  const as = (tenantId: string, role: UserRole): JwtUser => ({ userId: `u-${role}-${tenantId}`, tenantId, role }) as JwtUser;
  const doctor = () => as(a.tenantId, UserRole.PHYSICIAN);
  const grant = (tenantId: string, patientId: string, granted: boolean) =>
    consent.capture(tenantId, patientId, "DATA_PROCESSING", { granted, source: "test" });

  before(async () => {
    await prisma.$connect();
    a = await seed("a");
    b = await seed("b");
    for (const t of [a, b])
      for (const role of Object.values(UserRole))
        await prisma.user.create({ data: { id: `u-${role}-${t.tenantId}`, tenantId: t.tenantId, email: `${role}.${t.tenantId}@example.com`.toLowerCase(), displayName: "Synthetic", passwordHash: "x", role } });
    // D-45/D-46: the tenant physician is explicitly assigned to its clinic through an active HR Employee record.
    for (const t of [a, b]) await prisma.employee.create({ data: { tenantId: t.tenantId, userId: `u-${UserRole.PHYSICIAN}-${t.tenantId}`, clinicId: t.clinicId, employeeNumber: `HT-DOC-${t.tenantId}`, firstNameEn: "Synthetic", lastNameEn: "Doctor", phone: "201000000408", jobTitle: "Physician", employmentType: "FULL_TIME", hireDate: new Date(), salaryBase: 0 } });
    for (const [t, p] of [[a, a.first], [a, a.second], [b, b.first]] as const) await grant(t.tenantId, p, true);
  });
  after(async () => {
    const tenantId = { in: [a?.tenantId, b?.tenantId].filter(Boolean) as string[] };
    await prisma.healthTwinAnatomyConfirmation.deleteMany({ where: { tenantId } });
    await prisma.$disconnect();
  });

  it("returns nothing until a clinician confirms, and never guesses from the record text or code", async () => {
    const res = await svc.marks(a.tenantId, doctor(), a.first);
    assert.deepEqual(res.marks, []);
    assert.equal(res.canConfirm, true);
  });

  it("confirm, show with source and date, withdraw; each step is audited", async () => {
    const body = { sourceRecordType: "active-problem" as const, sourceRecordId: a.firstProblem, anatomyId: "organ.liver" };
    const { id } = await svc.confirm(a.tenantId, doctor(), a.first, body);
    assert.equal((await svc.confirm(a.tenantId, doctor(), a.first, body)).id, id, "repeat is the same confirmation");
    const [mark] = (await svc.marks(a.tenantId, doctor(), a.first)).marks;
    assert.equal(mark.confirmationId, id);
    assert.equal(mark.recordId, a.firstProblem);
    assert.equal(mark.sourceSystem, "Kiorly Clinic");
    assert.ok(mark.effectiveAt && mark.recordedAt);
    assert.deepEqual(mark.anatomy, [{ anatomyId: "organ.liver", confirmedBy: "clinician" }]);
    // patient switch: the second patient of the same organization sees none of it
    assert.deepEqual((await svc.marks(a.tenantId, doctor(), a.second)).marks, []);
    await assert.rejects(svc.withdraw(a.tenantId, doctor(), a.second, id), /Confirmation not found/);
    await svc.withdraw(a.tenantId, doctor(), a.first, id);
    assert.deepEqual((await svc.marks(a.tenantId, doctor(), a.first)).marks, []);
    const kept = await prisma.healthTwinAnatomyConfirmation.findUniqueOrThrow({ where: { id } });
    assert.ok(kept.withdrawnAt, "withdrawal keeps history");
    const actions = (await prisma.auditLog.findMany({ where: { tenantId: a.tenantId } })).map((r) => r.action);
    for (const action of ["HEALTH_TWIN_MARKS_VIEWED", "HEALTH_TWIN_LOCATION_CONFIRMED", "HEALTH_TWIN_LOCATION_WITHDRAWN"]) assert.ok(actions.includes(action), action);
  });

  it("refuses another patient's record and another organization", async () => {
    const body = { sourceRecordType: "active-problem" as const, sourceRecordId: a.secondProblem, anatomyId: "organ.liver" };
    await assert.rejects(svc.confirm(a.tenantId, doctor(), a.first, body), /does not belong to this patient/);
    await assert.rejects(svc.confirm(a.tenantId, doctor(), a.first, { ...body, sourceRecordId: b.firstProblem }), /does not belong to this patient/);
    await assert.rejects(svc.marks(b.tenantId, as(b.tenantId, UserRole.PHYSICIAN), a.first), /Patient not found/);
    await assert.rejects(svc.marks(a.tenantId, doctor(), b.first), /Patient not found/);
  });

  it("denies roles without clinical access, and confirming by a nurse", async () => {
    for (const role of [UserRole.RECEPTIONIST, UserRole.FINANCE_OFFICER, UserRole.CALL_CENTER, UserRole.GROUP_ADMIN])
      await assert.rejects(svc.marks(a.tenantId, as(a.tenantId, role), a.first), /Your role cannot/);
    const nurse = as(a.tenantId, UserRole.NURSE);
    assert.equal((await svc.marks(a.tenantId, nurse, a.first)).canConfirm, false);
    await assert.rejects(svc.confirm(a.tenantId, nurse, a.first, { sourceRecordType: "active-problem", sourceRecordId: a.firstProblem, anatomyId: "organ.liver" }), /Your role cannot/);
  });

  it("denies a manager-scoped clinic list and a physician whose clinics never saw the patient", async () => {
    const userId = `scoped-${suffix}`;
    await prisma.user.create({ data: { id: userId, tenantId: a.tenantId, email: `scoped.${suffix}@example.com`, displayName: "Synthetic", passwordHash: "x", role: UserRole.PHYSICIAN } });
    await prisma.employee.create({ data: { tenantId: a.tenantId, userId, clinicId: a.otherClinicId, employeeNumber: `E-${suffix}`, firstNameEn: "Synthetic", lastNameEn: "Doctor", firstNameAr: "ط", lastNameAr: "ط", phone: "201000000407", jobTitle: "Physician", employmentType: "FULL_TIME", hireDate: new Date(), salaryBase: 0 } as never });
    await assert.rejects(svc.marks(a.tenantId, { ...doctor(), userId }, a.first), /Patient not found/);
  });

  it("needs the patient's data consent, and stops when it is withdrawn", async () => {
    await assert.rejects(svc.marks(b.tenantId, as(b.tenantId, UserRole.PHYSICIAN), b.second), /consent/i);
    await grant(a.tenantId, a.second, false);
    await assert.rejects(svc.marks(a.tenantId, doctor(), a.second), /consent/i);
  });

  it("reports coded teeth only with the dental entitlement and never calls an untouched tooth normal", async () => {
    await prisma.dentalChartTooth.createMany({
      data: [
        { tenantId: a.tenantId, patientId: a.first, toothFdi: 36, status: "CARIES" },
        { tenantId: a.tenantId, patientId: a.first, toothFdi: 11, status: "HEALTHY" },
      ],
    });
    assert.deepEqual((await svc.marks(a.tenantId, doctor(), a.first)).marks, []);
    entitled = true;
    const marks = (await svc.marks(a.tenantId, doctor(), a.first)).marks;
    assert.deepEqual(marks.map((m) => m.anatomy[0]), [{ system: "FDI", code: "36", confirmedBy: "source-code" }]);
  });

  it("is closed when the flag is off", async () => {
    const context = { getHandler: () => HealthTwinController.prototype.marks, getClass: () => HealthTwinController, switchToHttp: () => ({ getRequest: () => ({ user: doctor() }) }) };
    const off = new FeatureGuard(new Reflector(), { evaluate: async () => ({ effective: false, source: "gate", scope: "global" }) } as never);
    await assert.rejects(off.canActivate(context as never));
  });
});
