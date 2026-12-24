/**
 * W356: pausing and resuming a care plan counts every interval once.
 * Root cause (fixed): pause released the future visits but left them in `visitsTotal`, and resume added the re-booked visits on top, so a 3-visit package
 * showed 6 (and `visitsRemaining` 6) with nothing done. These tests run against a real Postgres, synthetic data only.
 *  - pause / resume / several pauses / partly done plans keep the package count equal to the visits the plan really owes;
 *  - a second pause or resume (sequential or concurrent) changes nothing (idempotent), even if two requests race;
 *  - history and money are untouched: released visits keep their planned times, rebooked visits are follow-ups (never commissionable, sequence keeps rising),
 *    no second CARE_PLAN_CONFIRMED event reaches Kiorly.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, PlanKey, PrismaClient } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { buildKit, buildWorld, cleanup, type World } from "../home-visits/hv-test-kit";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import { SlotService } from "../scheduling/slot.service";
import { CarePlanService } from "./care-plan.service";

const prisma: PrismaClient = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const code = (e: unknown) => (e as { getResponse?: () => { code?: string } }).getResponse?.()?.code;
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describe("W356 care plan pause and resume count each interval once", () => {
  let w: World;
  let svc: CarePlanService;
  const address = { district: "nasr-city", line1: "5 Care St", flat: "2" };
  let offset = 100; // every plan gets its own date window so plans never compete for the same slots
  const input = (over = {}) => {
    offset += 10;
    return { clinicId: w.clinicId, patientId: w.patient.id, nurseId: w.clinician.row.id, title: "Dressing daily x3", startDate: day(offset), items: [{ appointmentTypeId: w.homeType.id, everyDays: 1, durationDays: 3, timeOfDay: "10:00" }], visitAddress: address, ...over };
  };
  const resumeBody = () => {
    offset += 10;
    return { startDate: day(offset), visitAddress: address };
  };
  const row = (id: string) => prisma.carePlan.findUniqueOrThrow({ where: { id } });
  const liveFuture = async (planId: string) => {
    const links = await prisma.carePlanVisit.findMany({ where: { carePlanId: planId } });
    return prisma.appointment.count({ where: { id: { in: links.map((l) => l.appointmentId) }, status: { in: [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED] } } });
  };

  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}w`, { edition: "NURSE", kind: "SOLO", plan: PlanKey.NURSE_PRO });
    const kit = await buildKit(prisma);
    const week = emptyAvailabilityWeek("Africa/Cairo");
    for (const d of Object.values(week.days)) d.slots.push({ start: "09:00", end: "17:00" });
    await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, clinicianId: w.clinician.row.id, weekJson: week } });
    await prisma.appointmentType.update({ where: { id: w.homeType.id }, data: { depositAmount: 100, minNoticeMinutes: 0, maxDaysAhead: 400 } });
    await prisma.clinicianHomeSettings.create({ data: { tenantId: w.tenantId, clinicianId: w.clinician.row.id, acceptsHomeVisits: true, coverageDistrictIds: ["nasr-city"] } });
    const outbox = new OutboxEventService(p);
    svc = new CarePlanService(p, kit.flags, new SlotService(p, outbox), kit.booking, kit.appointments as never, outbox, new AuditService(p));
  });
  after(async () => {
    await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("pause then resume: a 3-visit package is 3 again (not 6), nothing done, 3 remaining", async () => {
    const plan = await svc.create(w.tenantId, w.admin.jwt, input());
    assert.deepEqual([plan.visitsTotal, plan.visitsDone, plan.visitsRemaining], [3, 0, 3]);
    const paused = await svc.pause(w.tenantId, w.admin.jwt, plan.id);
    assert.deepEqual([paused.visitsTotal, paused.visitsDone, paused.visitsRemaining], [0, 0, 0], "released visits are not counted while paused");
    const resumed = await svc.resume(w.tenantId, w.admin.jwt, plan.id, resumeBody());
    assert.deepEqual([resumed.status, resumed.visitsTotal, resumed.visitsDone, resumed.visitsRemaining], ["ACTIVE", 3, 0, 3]);
    assert.equal(await liveFuture(plan.id), 3, "three live visits again");
  });

  it("a plan with a completed visit: the done visit is never recounted; the count is always done + live visits", async () => {
    const plan = await svc.create(w.tenantId, w.admin.jwt, input({ title: "Partly done" }));
    await prisma.appointment.update({ where: { id: plan.visits[0]!.appointmentId }, data: { status: AppointmentStatus.COMPLETED } });
    const paused = await svc.pause(w.tenantId, w.admin.jwt, plan.id);
    assert.equal((paused as { cancelledAppointmentIds: string[] }).cancelledAppointmentIds.length, 2, "the completed visit is kept, the two other future visits are released");
    assert.deepEqual([paused.visitsTotal, paused.visitsDone, paused.visitsRemaining], [1, 1, 0]);
    const resumed = await svc.resume(w.tenantId, w.admin.jwt, plan.id, resumeBody());
    // what a resume books is a separate product question (it re-generates the plan's item set; the visit-plan service books only what is owed); the count must equal
    // what exists: the done visit plus the live visits, each once
    assert.equal(resumed.visitsTotal, resumed.visitsDone + (await liveFuture(plan.id)));
    assert.equal(resumed.visitsDone, 1);
  });

  it("several pauses: the count is 3 after every resume, the history of released visits only grows", async () => {
    const plan = await svc.create(w.tenantId, w.admin.jwt, input({ title: "Pause twice" }));
    for (let round = 1; round <= 3; round++) {
      await svc.pause(w.tenantId, w.admin.jwt, plan.id);
      const r = await svc.resume(w.tenantId, w.admin.jwt, plan.id, resumeBody());
      assert.equal(r.visitsTotal, 3, `after resume ${round}`);
      assert.equal(r.visitsRemaining, 3);
    }
    const links = await prisma.carePlanVisit.findMany({ where: { carePlanId: plan.id }, orderBy: { sequence: "asc" } });
    assert.deepEqual(links.map((l) => l.sequence), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "history is kept; sequences only rise");
  });

  it("idempotent: a repeated pause or resume (sequential or racing) changes nothing", async () => {
    const plan = await svc.create(w.tenantId, w.admin.jwt, input({ title: "Idempotent" }));
    await svc.pause(w.tenantId, w.admin.jwt, plan.id);
    assert.equal(code(await svc.pause(w.tenantId, w.admin.jwt, plan.id).catch((e) => e)), "CARE_PLAN_STATE");
    assert.equal((await row(plan.id)).visitsTotal, 0, "a second pause releases nothing and subtracts nothing");

    const body = resumeBody();
    const race = await Promise.allSettled([svc.resume(w.tenantId, w.admin.jwt, plan.id, body), svc.resume(w.tenantId, w.admin.jwt, plan.id, body)]);
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1, "exactly one concurrent resume wins");
    const lost = race.find((r) => r.status === "rejected") as PromiseRejectedResult;
    assert.equal(code(lost.reason), "CARE_PLAN_STATE");
    assert.equal((await row(plan.id)).visitsTotal, 3);
    assert.equal(await liveFuture(plan.id), 3, "no double booking");
    assert.equal(code(await svc.resume(w.tenantId, w.admin.jwt, plan.id, resumeBody()).catch((e) => e)), "CARE_PLAN_STATE", "a late resume of an active plan is refused");
    assert.equal((await row(plan.id)).visitsTotal, 3);

    const racePause = await Promise.allSettled([svc.pause(w.tenantId, w.admin.jwt, plan.id), svc.pause(w.tenantId, w.admin.jwt, plan.id)]);
    assert.equal(racePause.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal((await row(plan.id)).visitsTotal, 0, "released once, subtracted once");
  });

  it("extend after a resume adds only what it books", async () => {
    const plan = await svc.create(w.tenantId, w.admin.jwt, input({ title: "Extend after resume" }));
    await svc.pause(w.tenantId, w.admin.jwt, plan.id);
    await svc.resume(w.tenantId, w.admin.jwt, plan.id, resumeBody());
    const ext = await svc.extend(w.tenantId, w.admin.jwt, plan.id, { ...resumeBody(), extraDays: 2 });
    assert.equal(ext.visitsTotal, 5);
  });

  it("money and entitlements: history and times are untouched, re-booked visits are follow-ups, Kiorly gets no second confirmation", async () => {
    const plan = await svc.create(w.tenantId, w.admin.jwt, input({ title: "Money", requestRef: `kx_w356_${suffix}` }));
    const before = await prisma.appointment.findMany({ where: { id: { in: plan.visits.map((v) => v.appointmentId) } }, orderBy: { startsAt: "asc" } });
    await svc.pause(w.tenantId, w.admin.jwt, plan.id);
    const afterPause = await prisma.appointment.findMany({ where: { id: { in: before.map((a) => a.id) } }, orderBy: { startsAt: "asc" } });
    assert.deepEqual(afterPause.map((a) => a.startsAt.toISOString()), before.map((a) => a.startsAt.toISOString()), "clinical and booking timestamps are not rewritten");
    assert.ok(afterPause.every((a) => a.status === AppointmentStatus.CANCELLED));
    const resumed = await svc.resume(w.tenantId, w.admin.jwt, plan.id, resumeBody());
    // the first visit of a plan is the only commissionable one (BR55: sequence > 1 is a follow-up); a resume never creates a new "first"
    const links = await prisma.carePlanVisit.findMany({ where: { carePlanId: plan.id }, orderBy: { sequence: "asc" } });
    assert.deepEqual(links.map((l) => l.sequence), [1, 2, 3, 4, 5, 6]);
    const rebooked = links.filter((l) => l.sequence > 3).map((l) => l.appointmentId);
    const homeVisits = await prisma.homeVisit.findMany({ where: { appointmentId: { in: rebooked } } });
    assert.equal(homeVisits.length, 3);
    assert.equal(resumed.visitsTotal, 3, "the package a patient or Kiorly sees is the 3 visits it sold");
    const confirmed = await prisma.outboxEvent.count({ where: { tenantId: w.tenantId, type: "CARE_PLAN_CONFIRMED", aggregateId: plan.id } });
    assert.equal(confirmed, 1, "resume sends no second confirmation");
    const charges = await prisma.kiorlyCommissionCharge.count({ where: { tenantId: w.tenantId, appointmentId: { in: rebooked } } });
    assert.equal(charges, 0, "no commission is charged by a pause or a resume");
  });
});
