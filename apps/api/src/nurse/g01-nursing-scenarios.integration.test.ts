/**
 * G01 product-nursing scenario tests (synthetic data, private Postgres, no TEST/LIVE, no real messages):
 *   1. delayed travel     : late nurse is found on the operations day, goes on the way (ETA clamped in the Kiorly event), the next visit is handed to a free nurse,
 *                           the visit on the way cannot be taken away, and a delay is never recorded as a no-show.
 *   2. lost connection    : a silent phone on site raises exactly one safety alert, escalates when nobody acknowledges, and the queued finish applied after
 *                           reconnecting takes effect once (a replay changes nothing); the alert stays on record until a person closes it.
 *   3. interrupted visit  : a visit left unsafe halfway is neither a no-show nor a completion, finishing it afterwards is refused, the deposit is not decided by code,
 *                           and the other plan visits stay with their nurse.
 *   4. package balance    : the remaining-visit counter of a care plan counts a completed visit once (also on a replayed finish), an interrupted visit keeps
 *                           being owed, an extension adds exactly what it booked, and the counter never goes negative.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PlanKey } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { buildKit, buildWorld, cleanup, seedVisit, type World } from "../home-visits/hv-test-kit";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { getOperatingSettings } from "../org-settings/operating-settings.contract";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { emptyAvailabilityWeek } from "../scheduling/availability-week-schema";
import { SlotService } from "../scheduling/slot.service";
import { CarePlanService } from "./care-plan.service";
import { NurseOperationsService } from "./nurse-operations.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const code = (e: unknown) => (e as { getResponse?: () => { code?: string } }).getResponse?.().code;
const min = 60_000;
const address = { district: "nasr-city", line1: "7 Scenario St", flat: "1" };

describe("G01 nursing scenarios: delayed travel, lost connection, interrupted visit, package balance", () => {
  let w: World;
  let kit: Awaited<ReturnType<typeof buildKit>>;
  let ops: NurseOperationsService;
  let plans: CarePlanService;

  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}g`, { edition: "NURSE", kind: "AGENCY", plan: PlanKey.NURSE_PRO });
    kit = await buildKit(prisma);
    ops = new NurseOperationsService(p);
    for (const c of [w.clinician, w.other]) await prisma.clinicianHomeSettings.create({ data: { tenantId: w.tenantId, clinicianId: c.row.id, acceptsHomeVisits: true, coverageDistrictIds: ["nasr-city"] } });
    const week = emptyAvailabilityWeek("Africa/Cairo");
    for (const d of Object.values(week.days)) d.slots.push({ start: "09:00", end: "17:00" });
    for (const c of [w.clinician, w.other]) await prisma.clinicianAvailabilityTemplate.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, clinicianId: c.row.id, weekJson: week } });
    await prisma.appointmentType.update({ where: { id: w.homeType.id }, data: { depositAmount: 100, minNoticeMinutes: 0, maxDaysAhead: 120 } });
    const outbox = new OutboxEventService(p);
    plans = new CarePlanService(p, kit.flags, new SlotService(p, outbox), kit.booking, kit.appointments as never, outbox, new AuditService(p));
  });
  after(async () => {
    await prisma.homeVisit.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
    await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("1. delayed travel: found late, on the way with a clamped ETA, the next visit moves to a free nurse, a delay is never a no-show", async () => {
    const t = new Date("2032-03-02T10:00:00Z");
    const { visit: v1, appt: a1 } = await seedVisit(prisma, w, { start: t, state: "CONFIRMED", kiorly: true });
    const { visit: v2 } = await seedVisit(prisma, w, { start: new Date(t.getTime() + 60 * min), state: "CONFIRMED" });
    const lateMin = (await getOperatingSettings(prisma as never, w.tenantId)).lateVisitMinutes;
    const at = (m: number) => new Date(t.getTime() + m * min);

    let day = await ops.day(w.tenantId, w.admin.jwt, { date: "2032-03-02" }, at(lateMin + 5));
    assert.ok(day.late.includes(v1.id), "the visit that nobody left for is on the late list");
    assert.ok(!day.late.includes(v2.id), "the later visit is not late yet");

    await kit.exec.depart(w.tenantId, w.clinician.jwt, v1.id, { lat: 30.05, lng: 31.33, etaMinutes: 9999 }, at(lateMin + 6));
    day = await ops.day(w.tenantId, w.admin.jwt, { date: "2032-03-02" }, at(lateMin + 7));
    assert.ok(!day.late.includes(v1.id), "on the way is no longer late");
    const ev = await prisma.outboxEvent.findFirstOrThrow({ where: { tenantId: w.tenantId, type: "HOME_VISIT_EN_ROUTE", aggregateId: a1.id } });
    assert.equal((ev.payload as { etaMinutes?: number }).etaMinutes, 480, "an absurd ETA is clamped, never passed on as given");

    // the delay puts the next visit at risk: a dispatcher hands it to the free nurse; the visit already on the way cannot be taken away
    await kit.homeVisits.assign(w.tenantId, w.admin.jwt, v2.id, w.other.row.id);
    assert.equal((await prisma.homeVisit.findUniqueOrThrow({ where: { id: v2.id } })).clinicianId, w.other.row.id);
    await assert.rejects(() => kit.homeVisits.assign(w.tenantId, w.admin.jwt, v1.id, w.other.row.id), (e) => code(e) === "HOME_VISIT_NOT_REASSIGNABLE");

    await kit.exec.arrive(w.tenantId, w.clinician.jwt, v1.id, { lat: 30.05, lng: 31.33 }, at(45));
    await kit.exec.finish(w.tenantId, w.clinician.jwt, v1.id, { lat: 30.05, lng: 31.33 }, at(75));
    const done = await prisma.appointment.findUniqueOrThrow({ where: { id: a1.id } });
    assert.equal(done.status, "COMPLETED");
    day = await ops.day(w.tenantId, w.admin.jwt, { date: "2032-03-02" }, at(80));
    assert.deepEqual(day.missed, [], "a late arrival is not a missed visit");
    assert.equal(day.visits.find((v) => v.id === v2.id)?.clinicianId, w.other.row.id, "the day view shows the handed-over visit with the new nurse");
  });

  it("2. lost connection: one alert, escalated if nobody acknowledges, and the queued finish applies once after reconnecting", async () => {
    const plannedEnd = new Date("2032-05-04T10:00:00Z");
    const drainAt = new Date(plannedEnd.getTime() - 2 * 24 * 3_600_000); // the safety clock is global: drain leftovers from other tests first
    await kit.safety.tick(drainAt);
    await kit.safety.tick(new Date(drainAt.getTime() + 11 * min));
    await kit.safety.escalateUnacknowledged(new Date(drainAt.getTime() + 30 * min));
    const { visit } = await seedVisit(prisma, w, { start: new Date(plannedEnd.getTime() - 30 * min), minutes: 30 });
    await prisma.homeVisit.update({ where: { id: visit.id }, data: { state: "ARRIVED", arrivedAt: new Date(plannedEnd.getTime() - 25 * min) } });

    // the phone goes silent: no answer to the prompt
    assert.deepEqual(await kit.safety.tick(new Date(plannedEnd.getTime() + 30 * min + 1000)), { prompts: 1, alerts: 0 });
    assert.deepEqual(await kit.safety.tick(new Date(plannedEnd.getTime() + 40 * min + 2000)), { prompts: 0, alerts: 1 });
    assert.equal((await kit.safety.tick(new Date(plannedEnd.getTime() + 45 * min))).alerts, 0, "exactly one alert for one silence");
    const alert = await prisma.homeSafetyAlert.findFirstOrThrow({ where: { visitId: visit.id } });
    assert.equal(alert.kind, "NO_ANSWER");
    assert.equal(await kit.safety.escalateUnacknowledged(new Date(alert.raisedAt.getTime() + 11 * min)), 1);

    // reconnect: the queued answer and the queued finish are replayed, twice
    const back = new Date(plannedEnd.getTime() + 70 * min);
    await kit.exec.answerSafetyPrompt(w.tenantId, w.clinician.jwt, visit.id, back);
    const first = await kit.exec.finish(w.tenantId, w.clinician.jwt, visit.id, { lat: 30.05, lng: 31.33 }, back);
    const second = await kit.exec.finish(w.tenantId, w.clinician.jwt, visit.id, { lat: 30.05, lng: 31.33 }, new Date(back.getTime() + 5 * min));
    assert.equal(first.state, "FINISHED");
    assert.equal((second as { replayed?: boolean }).replayed, true, "the second delivery is recognised as a replay");
    assert.equal(await prisma.homeVisitGeostamp.count({ where: { visitId: visit.id, kind: "FINISHED" } }), 1, "one finish, one stamp");
    assert.deepEqual(await kit.safety.tick(new Date(plannedEnd.getTime() + 120 * min)), { prompts: 0, alerts: 0 }, "a finished visit raises nothing more");
    // the escalated alert stays on record until a person closes it
    assert.equal((await prisma.homeSafetyAlert.findUniqueOrThrow({ where: { id: alert.id } })).status, "ESCALATED");
    await kit.safety.acknowledge(w.tenantId, alert.id, w.admin.row.id);
    await kit.safety.resolve(w.tenantId, alert.id);
    assert.equal((await prisma.homeSafetyAlert.findUniqueOrThrow({ where: { id: alert.id } })).status, "RESOLVED");
  });

  describe("care plan visits: interrupted visit and package balance", () => {
    let planId: string;
    let appts: string[];
    const homeVisitOf = async (appointmentId: string) => prisma.homeVisit.findFirstOrThrow({ where: { appointmentId } });
    const run = async (appointmentId: string, to: "ARRIVED" | "FINISHED", now: Date) => {
      const hv = await homeVisitOf(appointmentId);
      await prisma.homeVisit.update({ where: { id: hv.id }, data: { state: "CONFIRMED" } });
      await kit.exec.depart(w.tenantId, w.clinician.jwt, hv.id, { lat: 30.05, lng: 31.33 }, now);
      await kit.exec.arrive(w.tenantId, w.clinician.jwt, hv.id, { lat: 30.05, lng: 31.33 }, new Date(now.getTime() + 20 * min));
      if (to === "FINISHED") await kit.exec.finish(w.tenantId, w.clinician.jwt, hv.id, { lat: 30.05, lng: 31.33 }, new Date(now.getTime() + 50 * min));
      return hv.id;
    };

    before(async () => {
      const start = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
      const plan = await plans.create(w.tenantId, w.admin.jwt, { clinicId: w.clinicId, patientId: w.patient.id, nurseId: w.clinician.row.id, title: "Balance plan", startDate: start, items: [{ appointmentTypeId: w.homeType.id, everyDays: 1, durationDays: 3, timeOfDay: "10:00" }], visitAddress: address });
      planId = plan.id;
      appts = plan.visits.map((v) => v.appointmentId);
      assert.equal(plan.visitsRemaining, 3);
    });

    it("3. interrupted visit: not a no-show, not a completion, cannot be finished afterwards, deposit undecided, siblings untouched", async () => {
      const hvId = await run(appts[0]!, "ARRIVED", new Date("2032-06-01T09:00:00Z"));
      const out = await kit.exec.abortUnsafe(w.tenantId, w.clinician.jwt, hvId, { reason: "Patient taken to hospital by the family", reasonCategory: "OTHER", lat: 30.05, lng: 31.33 }, new Date("2032-06-01T09:40:00Z"));
      assert.equal(out.state, "ABORTED_UNSAFE");
      const a = await prisma.appointment.findUniqueOrThrow({ where: { id: appts[0]! } });
      assert.equal(a.status, "CANCELLED");
      assert.notEqual(a.status, "NO_SHOW");
      assert.equal(a.depositRefundable, null, "undecided: held for a person, never auto-forfeited");
      await assert.rejects(() => kit.exec.finish(w.tenantId, w.clinician.jwt, hvId, { lat: 30.05, lng: 31.33 }), (e) => code(e) === "ILLEGAL_TRANSITION");
      const again = await kit.exec.abortUnsafe(w.tenantId, w.clinician.jwt, hvId, { reason: "again", lat: 30.05, lng: 31.33 });
      assert.equal((again as { replayed?: boolean }).replayed, true);
      assert.equal(await prisma.homeVisitGeostamp.count({ where: { visitId: hvId, kind: "ABORTED_UNSAFE" } }), 1);
      for (const id of appts.slice(1)) {
        const s = await prisma.appointment.findUniqueOrThrow({ where: { id } });
        assert.ok(["SCHEDULED", "CONFIRMED"].includes(s.status), `sibling visit stays live (${s.status})`);
        assert.equal(s.clinicianId, w.clinician.row.id);
      }
    });

    it("4. package balance: a completed visit is counted once, the interrupted one stays owed, an extension adds what it booked, never negative", async () => {
      const before0 = await plans.get(w.tenantId, planId);
      assert.equal(before0.visitsDone, 0, "the interrupted visit consumed nothing");
      assert.equal(before0.visitsRemaining, 3);
      await run(appts[1]!, "FINISHED", new Date("2032-06-02T09:00:00Z"));
      const hv2 = await homeVisitOf(appts[1]!);
      await kit.exec.finish(w.tenantId, w.clinician.jwt, hv2.id, { lat: 30.05, lng: 31.33 }, new Date("2032-06-02T10:30:00Z")); // replayed delivery
      const one = await plans.get(w.tenantId, planId);
      assert.deepEqual([one.visitsDone, one.visitsRemaining, one.visitsTotal], [1, 2, 3], "counted once, even when the finish arrives twice");
      const ext = await plans.extend(w.tenantId, w.admin.jwt, planId, { startDate: new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10), extraDays: 2, visitAddress: address });
      assert.equal(ext.visitsTotal - one.visitsTotal, 2, "the extension adds exactly the visits it booked");
      assert.equal(ext.visitsRemaining, one.visitsRemaining + 2);
      assert.ok(ext.visitsRemaining >= 0 && ext.visitsDone <= ext.visitsTotal);
    });
  });
});
