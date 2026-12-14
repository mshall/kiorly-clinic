/**
 * Enterprise §30.1 mandatory scenario (FIXTURE_TESTED): recurring visits → assign → staff unavailable → reassign →
 * complete → one bill → travel cost reconcile. Real Postgres, synthetic tenants only.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { LeaveStatus, LeaveType, PlanKey, RevenueStatus } from "@prisma/client";
import { DateTime } from "luxon";
import { AuditService } from "../audit/audit.service";
import { postRevenue } from "../compliance/post-revenue";
import { buildKit, buildWorld, cleanup, seedVisit, type World } from "../home-visits/hv-test-kit";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import { SlotService } from "../scheduling/slot.service";
import { FamilyUpdateService } from "../nurse/family-update.service";
import { VisitPlanService } from "../nurse/visit-plan.service";
import { CarePlanService } from "../nurse/care-plan.service";
import { VisitRecordService } from "../nurse/visit-record.service";
import {
  assertSingleBillPerAppointment,
  buildCompletedVisitBill,
  reconcileTravelCost,
} from "./nursing-visit-billing.core";
import { isOnApprovedLeave } from "./workforce-availability.core";
import { loadApprovedLeaveSpans } from "./workforce-leave-days";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const Z = "Africa/Cairo";
const address = { district: "nasr-city", line1: "12 Care St", flat: "2" };

describe("Enterprise §30.1 nursing mandatory scenario", () => {
  let w: World;
  let kit: Awaited<ReturnType<typeof buildKit>>;
  let visitPlans: VisitPlanService;
  let records: VisitRecordService;
  const start = DateTime.now().setZone(Z).plus({ days: 28 }).startOf("week").plus({ days: 2 }).toISODate()!;

  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}ent`, { edition: "NURSE", kind: "AGENCY", plan: PlanKey.NURSE_PRO });
    kit = await buildKit(prisma);
    const week = emptyAvailabilityWeek();
    for (const d of Object.values(week.days)) d.slots.push({ start: "09:00", end: "17:00" });
    for (const c of [w.clinician, w.other]) {
      await prisma.clinicianHomeSettings.create({
        data: { tenantId: w.tenantId, clinicianId: c.row.id, acceptsHomeVisits: true, coverageDistrictIds: ["nasr-city"] },
      });
      await prisma.clinicianAvailabilityTemplate.create({
        data: { tenantId: w.tenantId, clinicId: w.clinicId, clinicianId: c.row.id, weekJson: week },
      });
    }
    await prisma.appointmentType.update({ where: { id: w.homeType.id }, data: { depositAmount: 100, minNoticeMinutes: 0, maxDaysAhead: 120 } });
    const outbox = new OutboxEventService(p);
    const slotSvc = new SlotService(p, outbox);
    const plans = new CarePlanService(p, kit.flags, slotSvc, kit.booking, kit.appointments as never, outbox, new AuditService(p));
    visitPlans = new VisitPlanService(p, kit.flags, slotSvc, kit.booking, kit.appointments as never, plans, outbox, new AuditService(p));
    const encounters = {
      finalize: async (_t: string, _v: unknown, id: string) =>
        prisma.encounter.update({ where: { id }, data: { status: "FINALIZED", finalizedAt: new Date(), signedAt: new Date() } }),
    };
    records = new VisitRecordService(p, encounters as never, new AuditService(p));
    process.env.FAMILY_UPDATE_LINK_SECRET = "enterprise-nurse-test-secret";
  });

  after(async () => {
    await prisma.homeVisit.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
    await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("ENT-NU-SCENARIO-001: recurring visit, leave blocks primary, safe reassign, complete, family update, single bill, travel reconcile", async () => {
    const target = { clinicId: w.clinicId, clinicianId: w.clinician.row.id, typeId: w.homeType.id };
    const plan = { kind: "WEEKS" as const, startDate: start, weeks: 2, visitsPerWeek: 1 };
    const a = await visitPlans.availability(w.tenantId, { ...target, plan });
    const booked = await visitPlans.book(w.tenantId, w.admin.jwt, {
      ...target,
      patientId: w.patient.id,
      plan,
      starts: a.suggestion,
      visitAddress: address,
    });
    assert.equal(booked.visitsTotal, 2);
    const first = booked.visits[0]!;
    const hv = await prisma.homeVisit.findFirstOrThrow({ where: { appointmentId: first.appointmentId } });
    await kit.homeVisits.assign(w.tenantId, w.admin.jwt, hv.id, w.clinician.row.id);
    const visitDay = DateTime.fromJSDate(hv.plannedStartsAt, { zone: Z }).toISODate()!;

    const emp = await prisma.employee.create({
      data: {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        employeeNumber: `E${suffix}`,
        firstNameEn: "Primary",
        lastNameEn: "Nurse",
        phone: "+201099999001",
        jobTitle: "Nurse",
        employmentType: "FULL_TIME",
        hireDate: new Date("2020-01-01"),
        salaryBase: 5000,
        userId: w.clinician.row.id,
      },
    });
    await prisma.leaveRequest.create({
      data: {
        employeeId: emp.id,
        type: LeaveType.ANNUAL,
        startDate: new Date(`${visitDay}T00:00:00Z`),
        endDate: new Date(`${visitDay}T00:00:00Z`),
        status: LeaveStatus.APPROVED,
        reason: "Unavailable for home visits",
      },
    });
    const leaves = await loadApprovedLeaveSpans(p, w.tenantId, [w.clinician.row.id], {
      from: hv.plannedStartsAt,
      to: hv.plannedEndsAt,
    });
    assert.equal(isOnApprovedLeave(visitDay, w.clinician.row.id, leaves), true);

    await kit.homeVisits.assign(w.tenantId, w.admin.jwt, hv.id, w.other.row.id);
    const afterAssign = await prisma.homeVisit.findUniqueOrThrow({ where: { id: hv.id } });
    assert.equal(afterAssign.clinicianId, w.other.row.id);
    assert.equal(afterAssign.assignedById, w.admin.row.id);
    const history = await prisma.auditLog.count({ where: { tenantId: w.tenantId, action: "home_visit.assigned", resourceId: hv.id } });
    assert.ok(history >= 2, "assignment history preserved across reassign");

    await seedVisit(prisma, w, { start: hv.plannedStartsAt, state: "CONFIRMED", clinicianId: w.clinician.row.id });
    await assert.rejects(() => kit.homeVisits.assign(w.tenantId, w.admin.jwt, hv.id, w.clinician.row.id), (e) => {
      const c = (e as { getResponse?: () => { code?: string } }).getResponse?.()?.code;
      return c === "CLINICIAN_BUSY";
    });

    await kit.exec.depart(w.tenantId, w.other.jwt, hv.id, { lat: 30.05, lng: 31.33 });
    await kit.exec.arrive(w.tenantId, w.other.jwt, hv.id, { lat: 30.05, lng: 31.33 });
    await prisma.encounter.create({
      data: {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId: w.patient.id,
        clinicianId: w.other.row.id,
        appointmentId: first.appointmentId,
        visitType: "Outpatient",
        status: "DRAFT",
        visitFeeAmount: 300,
        visitFeeCurrency: "EGP",
      },
    });
    await records.getOrCreate(w.tenantId, w.other.jwt, first.appointmentId);
    await records.update(w.tenantId, w.other.jwt, first.appointmentId, {
      assessment: "Stable",
      intervention: "Dressing",
      evaluation: "Improved",
    });
    await records.sign(w.tenantId, w.other.jwt, first.appointmentId);
    await kit.exec.finish(w.tenantId, w.other.jwt, hv.id, {});

    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: first.appointmentId } });
    assert.equal(appt.status, "COMPLETED");

    const sent: { to: string }[] = [];
    const wa = {
      sendTemplateForTenant: async (_t: string, _key: string, to: string) => {
        sent.push({ to });
        return { ok: true };
      },
    };
    await prisma.tenant.update({ where: { id: w.tenantId }, data: { whatsAppRemindersEnabled: true } });
    const familyPatient = await prisma.patient.create({
      data: {
        tenantId: w.tenantId,
        mrn: `FAM-${suffix}`,
        firstNameEn: "Spouse",
        lastNameEn: "Family",
        gender: "F",
        phone: `+2013${suffix.slice(-8)}`,
      },
    });
    await prisma.patientFamilyLink.create({
      data: { tenantId: w.tenantId, fromPatientId: w.patient.id, toPatientId: familyPatient.id, relation: "SPOUSE" },
    });
    await prisma.messagingConsent.create({
      data: { tenantId: w.tenantId, patientId: familyPatient.id, channel: "WHATSAPP", purpose: "FAMILY_UPDATES", granted: true, source: "TEST" },
    });
    const family = new FamilyUpdateService(p, kit.flags, wa as never, new AuditService(p));
    const famRes = await family.sendForVisit(w.tenantId, first.appointmentId);
    assert.equal(famRes.sent, 1);

    const route = await kit.homeVisits.route(w.tenantId, w.other.jwt, { date: visitDay, clinicianId: w.other.row.id });
    const legMinutes =
      route.items.length > 1
        ? Number((route.items[1] as { travelMinutesFromPrevious?: number }).travelMinutesFromPrevious ?? 0)
        : 0;
    const travelCheck = reconcileTravelCost({
      modeledTravelMinutes: legMinutes,
      travelSurchargeMajor: Number(appt.homeSurchargeAmount ?? 0),
    });
    assert.equal(travelCheck.ok, true);

    const bill = buildCompletedVisitBill({
      appointmentId: appt.id,
      baseFeeMajor: Number(appt.feeAmount),
      travelSurchargeMajor: Number(appt.homeSurchargeAmount ?? 0),
    });
    assertSingleBillPerAppointment([bill], appt.id);

    await prisma.$transaction(async (tx) => {
      const { revenueEntryId } = await postRevenue(tx, {
        tenantId: w.tenantId,
        clinicId: w.clinicId,
        patientId: w.patient.id,
        appointmentId: appt.id,
        category: "VISIT_FEE",
        description: "Home nursing visit (service + travel)",
        grossAmount: bill.totalMinor / 100,
        taxAmount: 0,
        netAmount: bill.totalMinor / 100,
        currency: "EGP",
        status: RevenueStatus.RECEIVED,
      });
      assert.ok(revenueEntryId);
    });
    const revenueCount = await prisma.revenueEntry.count({ where: { tenantId: w.tenantId, appointmentId: appt.id } });
    assert.equal(revenueCount, 1, "exactly one revenue row for the completed visit");
  });
});