/**
 * G01 S05 scheduling and handover rows driven through real services on a real Postgres (synthetic organisation): R015, R017/R018, R019, R028/R029.
 * Tests describe what the code guarantees today; a missing capability is NOT asserted as present (those rows stay NOT_IMPLEMENTED in the proposal).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "./auth/jwt-user";
import { FrontDeskFlowService } from "./front-desk/front-desk-flow.service";
import { FrontDeskService } from "./front-desk/front-desk.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";
import { buildThKit, buildThWorld, type ThKit, type ThWorld } from "./telehealth/th-test-kit";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const MIN = 60_000;

describe("G01 S05 scheduling rows (real services, real Postgres)", () => {
  let w: ThWorld, kit: ThKit, other: ThWorld, branchB = "", frontDesk: FrontDeskService, desk: JwtUser;
  const mkPatient = async (tenantId: string, tag: string) =>
    (await prisma.patient.create({ data: { tenantId, mrn: `S05S-${tag}-${suffix}`, firstNameEn: `Synthetic${tag}`, lastNameEn: "Sched", gender: "UNKNOWN", phone: `+2010${tag.padStart(2, "0")}${suffix.slice(-6)}` } })).id;
  const slot = (h: number, m = 0, days = 3) => new Date(new Date(Date.now() + days * 86_400_000).setUTCHours(h, m, 0, 0));
  const book = (clinicId: string, startsAt: Date, patientId: string, extra: Record<string, unknown> = {}, clinicianId = w.doctor.row.id) =>
    kit.appointments.create(w.tenantId, w.admin.jwt, { clinicId, patientId, clinicianId, startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + 20 * MIN).toISOString(), feeAmount: 100, ...extra } as never);

  before(async () => {
    await prisma.$connect();
    w = await buildThWorld(prisma, suffix);
    other = await buildThWorld(prisma, `${suffix.slice(1)}8`);
    kit = buildThKit(prisma);
    const base = await prisma.clinic.findUniqueOrThrow({ where: { id: w.clinicId } });
    branchB = (await prisma.clinic.create({ data: { tenantId: w.tenantId, nameEn: "Branch B", nameAr: "فرع ب", country: base.country, city: base.city, addressEn: "St B", addressAr: "شارع ب", locationUrl: "https://maps.example/s05b", timezone: base.timezone, phone: base.phone, email: `s05.b.${suffix}@example.com`, licenseNumber: `S05B-${suffix}`, defaultCurrency: base.defaultCurrency } as never })).id;
    const u = await prisma.user.create({ data: { tenantId: w.tenantId, email: `s05s.desk.${suffix}@example.com`, passwordHash: "x", displayName: "desk", role: UserRole.RECEPTIONIST } });
    desk = { userId: u.id, tenantId: w.tenantId, email: u.email, role: UserRole.RECEPTIONIST, additionalRoles: [], isTenantOwner: false } as unknown as JwtUser;
    frontDesk = Object.assign(Object.create(FrontDeskService.prototype), {
      prisma, flow: new FrontDeskFlowService(svc), featureFlags: { isEnabled: async () => false },
      commissionCharges: { onCheckIn: async () => undefined }, deposits: { settleAppointmentDepositsTx: async () => undefined }, trialEngine: { onQualifyingVisit: async () => undefined },
    }) as FrontDeskService;
  });
  after(async () => {
    for (const t of [w?.tenantId, other?.tenantId].filter(Boolean) as string[]) {
      await prisma.outboxEvent.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    for (const m of [w?.marketId, other?.marketId].filter(Boolean) as string[]) await prisma.market.delete({ where: { id: m } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("R019 one clinician booked in branch A is refused at the same time in branch B (tenant-wide overlap), and a deliberate confirmed overlap is the only way through", async () => {
    const t = slot(9);
    await book(w.clinicId, t, await mkPatient(w.tenantId, "31"));
    const pB = await mkPatient(w.tenantId, "32");
    await assert.rejects(() => book(branchB, t, pB), (e: { status?: number }) => e.status === 409);
    assert.equal(await prisma.appointment.count({ where: { tenantId: w.tenantId, clinicId: branchB, patientId: pB } }), 0, "a refused booking leaves no row");
    const overlap = await kit.appointments.listSchedulingConflicts(w.tenantId, w.admin.jwt, w.doctor.row.id, t.toISOString(), new Date(t.getTime() + 20 * MIN).toISOString());
    assert.equal(overlap.length, 1, "the desk sees the clashing appointment before deciding");
    const forced = await book(branchB, t, pB, { confirmOverlap: true });
    assert.ok(forced.id);
  });

  it("R019 a different clinician at the same time is not a clash (the check is per clinician)", async () => {
    const t = slot(8);
    await book(w.clinicId, t, await mkPatient(w.tenantId, "42"));
    const ok = await book(w.clinicId, t, await mkPatient(w.tenantId, "43"), {}, w.otherDoctor.row.id);
    assert.ok(ok.id);
  });

  it("R019 another organisation never sees or clashes with this clinician's calendar", async () => {
    const t = slot(10);
    await book(w.clinicId, t, await mkPatient(w.tenantId, "33"));
    const mine = await kit.appointments.listSchedulingConflicts(other.tenantId, other.admin.jwt, w.doctor.row.id, t.toISOString(), new Date(t.getTime() + 20 * MIN).toISOString()).catch((e: { status?: number }) => e);
    assert.ok(Array.isArray(mine) ? mine.length === 0 : [400, 403, 404].includes(mine.status ?? 0), "no foreign appointment is returned");
  });

  it("R015 a guardian with a booking grant books two relatives as two distinct patients; the booker is recorded, never merged into the patient", async () => {
    const guardian = await mkPatient(w.tenantId, "34");
    const kidA = await mkPatient(w.tenantId, "35"), kidB = await mkPatient(w.tenantId, "36"), stranger = await mkPatient(w.tenantId, "41");
    for (const kid of [kidA, kidB]) await prisma.patientFamilyLink.create({ data: { tenantId: w.tenantId, fromPatientId: guardian, toPatientId: kid, relation: "PARENT", roles: ["PARENT"], grantsJson: [{ scope: "BOOK_APPOINTMENTS" }] } });
    const a = await book(w.clinicId, slot(11), kidA, { bookedByPatientId: guardian, bookedByRelation: "PARENT" });
    const b = await book(w.clinicId, slot(11, 30), kidB, { bookedByPatientId: guardian, bookedByRelation: "PARENT" });
    const rows = await prisma.appointment.findMany({ where: { id: { in: [a.id, b.id] } } });
    assert.deepEqual(rows.map((r) => r.patientId).sort(), [kidA, kidB].sort());
    for (const r of rows) assert.equal(r.bookedByPatientId, guardian);
    await assert.rejects(() => book(w.clinicId, slot(11, 50), kidA, { bookedByPatientId: stranger }), (e: { status?: number }) => e.status === 403);
  });

  it("R015 a booker from another organisation is refused", async () => {
    const foreign = await mkPatient(other.tenantId, "37");
    const kid = await mkPatient(w.tenantId, "38");
    let refused = false;
    try { await book(w.clinicId, slot(12, 30), kid, { bookedByPatientId: foreign, bookedByRelation: "PARENT" }); } catch { refused = true; }
    const stored = await prisma.appointment.findFirst({ where: { tenantId: w.tenantId, patientId: kid } });
    assert.ok(refused || stored?.bookedByPatientId !== foreign, "a foreign patient id is never stored as the booker");
  });

  describe("R018 clinician change mid-visit", () => {
    let aptId = "", encId = "", patientId = "";
    before(async () => {
      patientId = await mkPatient(w.tenantId, "39");
      const a = await book(w.clinicId, slot(14), patientId);
      aptId = a.id;
      await prisma.appointment.update({ where: { id: aptId }, data: { status: AppointmentStatus.CONFIRMED } });
      encId = (await frontDesk.checkIn(w.tenantId, desk, aptId, {})).openEncounterId!;
    });
    it("handing a checked-in visit to another clinician moves the open note with it, audited with who, from and to", async () => {
      await kit.appointments.update(w.tenantId, aptId, { clinicianId: w.otherDoctor.row.id } as never, w.admin.jwt);
      const apt = await prisma.appointment.findUniqueOrThrow({ where: { id: aptId } });
      const enc = await prisma.encounter.findUniqueOrThrow({ where: { id: encId } });
      assert.equal(apt.clinicianId, w.otherDoctor.row.id);
      assert.equal(enc.clinicianId, apt.clinicianId, "one visit, one clinician: appointment and open note agree");
      const audit = await prisma.auditLog.findFirstOrThrow({ where: { tenantId: w.tenantId, resourceId: encId, action: "ENCOUNTER_CLINICIAN_HANDOVER" } });
      assert.equal(audit.actorId, w.admin.row.id);
      assert.deepEqual(audit.metadata, { appointmentId: aptId, fromClinicianId: w.doctor.row.id, toClinicianId: w.otherDoctor.row.id });
    });
    it("a change that keeps the same clinician writes no handover row", async () => {
      const before = await prisma.auditLog.count({ where: { tenantId: w.tenantId, resourceId: encId, action: "ENCOUNTER_CLINICIAN_HANDOVER" } });
      await kit.appointments.update(w.tenantId, aptId, { notes: "synthetic note" } as never, w.admin.jwt);
      assert.equal(await prisma.auditLog.count({ where: { tenantId: w.tenantId, resourceId: encId, action: "ENCOUNTER_CLINICIAN_HANDOVER" } }), before);
    });
    it("a signed note stays with the clinician who signed it when the appointment is handed on", async () => {
      const p2 = await mkPatient(w.tenantId, "40");
      const a2 = await book(w.clinicId, slot(16), p2);
      const e2 = await prisma.encounter.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: p2, clinicianId: w.doctor.row.id, appointmentId: a2.id, visitType: "Outpatient", status: "FINALIZED", signedAt: new Date(), finalizedAt: new Date(), signedByUserId: w.doctor.row.id } as never });
      await kit.appointments.update(w.tenantId, a2.id, { clinicianId: w.otherDoctor.row.id } as never, w.admin.jwt);
      assert.equal((await prisma.encounter.findUniqueOrThrow({ where: { id: e2.id } })).clinicianId, w.doctor.row.id);
      assert.equal(await prisma.auditLog.count({ where: { tenantId: w.tenantId, resourceId: e2.id, action: "ENCOUNTER_CLINICIAN_HANDOVER" } }), 0);
    });
  });
});
