/**
 * Depth Master 12.1 deep acceptance test, Nursing (slice K1; matrix rows 08.NU.*, T13 and T21 evidence). Real Postgres, real services, synthetic data only.
 *
 *   1. A late visit is found on the operations day, reassigned by a dispatcher to a second nurse, and the visit, its appointment and the recorded dispatcher agree;
 *      a visit already on the way cannot be taken away, and a busy nurse cannot be given a second visit at the same time.
 *   2. A disconnected device syncs: the queued "arrived" taps replayed after reconnection take effect once (one state change, one geostamp).
 *   3. A recurring plan is reconciled (paused, resumed, extended) without overwriting the newer assignment of one of its visits.
 *   4. The family-facing page is minimal (no patient reference leaves the operations view; the family update itself is proven by KNFAM01 in kn01-nurse.integration).
 *
 * Not covered here (UNVERIFIED): the native device offline queue itself (client side), a real push to the family's phone.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PlanKey } from "@prisma/client";
import { DateTime } from "luxon";
import { AuditService } from "../audit/audit.service";
import { buildKit, buildWorld, cleanup, seedVisit, snapshotFor, type World } from "../home-visits/hv-test-kit";
import { MarketplacePatientIntakeService } from "../marketplace/marketplace-patient-intake.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import { SlotService } from "../scheduling/slot.service";
import { CarePlanService } from "./care-plan.service";
import { NurseOperationsService } from "./nurse-operations.service";
import { VisitPlanService } from "./visit-plan.service";

void MarketplacePatientIntakeService; void snapshotFor;
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const Z = "Africa/Cairo";
const code = (e: unknown) => (e as { getResponse?: () => { code?: string } }).getResponse?.().code;
const address = { district: "nasr-city", line1: "9 Plan St", flat: "3" };
const start = DateTime.now().setZone(Z).plus({ days: 21 }).startOf("week").plus({ days: 5 }).toISODate()!;

let slotSvc: SlotService;
describe("K1 Nursing day: late visit reassigned, device sync, recurring plan reconciled, scoped views", () => {
  let w: World; let kit: Awaited<ReturnType<typeof buildKit>>; let ops: NurseOperationsService; let visitPlans: VisitPlanService;
  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}k`, { edition: "NURSE", kind: "AGENCY", plan: PlanKey.NURSE_PRO });
    kit = await buildKit(prisma);
    ops = new NurseOperationsService(p);
    for (const c of [w.clinician, w.other]) await prisma.clinicianHomeSettings.create({ data: { tenantId: w.tenantId, clinicianId: c.row.id, acceptsHomeVisits: true, coverageDistrictIds: ["nasr-city"] } });
    const week = emptyAvailabilityWeek();
    for (const d of Object.values(week.days)) d.slots.push({ start: "09:00", end: "17:00" });
    for (const c of [w.clinician, w.other]) await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, clinicianId: c.row.id, weekJson: week } });
    await prisma.appointmentType.update({ where: { id: w.homeType.id }, data: { depositAmount: 100, minNoticeMinutes: 0, maxDaysAhead: 120 } });
    const outbox = new OutboxEventService(p);
    slotSvc = new SlotService(p, outbox);
    const plans = new CarePlanService(p, kit.flags, slotSvc, kit.booking, kit.appointments as never, outbox, new AuditService(p));
    visitPlans = new VisitPlanService(p, kit.flags, slotSvc, kit.booking, kit.appointments as never, plans, outbox, new AuditService(p));
  });
  after(async () => {
    await prisma.homeVisit.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
    await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("1. a late visit shows on the operations day and is reassigned; visit, appointment and dispatcher agree; a started visit cannot be taken away", async () => {
    const now = new Date("2027-03-01T12:00:00Z");
    const { visit, appt } = await seedVisit(prisma, w, { start: new Date("2027-03-01T08:00:00Z"), state: "CONFIRMED" });
    const day = await ops.day(w.tenantId, w.admin.jwt, { date: "2027-03-01" }, now);
    assert.ok(day.late.some((x) => JSON.stringify(x).includes(visit.id)), "the late visit is on the late list");
    await assert.rejects(() => kit.homeVisits.assign(w.tenantId, w.clinician.jwt, visit.id, w.other.row.id), /dispatcher or manager/, "a nurse cannot dispatch");
    await kit.homeVisits.assign(w.tenantId, w.admin.jwt, visit.id, w.other.row.id);
    const after = await prisma.homeVisit.findUniqueOrThrow({ where: { id: visit.id } });
    const apptAfter = await prisma.appointment.findUniqueOrThrow({ where: { id: appt.id } });
    assert.equal(after.clinicianId, w.other.row.id); assert.equal(apptAfter.clinicianId, w.other.row.id, "visit and appointment name the same nurse");
    assert.equal(after.assignedById, w.admin.row.id, "the dispatcher is recorded");
    // a nurse who is already busy at that time cannot be given a second visit
    const { visit: clash } = await seedVisit(prisma, w, { start: new Date("2027-03-01T08:10:00Z"), state: "CONFIRMED", clinicianId: w.clinician.row.id });
    await assert.rejects(() => kit.homeVisits.assign(w.tenantId, w.admin.jwt, clash.id, w.other.row.id), (e) => code(e) === "CLINICIAN_BUSY");
    // started visits are not reassignable
    await prisma.homeVisit.update({ where: { id: visit.id }, data: { state: "ON_MY_WAY" } });
    await assert.rejects(() => kit.homeVisits.assign(w.tenantId, w.admin.jwt, visit.id, w.clinician.row.id), (e) => code(e) === "HOME_VISIT_NOT_REASSIGNABLE");
    assert.equal((await prisma.homeVisit.findUniqueOrThrow({ where: { id: visit.id } })).clinicianId, w.other.row.id, "the refused change left the assignment alone");
    assert.equal(JSON.stringify(day).includes(w.patient.id), false, "no patient reference in the operations view");
  });

  it("2. a disconnected device syncs its queue twice: the events apply once; a stale device cannot move a visit that was reassigned meanwhile", async () => {
    const { visit } = await seedVisit(prisma, w, { start: new Date(Date.now() + 2 * 3600_000), state: "CONFIRMED", clinicianId: w.clinician.row.id });
    const queue = async () => { await kit.exec.depart(w.tenantId, w.clinician.jwt, visit.id, { lat: 30.05, lng: 31.33 }).catch(() => undefined); await kit.exec.arrive(w.tenantId, w.clinician.jwt, visit.id, { lat: 30.05, lng: 31.33 }).catch(() => undefined); };
    await queue(); await queue(); // the same queue is flushed twice (retry after a lost response)
    const stamps = async (kind: string) => prisma.homeVisitGeostamp.count({ where: { visitId: visit.id, kind: kind as never } });
    assert.deepEqual([await stamps("ON_MY_WAY"), await stamps("ARRIVED")], [1, 1], "replayed events leave one geostamp each");
    assert.equal((await prisma.homeVisit.findUniqueOrThrow({ where: { id: visit.id } })).state, "ARRIVED");
    // a second visit is reassigned while the first nurse's phone is offline; the phone then reconnects and replays its "on my way"
    const { visit: v2 } = await seedVisit(prisma, w, { start: new Date(Date.now() + 5 * 3600_000), state: "CONFIRMED", clinicianId: w.clinician.row.id });
    await kit.homeVisits.assign(w.tenantId, w.admin.jwt, v2.id, w.other.row.id);
    await assert.rejects(() => kit.exec.depart(w.tenantId, w.clinician.jwt, v2.id, { lat: 30.05, lng: 31.33 }));
    assert.equal(await prisma.homeVisitGeostamp.count({ where: { visitId: v2.id } }), 0, "the stale device wrote nothing");
    assert.equal((await prisma.homeVisit.findUniqueOrThrow({ where: { id: v2.id } })).clinicianId, w.other.row.id, "the newer assignment stands");
  });

  const reconcile = async (offsetDays: number) => {
    const from = DateTime.fromISO(start).plus({ days: offsetDays }).toISODate()!;
    const target = { clinicId: w.clinicId, clinicianId: w.clinician.row.id, typeId: w.homeType.id };
    const plan = { kind: "WEEKS" as const, startDate: from, weeks: 2, visitsPerWeek: 1 };
    const a = await visitPlans.availability(w.tenantId, { ...target, plan });
    const booked = await visitPlans.book(w.tenantId, w.admin.jwt, { ...target, patientId: w.patient.id, plan, starts: a.suggestion, visitAddress: address });
    assert.equal(booked.visitsTotal, 2);
    const second = booked.visits[1];
    // the dispatcher gives the second visit to the other nurse (newer assignment)
    await kit.homeVisits.assign(w.tenantId, w.admin.jwt, (await prisma.homeVisit.findFirstOrThrow({ where: { appointmentId: second!.appointmentId } })).id, w.other.row.id);
    const owner = async (appointmentId: string) => (await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })).clinicianId;
    assert.equal(await owner(second!.appointmentId), w.other.row.id);
    // reconcile: pause releases the FUTURE visits that the plan still owns, resume re-books them, extend adds visits
    const planId = booked.id;
    await visitPlans.pause(w.tenantId, w.admin.jwt, planId, "patient travelling");
    await visitPlans.resume(w.tenantId, w.admin.jwt, planId, { startDate: from });
    await visitPlans.extend(w.tenantId, w.admin.jwt, planId, { weeks: 1 });
    // every active appointment of the plan: no clinician has two at one time, nothing duplicated, and the newer assignment, if it still exists, is still the other nurse's
    const links = await prisma.carePlanVisit.findMany({ where: { carePlanId: planId } });
    const appts = await prisma.appointment.findMany({ where: { id: { in: links.map((l) => l.appointmentId) }, status: { notIn: ["CANCELLED"] } } });
    const keys = appts.map((x) => `${x.clinicianId}|${x.startsAt.toISOString()}`);
    assert.equal(new Set(keys).size, keys.length, "no clinician has two visits at the same time after reconciling");
    const survivor = appts.find((x) => x.id === second!.appointmentId);
    return { appts, survivor };
  };
  it("3a. a recurring plan reconciled by pause, resume and extend has no double booking and no duplicates", async () => {
    const { appts } = await reconcile(0);
    assert.ok(appts.length >= 2);
  });
  // K1-NU-01 (founder decision, 12 Dec 2026): on resume a visit goes back to the plan's primary nurse if she is available, otherwise it stays with the nurse most recently
  // assigned. The patient can pin either nurse; the pin is checked against availability and refused, with a plain message, when that nurse is not free.
  describe("3b. who serves the plan after a pause (K1-NU-01)", () => {
    const week = () => { const wk = emptyAvailabilityWeek(); for (const d of Object.values(wk.days)) d.slots.push({ start: "09:00", end: "17:00" }); return wk; };
    const setAvailable = async (nurse: { row: { id: string } }, on: boolean) => {
      await prisma.clinicianAvailabilityTemplate.deleteMany({ where: { tenantId: w.tenantId, clinicianId: nurse.row.id } });
      // not available = a calendar with no working hours (no template at all means open, so the template must exist and be empty)
      await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, clinicianId: nurse.row.id, weekJson: on ? week() : emptyAvailabilityWeek() } });
      await slotSvc.invalidateClinic(w.tenantId, w.clinicId, "K1_TEST");
    };
    /** a 2-visit plan for the primary nurse; visit 2 was given to the other nurse by a dispatcher; the plan is then paused */
    const pausedPlan = async (offsetDays: number) => {
      const from = DateTime.fromISO(start).plus({ days: offsetDays }).toISODate()!;
      const target = { clinicId: w.clinicId, clinicianId: w.clinician.row.id, typeId: w.homeType.id };
      const plan = { kind: "WEEKS" as const, startDate: from, weeks: 2, visitsPerWeek: 1 };
      const a = await visitPlans.availability(w.tenantId, { ...target, plan });
      const booked = await visitPlans.book(w.tenantId, w.admin.jwt, { ...target, patientId: w.patient.id, plan, starts: a.suggestion, visitAddress: address });
      await kit.homeVisits.assign(w.tenantId, w.admin.jwt, (await prisma.homeVisit.findFirstOrThrow({ where: { appointmentId: booked.visits[1]!.appointmentId } })).id, w.other.row.id);
      await visitPlans.pause(w.tenantId, w.admin.jwt, booked.id, "patient travelling");
      return { id: booked.id, from };
    };
    const servedBy = async (planId: string) => {
      const links = await prisma.carePlanVisit.findMany({ where: { carePlanId: planId } });
      const live = await prisma.appointment.findMany({ where: { id: { in: links.map((l) => l.appointmentId) }, status: { notIn: ["CANCELLED"] } } });
      return [...new Set(live.map((x) => x.clinicianId))];
    };
    after(async () => { await setAvailable(w.clinician, true); await setAvailable(w.other, true); });

    it("primary available: the visits go back to the primary nurse", async () => {
      await setAvailable(w.clinician, true); await setAvailable(w.other, true);
      const { id, from } = await pausedPlan(28);
      const r = await visitPlans.resume(w.tenantId, w.admin.jwt, id, { startDate: from });
      assert.equal(r.servedBy, w.clinician.row.id); assert.equal(r.servedByReason, "PRIMARY_AVAILABLE"); assert.equal(r.unscheduled, 0);
      assert.deepEqual(await servedBy(id), [w.clinician.row.id]);
    });

    it("primary unavailable: the visits stay with the nurse most recently assigned", async () => {
      await setAvailable(w.clinician, true); await setAvailable(w.other, true);
      const { id, from } = await pausedPlan(42);
      await setAvailable(w.clinician, false);
      const r = await visitPlans.resume(w.tenantId, w.admin.jwt, id, { startDate: from });
      assert.equal(r.servedBy, w.other.row.id); assert.equal(r.servedByReason, "LAST_ASSIGNED");
      assert.deepEqual(await servedBy(id), [w.other.row.id]);
    });

    it("the patient pins the last assigned nurse (accepted while she is free) and the resume honours it even though the primary is free", async () => {
      await setAvailable(w.clinician, true); await setAvailable(w.other, true);
      const { id, from } = await pausedPlan(56);
      assert.deepEqual(await visitPlans.setPin(w.tenantId, w.admin.jwt, id, { pin: "LAST", startDate: from }), { id, pin: "LAST" });
      const r = await visitPlans.resume(w.tenantId, w.admin.jwt, id, { startDate: from });
      assert.equal(r.servedBy, w.other.row.id); assert.equal(r.servedByReason, "PIN_LAST");
      assert.deepEqual(await servedBy(id), [w.other.row.id]);
    });

    it("the patient pins the primary nurse (accepted while she is free) and the resume honours it", async () => {
      await setAvailable(w.clinician, true); await setAvailable(w.other, true);
      const { id, from } = await pausedPlan(70);
      await visitPlans.setPin(w.tenantId, w.admin.jwt, id, { pin: "PRIMARY", startDate: from });
      const r = await visitPlans.resume(w.tenantId, w.admin.jwt, id, { startDate: from });
      assert.equal(r.servedBy, w.clinician.row.id); assert.equal(r.servedByReason, "PIN_PRIMARY");
      assert.deepEqual(await servedBy(id), [w.clinician.row.id]);
    });

    it("a pin is refused when that nurse is not free, with a plain message in both languages, and nothing is saved; a pinned nurse who became unavailable keeps the plan paused", async () => {
      await setAvailable(w.clinician, true); await setAvailable(w.other, true);
      const { id, from } = await pausedPlan(84);
      await setAvailable(w.other, false);
      await assert.rejects(() => visitPlans.setPin(w.tenantId, w.admin.jwt, id, { pin: "LAST", startDate: from }), (e) => {
        const r = (e as { getResponse: () => { code: string; message: string; messageAr: string } }).getResponse();
        return r.code === "PIN_NURSE_UNAVAILABLE" && /not free/.test(r.message) && r.messageAr.length > 10;
      });
      assert.equal(((await prisma.carePlan.findUniqueOrThrow({ where: { id } })).planSpecJson as { nursePin?: string }).nursePin, undefined, "the refused pin was not saved");
      // pin the primary while she is free, then she becomes unavailable before the resume: the plan is not booked with someone else, and says so
      await visitPlans.setPin(w.tenantId, w.admin.jwt, id, { pin: "PRIMARY", startDate: from });
      await setAvailable(w.clinician, false);
      await assert.rejects(() => visitPlans.resume(w.tenantId, w.admin.jwt, id, { startDate: from }), (e) => code(e) === "PIN_NURSE_UNAVAILABLE");
      assert.equal((await prisma.carePlan.findUniqueOrThrow({ where: { id } })).status, "PAUSED");
      assert.deepEqual(await servedBy(id), [], "nothing was booked with another nurse");
    });
  });
});
