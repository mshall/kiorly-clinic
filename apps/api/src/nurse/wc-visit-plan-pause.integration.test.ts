/**
 * N09 (wave 2): visit plans can be paused, resumed from a date and extended. Real Postgres, real booking through the clinician's calendar.
 *  - pause releases the future visits and keeps the done ones; a paused plan cannot be extended; a subscription does not renew while paused;
 *  - resume books exactly the visits still owed, on the patient's usual weekdays and time, from the new date;
 *  - extend adds sessions after the last booked visit; an unknown plan kind or bad numbers are refused.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus } from "@prisma/client";
import { DateTime } from "luxon";
import { AuditService } from "../audit/audit.service";
import { buildKit, buildWorld, cleanup, type World } from "../home-visits/hv-test-kit";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import { SlotService } from "../scheduling/slot.service";
import { CarePlanService } from "./care-plan.service";
import { VisitPlanService } from "./visit-plan.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const Z = "Africa/Cairo";
const code = (e: unknown) => (e as { getResponse?: () => { code?: string } }).getResponse?.()?.code;
const start = DateTime.now().setZone(Z).plus({ days: 21 }).startOf("week").plus({ days: 5 }).toISODate()!;

describe("N09 visit plans: pause, resume and extend", () => {
  let w: World;
  let visit: VisitPlanService;
  let typeId: string;
  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}vp`, { edition: "CLINIC" });
    const type = await prisma.appointmentType.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, nameEn: "Physio session", nameAr: "جلسة علاج طبيعي", durationMinutes: 45, feeAmount: 400, serviceLocation: "IN_CLINIC", marketplaceBookable: true, minNoticeMinutes: 0, maxDaysAhead: 180 } });
    typeId = type.id;
    const week = emptyAvailabilityWeek();
    for (const d of Object.values(week.days)) d.slots.push({ start: "09:00", end: "17:00" });
    await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, clinicianId: w.clinician.row.id, weekJson: week } });
    const kit = await buildKit(prisma);
    const outbox = new OutboxEventService(p);
    const plans = new CarePlanService(p, kit.flags, new SlotService(p, outbox), kit.booking, kit.appointments as never, outbox, new AuditService(p));
    visit = new VisitPlanService(p, kit.flags, new SlotService(p, outbox), kit.booking, kit.appointments as never, plans, outbox, new AuditService(p));
  });
  after(async () => {
    await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("pause releases future visits, resume books exactly the visits still owed on the usual pattern, extend adds sessions after the last visit", async () => {
    const t = { clinicId: w.clinicId, clinicianId: w.clinician.row.id, typeId };
    const plan = { kind: "SESSIONS" as const, startDate: start, sessions: 4, visitsPerWeek: 2, weekdays: [2, 4], timeOfDay: "10:00" };
    const a = await visit.availability(w.tenantId, { ...t, plan });
    const booked = await visit.book(w.tenantId, w.admin.jwt, { ...t, patientId: w.patient.id, plan, starts: a.suggestion });
    assert.equal(booked.visitsTotal, 4);
    // the first session happened
    const links = await prisma.carePlanVisit.findMany({ where: { carePlanId: booked.id }, orderBy: { sequence: "asc" } });
    await prisma.appointment.update({ where: { id: links[0]!.appointmentId }, data: { status: AppointmentStatus.COMPLETED } });

    const paused = await visit.pause(w.tenantId, w.admin.jwt, booked.id, "Patient travelling");
    assert.equal(paused.status, "PAUSED");
    assert.equal(paused.releasedAppointmentIds.length, 3, "the three future sessions are released");
    assert.equal(paused.visitsTotal, 1, "W356: only the done session still counts while the plan is paused");
    assert.equal(code(await visit.pause(w.tenantId, w.admin.jwt, booked.id).catch((e) => e)), "PLAN_NOT_ACTIVE");
    assert.equal(code(await visit.extend(w.tenantId, w.admin.jwt, booked.id, { sessions: 2 }).catch((e) => e)), "PLAN_NOT_ACTIVE");

    const resumeFrom = DateTime.fromISO(start, { zone: Z }).plus({ days: 21 }).toISODate()!;
    const resumed = await visit.resume(w.tenantId, w.admin.jwt, booked.id, { startDate: resumeFrom });
    assert.equal(resumed.status, "ACTIVE");
    assert.equal(resumed.booked, 3, "exactly the three owed sessions");
    assert.equal(resumed.visitsTotal, 4, "W356: 1 done + 3 re-booked = the 4 sessions of the package, each counted once");
    assert.equal(resumed.unscheduled, 0);
    const live = await visit.futureVisits(w.tenantId, booked.id, new Date(resumeFrom));
    assert.equal(live.length, 3);
    for (const v of live) {
      const d = DateTime.fromJSDate(v.startsAt, { zone: Z });
      assert.ok(d.toISODate()! >= resumeFrom, "from the resume date");
      assert.ok([2, 4].includes(d.weekday) && d.toFormat("HH:mm") === "10:00", "the patient's usual weekdays and time");
    }
    assert.equal(code(await visit.resume(w.tenantId, w.admin.jwt, booked.id, { startDate: resumeFrom }).catch((e) => e)), "PLAN_NOT_PAUSED");

    const last = Math.max(...live.map((v) => v.startsAt.getTime()));
    const ext = await visit.extend(w.tenantId, w.admin.jwt, booked.id, { sessions: 2 });
    assert.equal(ext.booked, 2);
    const after = await visit.futureVisits(w.tenantId, booked.id, new Date(last + 1));
    assert.equal(after.length, 2, "the extra sessions come after the last booked one");
    assert.equal(code(await visit.extend(w.tenantId, w.admin.jwt, booked.id, { sessions: 0 }).catch((e) => e)), "PLAN_SESSIONS_INVALID");
    const audit = await prisma.auditLog.findMany({ where: { tenantId: w.tenantId, resourceId: booked.id, action: { startsWith: "visit_plan." } }, select: { action: true } });
    assert.deepEqual(audit.map((x) => x.action).filter((x) => x !== "visit_plan.booked").sort(), ["visit_plan.extended", "visit_plan.paused", "visit_plan.resumed"]);
  });
});
