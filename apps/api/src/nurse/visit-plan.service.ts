import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { AppointmentStatus, Prisma, ServiceLocation } from "@prisma/client";
import { DateTime } from "luxon";
import { AppointmentsService } from "../appointments/appointments.service";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureFlagsService, requireFeature } from "../feature-flags/feature-flags-public";
import { decryptVisitAddress, encryptVisitAddress } from "../home-visits/address-crypto.contract";
import { HomeVisitBookingService } from "../home-visits/home-visit-booking.service";
import { carePlanConfirmedData } from "../home-visits/home-visit-events.contract";
import { parseVisitAddress, VisitAddressError } from "../home-visits/visit-address.contract";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { OUTBOX_EVENT_V23 } from "../messaging/outbox-event-types.contract";
import { PrismaService } from "../prisma/prisma.service";
import { resolveClinicTimezone } from "../scheduling/clinic-scheduling-timezone.contract";
import { SlotService } from "../scheduling/slot.service";
import { SLOT_CHANNEL, type SlotChannel } from "../scheduling/slot-channel.contract";
import { CarePlanService } from "./care-plan.service";
import { availabilityByDay, checkSelection, nextPeriod, patternOf, planShape, suggestVisits, VisitPlanError, type FreeSlot, type PlanShape, type VisitPlanSpec } from "./visit-plan";

export type VisitPlanTarget = { clinicId: string; clinicianId: string; typeId: string };
export type VisitPlanBookInput = VisitPlanTarget & {
  patientId: string;
  title?: string;
  plan: VisitPlanSpec;
  /** The visit start times picked from the availability (ISO). */
  starts: string[];
  visitAddress?: unknown;
  addressConfirmed?: boolean;
  /** MONTHLY: renew period after period until cancelled (default true). */
  autoRenew?: boolean;
  servicePackageId?: string | null;
  requestRef?: string | null;
};

const RENEW_AHEAD_DAYS = 7; // the next subscription period is booked a week before the current one ends
const LIVE: AppointmentStatus[] = [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED];

/**
 * Visit plans for nurses (independent or agency, NURSE edition) and physiotherapists (CLINIC edition): one visit, 1-3 weeks, a monthly subscription or a number
 * of sessions, at home or at the clinic. Every visit is picked from the clinician's real availability (slot engine) and booked through the normal booking path
 * (home visits keep all home-visit safeguards). Booking a plan is all-or-nothing: if any picked time was taken meanwhile, nothing is kept and the caller gets
 * the taken times back to pick again. Gated by `nurse.care_plans` (NURSE edition) or `clinic.session_plans` (CLINIC edition), both OFF by default.
 */
@Injectable()
export class VisitPlanService {
  private readonly log = new Logger(VisitPlanService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly slots: SlotService,
    private readonly booking: HomeVisitBookingService,
    private readonly appointments: AppointmentsService,
    private readonly carePlans: CarePlanService,
    private readonly outbox: OutboxEventService,
    private readonly audit: AuditService,
  ) {}

  private async gate(tenantId: string) {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { edition: true } });
    await requireFeature(this.flags, tenantId, t?.edition === "NURSE" ? "nurse.care_plans" : "clinic.session_plans");
  }

  private shape(spec: VisitPlanSpec, tz: string): PlanShape {
    try { return planShape(spec, tz); } catch (e) { throw this.domain(e); }
  }
  private domain(e: unknown) {
    if (e instanceof VisitPlanError) return new BadRequestException({ code: e.code, message: e.message });
    if (e instanceof VisitAddressError) return new BadRequestException({ code: e.code, message: e.message });
    return e;
  }

  private async type(tenantId: string, t: VisitPlanTarget) {
    const type = await this.prisma.appointmentType.findFirst({ where: { id: t.typeId, tenantId, clinicId: t.clinicId, isActive: true }, select: { id: true, serviceLocation: true } });
    if (!type) throw new NotFoundException("Service not found");
    if (type.serviceLocation !== ServiceLocation.HOME && type.serviceLocation !== ServiceLocation.IN_CLINIC) throw new BadRequestException({ code: "PLAN_LOCATION_UNSUPPORTED", message: "Plans are for home or clinic visits" });
    return type;
  }

  private async free(tenantId: string, t: VisitPlanTarget, shape: PlanShape, tz: string, channel: SlotChannel): Promise<FreeSlot[]> {
    // the slot engine answers at most 31 days per call: read the window in 28-day chunks
    const out: FreeSlot[] = [];
    const end = DateTime.fromISO(shape.to, { zone: tz });
    for (let c = DateTime.fromISO(shape.from, { zone: tz }); c < end; c = c.plus({ days: 28 })) {
      const to = DateTime.min(c.plus({ days: 28 }), end);
      const r = await this.slots.getSlots({ tenantId, clinicId: t.clinicId, clinicianId: t.clinicianId, typeId: t.typeId, from: c.toJSDate(), to: to.toJSDate(), channel });
      out.push(...r.slots.map((s) => ({ startsAt: new Date(s.startsAt).toISOString(), endsAt: new Date(s.endsAt).toISOString() })));
    }
    return out;
  }

  /** What the patient (or the front desk) sees: every day of the plan window with the clinician's free times, and a suggested selection. */
  async availability(tenantId: string, t: VisitPlanTarget & { plan: VisitPlanSpec }, channel: SlotChannel = SLOT_CHANNEL.INTERNAL, now = new Date()) {
    await this.gate(tenantId);
    const type = await this.type(tenantId, t);
    const tz = await resolveClinicTimezone(this.prisma, tenantId, t.clinicId);
    const shape = this.shape(t.plan, tz);
    const days = availabilityByDay(shape, await this.free(tenantId, t, shape, tz, channel), tz, now);
    const { picks, shortfall } = suggestVisits(shape, t.plan, days, tz);
    return { timezone: tz, location: type.serviceLocation === ServiceLocation.HOME ? "HOME" : "CLINIC", plan: shape, days, suggestion: picks.map((p) => p.startsAt), shortfall };
  }

  private async bookOne(tenantId: string, actor: JwtUser, home: boolean, i: VisitPlanTarget & { patientId: string; startsAt: string; endsAt: string; address: unknown; addressConfirmed: boolean; followUp: boolean }) {
    if (home) {
      const v = await this.booking.bookFromFrontDesk(tenantId, actor, { clinicId: i.clinicId, patientId: i.patientId, clinicianId: i.clinicianId, appointmentTypeId: i.typeId, startsAt: i.startsAt, visitAddress: i.address, addressConfirmed: i.addressConfirmed, carePlanFollowUp: i.followUp });
      return { appointmentId: v.appointmentId, startsAt: new Date(v.plannedStartsAt), endsAt: new Date(v.plannedEndsAt) };
    }
    const a = await this.appointments.create(tenantId, actor, { clinicId: i.clinicId, patientId: i.patientId, clinicianId: i.clinicianId, appointmentTypeId: i.typeId, startsAt: i.startsAt, endsAt: i.endsAt } as never);
    return { appointmentId: a.id, startsAt: new Date(a.startsAt), endsAt: new Date(a.endsAt ?? i.endsAt) };
  }

  /** Books the picked times; every one or none (already-booked visits are cancelled again when a later one fails). */
  private async bookAll(tenantId: string, actor: JwtUser, home: boolean, t: VisitPlanTarget & { patientId: string; address: unknown; addressConfirmed: boolean }, picks: FreeSlot[], firstSequence: number) {
    const done: { appointmentId: string; startsAt: Date; endsAt: Date; sequence: number }[] = [];
    try {
      for (const [k, p] of picks.entries()) {
        try { done.push({ ...(await this.bookOne(tenantId, actor, home, { ...t, startsAt: p.startsAt, endsAt: p.endsAt, followUp: firstSequence + k > 1 })), sequence: firstSequence + k }); }
        catch (e) { if (e instanceof ConflictException) throw new ConflictException({ code: "PLAN_TIMES_TAKEN", message: "Some of the chosen times are no longer available. Choose again.", taken: [p.startsAt] }); throw e; }
      }
      return done;
    } catch (e) {
      for (const d of done) await this.appointments.updateStatus(tenantId, d.appointmentId, AppointmentStatus.CANCELLED, actor, "Visit plan not completed").catch(() => undefined);
      throw e;
    }
  }

  async book(tenantId: string, actor: JwtUser, input: VisitPlanBookInput, channel: SlotChannel = SLOT_CHANNEL.INTERNAL, now = new Date()) {
    await this.gate(tenantId);
    if (input.requestRef) {
      const dup = await this.prisma.carePlan.findUnique({ where: { requestRef: input.requestRef } });
      if (dup) return this.view(tenantId, dup.id);
    }
    const type = await this.type(tenantId, input);
    const home = type.serviceLocation === ServiceLocation.HOME;
    const tz = await resolveClinicTimezone(this.prisma, tenantId, input.clinicId);
    const shape = this.shape(input.plan, tz);
    try { checkSelection(shape, input.starts, tz); } catch (e) { throw this.domain(e); }
    let address: unknown = null;
    if (home) {
      try { address = parseVisitAddress(input.visitAddress, { requireLine1: true }); } catch (e) { throw this.domain(e); }
    }
    // every picked time must still be free in the clinician's calendar
    const free = new Map((await this.free(tenantId, input, shape, tz, channel)).map((s) => [Date.parse(s.startsAt), s]));
    const picks = input.starts.map((s) => free.get(Date.parse(s)) ?? null);
    const taken = input.starts.filter((_, k) => !picks[k] || Date.parse(input.starts[k]!) <= now.getTime());
    if (taken.length) throw new ConflictException({ code: "PLAN_TIMES_TAKEN", message: "Some of the chosen times are no longer available. Choose again.", taken });

    const monthly = shape.kind === "MONTHLY";
    const plan = await this.prisma.carePlan.create({
      data: {
        tenantId, clinicId: input.clinicId, patientId: input.patientId, nurseId: input.clinicianId,
        title: input.title?.trim() || defaultTitle(shape), startDate: new Date(shape.from),
        itemsJson: [{ appointmentTypeId: input.typeId, visitPlan: true }] as unknown as Prisma.InputJsonValue,
        planKind: shape.kind, planSpecJson: input.plan as unknown as Prisma.InputJsonValue, serviceLocation: home ? "HOME" : "CLINIC",
        ...(monthly ? { periodStart: new Date(shape.from), periodEnd: new Date(shape.to), autoRenew: input.autoRenew ?? true } : {}),
        visitAddressCiphertext: home ? encryptVisitAddress(address as never, tenantId) : null,
        servicePackageId: input.servicePackageId ?? null, requestRef: input.requestRef ?? null, createdById: actor.userId,
      },
    });
    try {
      const booked = await this.bookAll(tenantId, actor, home, { ...input, address, addressConfirmed: input.addressConfirmed ?? true }, picks as FreeSlot[], 1);
      await this.prisma.carePlanVisit.createMany({ data: booked.map((b) => ({ carePlanId: plan.id, appointmentId: b.appointmentId, sequence: b.sequence })) });
      await this.prisma.carePlan.update({ where: { id: plan.id }, data: { visitsTotal: booked.length } });
      if (plan.requestRef) await this.outbox.enqueueEvent({ tenantId, type: OUTBOX_EVENT_V23.CARE_PLAN_CONFIRMED, aggregateType: "CarePlan", aggregateId: plan.id, payload: carePlanConfirmedData({ carePlanId: plan.id, clinicId: input.clinicId, requestRef: plan.requestRef, confirmedAt: new Date(), visits: booked }) });
      await this.audit.recordEvent({ tenantId, actorId: actor.userId, clinicId: input.clinicId, action: "visit_plan.booked", resource: "CarePlan", resourceId: plan.id, metadata: { kind: shape.kind, visits: booked.length, location: home ? "HOME" : "CLINIC" } });
      return this.view(tenantId, plan.id);
    } catch (e) {
      await this.prisma.carePlan.delete({ where: { id: plan.id } }).catch(() => undefined);
      throw this.domain(e);
    }
  }

  async view(tenantId: string, id: string) {
    const base = await this.carePlans.get(tenantId, id);
    const p = await this.prisma.carePlan.findFirst({ where: { id, tenantId }, select: { planSpecJson: true } });
    return { ...base, plan: (p?.planSpecJson as VisitPlanSpec | null) ?? null };
  }

  /** Stops a monthly subscription from renewing; the visits of the current period stay booked. */
  async cancelRenewal(tenantId: string, actor: JwtUser, id: string) {
    const p = await this.prisma.carePlan.findFirst({ where: { id, tenantId } });
    if (!p) throw new NotFoundException("Plan not found");
    if (p.planKind !== "MONTHLY") throw new ConflictException({ code: "PLAN_NOT_SUBSCRIPTION", message: "Only a monthly subscription renews" });
    await this.prisma.carePlan.update({ where: { id }, data: { autoRenew: false } });
    await this.audit.recordEvent({ tenantId, actorId: actor.userId, clinicId: p.clinicId, action: "visit_plan.renewal_cancelled", resource: "CarePlan", resourceId: id });
    return this.view(tenantId, id);
  }

  /**
   * Renews monthly subscriptions whose period ends within a week: the next 4-week period is booked from the clinician's availability on the weekdays and time
   * the patient had. Visits that cannot be placed are recorded in `renewalNote` for the provider (never silently dropped). Needs the plan flag ON.
   */
  async renewDue(now = new Date()): Promise<{ renewed: number; incomplete: number }> {
    const due = await this.prisma.carePlan.findMany({ where: { planKind: "MONTHLY", status: "ACTIVE", autoRenew: true, periodEnd: { lte: DateTime.fromJSDate(now).plus({ days: RENEW_AHEAD_DAYS }).toJSDate() } }, take: 50 });
    let renewed = 0, incomplete = 0;
    for (const p of due) {
      try {
        await this.gate(p.tenantId);
        const owner = p.createdById ? await this.prisma.user.findFirst({ where: { id: p.createdById, tenantId: p.tenantId }, select: { id: true, email: true, role: true } }) : null;
        if (!owner) throw new Error("the plan has no booking user to renew as");
        const actor = { userId: owner.id, tenantId: p.tenantId, email: owner.email, role: owner.role, additionalRoles: [] } as unknown as JwtUser;
        const tz = await resolveClinicTimezone(this.prisma, p.tenantId, p.clinicId);
        const spec = p.planSpecJson as unknown as VisitPlanSpec;
        const typeId = (p.itemsJson as { appointmentTypeId: string }[])[0]!.appointmentTypeId;
        const t = { clinicId: p.clinicId, clinicianId: p.nurseId!, typeId };
        const links = await this.prisma.carePlanVisit.findMany({ where: { carePlanId: p.id }, orderBy: { sequence: "asc" } });
        const appts = await this.prisma.appointment.findMany({ where: { id: { in: links.map((l) => l.appointmentId) }, startsAt: { gte: p.periodStart! } }, select: { startsAt: true } });
        const next = { ...nextPeriod(spec, p.periodStart!.toISOString().slice(0, 10), tz), ...patternOf(appts.map((a) => a.startsAt.toISOString()), tz) };
        const shape = planShape(next, tz);
        const { picks, shortfall } = suggestVisits(shape, next, availabilityByDay(shape, await this.free(p.tenantId, t, shape, tz, SLOT_CHANNEL.INTERNAL), tz, now), tz);
        const home = p.serviceLocation === "HOME";
        const address = home ? decryptVisitAddress(p.visitAddressCiphertext, p.tenantId) : null;
        const booked: { appointmentId: string; sequence: number }[] = []; let failed = shortfall;
        for (const pick of picks) {
          try { const b = await this.bookOne(p.tenantId, actor, home, { ...t, patientId: p.patientId, startsAt: pick.startsAt, endsAt: pick.endsAt, address, addressConfirmed: true, followUp: true }); booked.push({ appointmentId: b.appointmentId, sequence: links.length + booked.length + 1 }); }
          catch (e) { failed += 1; this.log.warn(`renewal visit for ${p.id} not booked: ${e instanceof Error ? e.message : String(e)}`); }
        }
        await this.prisma.carePlanVisit.createMany({ data: booked.map((b) => ({ carePlanId: p.id, ...b })) });
        // guarded: only the run that still sees the old period end moves it (two instances never renew the same period twice)
        const moved = await this.prisma.carePlan.updateMany({ where: { id: p.id, periodEnd: p.periodEnd }, data: { periodStart: new Date(shape.from), periodEnd: new Date(shape.to), visitsTotal: p.visitsTotal + booked.length, renewalNote: failed ? `${failed} of ${shape.visitsWanted} visits could not be booked for ${shape.from}: no free time in the calendar` : null } });
        if (!moved.count) { for (const b of booked) await this.appointments.updateStatus(p.tenantId, b.appointmentId, AppointmentStatus.CANCELLED, actor, "Duplicate renewal").catch(() => undefined); continue; }
        // Kiorly-originated subscription: the new period's visits reach the patient's app through the same confirmation event (Kiorly adds visits it does not have yet)
        if (p.requestRef && booked.length) {
          const appts2 = await this.prisma.appointment.findMany({ where: { id: { in: booked.map((b) => b.appointmentId) } }, select: { id: true, startsAt: true, endsAt: true } });
          await this.outbox.enqueueEvent({ tenantId: p.tenantId, type: OUTBOX_EVENT_V23.CARE_PLAN_CONFIRMED, aggregateType: "CarePlan", aggregateId: p.id, payload: carePlanConfirmedData({ carePlanId: p.id, clinicId: p.clinicId, requestRef: p.requestRef, confirmedAt: new Date(), visits: booked.map((b) => { const a = appts2.find((x) => x.id === b.appointmentId)!; return { appointmentId: a.id, startsAt: a.startsAt, endsAt: a.endsAt ?? a.startsAt, sequence: b.sequence }; }) }) });
        }
        await this.audit.recordEvent({ tenantId: p.tenantId, actorId: actor.userId, clinicId: p.clinicId, action: "visit_plan.renewed", resource: "CarePlan", resourceId: p.id, metadata: { periodStart: shape.from, booked: booked.length, missing: failed } });
        renewed += 1; if (failed) incomplete += 1;
      } catch (e) {
        this.log.warn(`renewal of ${p.id} skipped: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return { renewed, incomplete };
  }

  /**
   * N09 (wave 2) — pause a visit plan (patient travelling, in hospital): future visits are released, a subscription stops renewing while paused.
   * Visits already done stay. Same gate as booking (nurse.care_plans / clinic.session_plans).
   */
  async pause(tenantId: string, actor: JwtUser, id: string, reason?: string) {
    await this.gate(tenantId);
    const p = await this.visitPlan(tenantId, id);
    if (p.status !== "ACTIVE") throw new ConflictException({ code: "PLAN_NOT_ACTIVE", message: "Only an active plan can be paused" });
    const lastNurseId = await this.lastAssignedNurse(tenantId, p);
    const r = await this.carePlans.pause(tenantId, actor, id);
    if (lastNurseId) await this.prisma.carePlan.update({ where: { id }, data: { planSpecJson: { ...(p.planSpecJson as object), lastNurseId } as unknown as Prisma.InputJsonValue } });
    await this.audit.recordEvent({ tenantId, actorId: actor.userId, clinicId: p.clinicId, action: "visit_plan.paused", resource: "CarePlan", resourceId: id, metadata: { released: r.cancelledAppointmentIds.length, reason: reason?.slice(0, 200) ?? null } });
    return { ...(await this.view(tenantId, id)), releasedAppointmentIds: r.cancelledAppointmentIds };
  }

  /**
   * N09 — resume from a date: the visits the plan still owes (one visit, weeks, sessions) or a fresh 4-week period (subscription) are booked automatically in the
   * clinician's free time on the patient's usual weekdays and time. Visits that cannot be placed are reported (`unscheduled`), never silently dropped.
   */
  async resume(tenantId: string, actor: JwtUser, id: string, b: { startDate: string }, now = new Date()) {
    await this.gate(tenantId);
    const p = await this.visitPlan(tenantId, id);
    if (p.status !== "PAUSED") throw new ConflictException({ code: "PLAN_NOT_PAUSED", message: "Only a paused plan can be resumed" });
    const spec = p.planSpecJson as unknown as VisitPlanSpec;
    const tz = await resolveClinicTimezone(this.prisma, tenantId, p.clinicId);
    const kept = await this.keptVisits(tenantId, id);
    const monthly = p.planKind === "MONTHLY";
    const owed = monthly ? null : Math.max(0, this.shape(spec, tz).visitsWanted - kept.length);
    if (owed === 0) throw new ConflictException({ code: "PLAN_NOTHING_OWED", message: "Every visit of this plan is already done or booked; end the plan or extend it" });
    const next: VisitPlanSpec = monthly ? { ...spec, startDate: b.startDate } : { kind: "SESSIONS", startDate: b.startDate, sessions: owed!, ...(spec.visitsPerWeek ? { visitsPerWeek: spec.visitsPerWeek } : {}) };
    const window = { ...next, ...(await this.pattern(spec, id, tz)) };
    const choice = await this.chooseNurse(tenantId, p, spec, window, tz, now);
    if (!choice.nurseId) {
      // a pinned nurse who is not free: nothing is booked, the plan stays paused, and the reason is plain
      throw new ConflictException({ code: "PIN_NURSE_UNAVAILABLE", pin: spec.nursePin, message: "The nurse you chose is not free for these visits. Choose the other nurse or a different start date.", messageAr: "الممرضة التي اخترتها غير متاحة لهذه الزيارات. اختر الممرضة الأخرى أو موعد بدء مختلفا." });
    }
    // W356: claim PAUSED to ACTIVE atomically (a racing second resume gets PLAN_NOT_PAUSED and books nothing) and add only what this resume booked
    // (`increment`, never a value read before booking); the visits the pause released already left the count.
    const claimed = await this.prisma.carePlan.updateMany({ where: { id, tenantId, status: "PAUSED" }, data: { status: "ACTIVE" } });
    if (claimed.count !== 1) throw new ConflictException({ code: "PLAN_NOT_PAUSED", message: "Only a paused plan can be resumed" });
    let r: Awaited<ReturnType<VisitPlanService["autoBook"]>>;
    try {
      r = await this.autoBook(tenantId, actor, p, window, tz, now, choice.nurseId);
    } catch (e) {
      await this.prisma.carePlan.updateMany({ where: { id, tenantId, status: "ACTIVE" }, data: { status: "PAUSED" } }); // nothing booked: stay paused, as before
      throw e;
    }
    await this.prisma.carePlan.update({ where: { id }, data: { visitsTotal: { increment: r.booked }, ...(monthly ? { periodStart: new Date(r.shape.from), periodEnd: new Date(r.shape.to) } : {}) } });
    await this.audit.recordEvent({ tenantId, actorId: actor.userId, clinicId: p.clinicId, action: "visit_plan.resumed", resource: "CarePlan", resourceId: id, metadata: { from: r.shape.from, booked: r.booked, unscheduled: r.unscheduled, nurseId: choice.nurseId, reason: choice.reason } });
    return { ...(await this.view(tenantId, id)), booked: r.booked, unscheduled: r.unscheduled, servedBy: choice.nurseId, servedByReason: choice.reason };
  }

  /** N09 — extend an active plan: more weeks (WEEKS) or more sessions (SESSIONS, ONE_TIME), booked after the last visit on the same pattern. */
  async extend(tenantId: string, actor: JwtUser, id: string, b: { weeks?: number; sessions?: number }, now = new Date()) {
    await this.gate(tenantId);
    const p = await this.visitPlan(tenantId, id);
    if (p.status !== "ACTIVE") throw new ConflictException({ code: "PLAN_NOT_ACTIVE", message: "Only an active plan can be extended" });
    if (p.planKind === "MONTHLY") throw new ConflictException({ code: "PLAN_IS_SUBSCRIPTION", message: "A monthly subscription renews by itself" });
    const spec = p.planSpecJson as unknown as VisitPlanSpec;
    let extra: number;
    let nextSpec: VisitPlanSpec;
    if (p.planKind === "WEEKS") {
      if (!Number.isInteger(b.weeks) || b.weeks! < 1 || b.weeks! > 3) throw new BadRequestException({ code: "PLAN_WEEKS_INVALID", message: "Extend by 1 to 3 weeks" });
      extra = b.weeks! * (spec.visitsPerWeek ?? 1);
      nextSpec = { ...spec, weeks: (spec.weeks ?? 0) + b.weeks! };
    } else {
      if (!Number.isInteger(b.sessions) || b.sessions! < 1 || b.sessions! > 30) throw new BadRequestException({ code: "PLAN_SESSIONS_INVALID", message: "Extend by 1 to 30 sessions" });
      extra = b.sessions!;
      nextSpec = { ...spec, kind: "SESSIONS", sessions: (spec.kind === "SESSIONS" ? spec.sessions ?? 0 : 1) + b.sessions! };
    }
    const tz = await resolveClinicTimezone(this.prisma, tenantId, p.clinicId);
    const kept = await this.keptVisits(tenantId, id);
    const last = kept.map((a) => a.startsAt.getTime()).reduce((m, x) => Math.max(m, x), now.getTime());
    const startDate = DateTime.fromMillis(last, { zone: tz }).plus({ days: 1 }).toISODate()!;
    const r = await this.autoBook(tenantId, actor, p, { kind: "SESSIONS", startDate, sessions: extra, ...(spec.visitsPerWeek ? { visitsPerWeek: spec.visitsPerWeek } : {}), ...(await this.pattern(spec, id, tz)) }, tz, now);
    await this.prisma.carePlan.update({ where: { id }, data: { visitsTotal: p.visitsTotal + r.booked, planSpecJson: nextSpec as unknown as Prisma.InputJsonValue, ...(p.planKind === "ONE_TIME" ? { planKind: "SESSIONS" } : {}) } });
    await this.audit.recordEvent({ tenantId, actorId: actor.userId, clinicId: p.clinicId, action: "visit_plan.extended", resource: "CarePlan", resourceId: id, metadata: { extra, booked: r.booked, unscheduled: r.unscheduled } });
    return { ...(await this.view(tenantId, id)), booked: r.booked, unscheduled: r.unscheduled };
  }

  /** Can this nurse take every visit of the window? (all placed, none short). */
  private async nurseCovers(tenantId: string, p: Prisma.CarePlanGetPayload<object>, nurseId: string, window: VisitPlanSpec, tz: string, now: Date): Promise<boolean> {
    const typeId = (p.itemsJson as { appointmentTypeId: string }[])[0]!.appointmentTypeId;
    const shape = this.shape(window, tz);
    const free = await this.free(tenantId, { clinicId: p.clinicId, clinicianId: nurseId, typeId }, shape, tz, SLOT_CHANNEL.INTERNAL);
    const { picks, shortfall } = suggestVisits(shape, window, availabilityByDay(shape, free, tz, now), tz);
    return picks.length > 0 && shortfall === 0;
  }

  /** The nurse most recently assigned to the plan's future visits when it differs from the primary (a dispatcher's newer assignment); otherwise the primary. */
  private async lastAssignedNurse(tenantId: string, p: Prisma.CarePlanGetPayload<object>): Promise<string | null> {
    const links = await this.prisma.carePlanVisit.findMany({ where: { carePlanId: p.id }, select: { appointmentId: true } });
    const future = await this.prisma.appointment.findMany({ where: { tenantId, id: { in: links.map((l) => l.appointmentId) }, status: { not: AppointmentStatus.CANCELLED }, startsAt: { gt: new Date() } }, orderBy: { updatedAt: "desc" }, select: { clinicianId: true } });
    return future.find((a) => a.clinicianId !== p.nurseId)?.clinicianId ?? p.nurseId;
  }

  /**
   * Who serves the plan after a pause. Pinned PRIMARY or LAST: only that nurse, and only if she can take every visit (else nurseId is null and the caller says so).
   * No pin: the primary nurse if she is available; if not, the nurse most recently assigned; if neither covers all visits, the primary takes what she can (the rest is reported unscheduled).
   */
  private async chooseNurse(tenantId: string, p: Prisma.CarePlanGetPayload<object>, spec: VisitPlanSpec, window: VisitPlanSpec, tz: string, now: Date): Promise<{ nurseId: string | null; reason: "PRIMARY_AVAILABLE" | "LAST_ASSIGNED" | "PIN_PRIMARY" | "PIN_LAST" | "PRIMARY_PARTIAL" }> {
    const primary = p.nurseId!; const last = spec.lastNurseId && spec.lastNurseId !== primary ? spec.lastNurseId : null;
    if (spec.nursePin === "PRIMARY") return { nurseId: (await this.nurseCovers(tenantId, p, primary, window, tz, now)) ? primary : null, reason: "PIN_PRIMARY" };
    if (spec.nursePin === "LAST") { const who = last ?? primary; return { nurseId: (await this.nurseCovers(tenantId, p, who, window, tz, now)) ? who : null, reason: "PIN_LAST" }; }
    if (await this.nurseCovers(tenantId, p, primary, window, tz, now)) return { nurseId: primary, reason: "PRIMARY_AVAILABLE" };
    if (last && (await this.nurseCovers(tenantId, p, last, window, tz, now))) return { nurseId: last, reason: "LAST_ASSIGNED" };
    return { nurseId: primary, reason: "PRIMARY_PARTIAL" };
  }

  /**
   * The patient (or staff for her) pins who serves the plan after a pause: the primary nurse or the nurse most recently assigned. Availability is checked before the pin
   * is accepted; if that nurse cannot take the plan's visits from `startDate`, the pin is refused with a plain message and nothing changes. `pin: null` clears it.
   */
  async setPin(tenantId: string, actor: JwtUser, id: string, b: { pin: "PRIMARY" | "LAST" | null; startDate?: string }, now = new Date()) {
    await this.gate(tenantId);
    const p = await this.visitPlan(tenantId, id);
    if (b.pin !== null && b.pin !== "PRIMARY" && b.pin !== "LAST") throw new BadRequestException({ code: "PIN_INVALID", message: "pin is PRIMARY, LAST or null" });
    if (!["ACTIVE", "PAUSED"].includes(p.status)) throw new ConflictException({ code: "PLAN_NOT_ACTIVE", message: "Only an active or paused plan can be pinned" });
    const spec = p.planSpecJson as unknown as VisitPlanSpec;
    if (b.pin) {
      const who = b.pin === "PRIMARY" ? p.nurseId! : (spec.lastNurseId && spec.lastNurseId !== p.nurseId ? spec.lastNurseId : (await this.lastAssignedNurse(tenantId, p)) ?? p.nurseId!);
      const tz = await resolveClinicTimezone(this.prisma, tenantId, p.clinicId);
      const kept = await this.keptVisits(tenantId, id);
      const owed = Math.max(1, this.shape(spec, tz).visitsWanted - kept.length);
      const window: VisitPlanSpec = { kind: "SESSIONS", startDate: b.startDate ?? DateTime.fromJSDate(now, { zone: tz }).plus({ days: 1 }).toISODate()!, sessions: owed, ...(spec.visitsPerWeek ? { visitsPerWeek: spec.visitsPerWeek } : {}), ...(await this.pattern(spec, id, tz)) };
      if (!(await this.nurseCovers(tenantId, p, who, window, tz, now))) {
        throw new ConflictException({ code: "PIN_NURSE_UNAVAILABLE", pin: b.pin, message: "That nurse is not free for these visits, so the choice was not saved. Choose the other nurse or a different start date.", messageAr: "هذه الممرضة غير متاحة لهذه الزيارات، لذلك لم يُحفظ الاختيار. اختر الممرضة الأخرى أو موعد بدء مختلفا." });
      }
    }
    const next = { ...(spec as object), nursePin: b.pin ?? undefined } as unknown as Prisma.InputJsonValue;
    await this.prisma.carePlan.update({ where: { id }, data: { planSpecJson: next } });
    await this.audit.recordEvent({ tenantId, actorId: actor.userId, clinicId: p.clinicId, action: "visit_plan.nurse_pinned", resource: "CarePlan", resourceId: id, metadata: { pin: b.pin } });
    return { id, pin: b.pin };
  }

  private async visitPlan(tenantId: string, id: string) {
    const p = await this.prisma.carePlan.findFirst({ where: { id, tenantId } });
    if (!p) throw new NotFoundException("Plan not found");
    if (!p.planKind) throw new ConflictException({ code: "NOT_A_VISIT_PLAN", message: "Use the care-plan actions for this plan" });
    return p;
  }

  /** Visits of the plan that happened or are still booked (cancelled ones excluded). */
  private async keptVisits(tenantId: string, id: string) {
    const links = await this.prisma.carePlanVisit.findMany({ where: { carePlanId: id } });
    return this.prisma.appointment.findMany({ where: { tenantId, id: { in: links.map((l) => l.appointmentId) }, status: { not: AppointmentStatus.CANCELLED } }, select: { id: true, startsAt: true } });
  }

  /** The patient's usual pattern: the weekdays and time chosen for the plan; otherwise those of the plan's visits (including the ones a pause released). */
  private async pattern(spec: VisitPlanSpec, planId: string, tz: string) {
    if (spec.weekdays?.length && spec.timeOfDay) return { weekdays: spec.weekdays, timeOfDay: spec.timeOfDay };
    const links = await this.prisma.carePlanVisit.findMany({ where: { carePlanId: planId }, select: { appointmentId: true } });
    const appts = await this.prisma.appointment.findMany({ where: { id: { in: links.map((l) => l.appointmentId) } }, select: { startsAt: true } });
    const p = patternOf(appts.map((a) => a.startsAt.toISOString()), tz);
    return { weekdays: spec.weekdays?.length ? spec.weekdays : p.weekdays, timeOfDay: spec.timeOfDay ?? p.timeOfDay };
  }

  /** Books a plan window automatically from the clinician's free time (pause/resume and extend); each booked visit is linked to the plan in order. */
  private async autoBook(tenantId: string, actor: JwtUser, p: Prisma.CarePlanGetPayload<object>, spec: VisitPlanSpec, tz: string, now: Date, nurseId: string = p.nurseId!) {
    const typeId = (p.itemsJson as { appointmentTypeId: string }[])[0]!.appointmentTypeId;
    const t = { clinicId: p.clinicId, clinicianId: nurseId, typeId };
    const shape = this.shape(spec, tz);
    const { picks, shortfall } = suggestVisits(shape, spec, availabilityByDay(shape, await this.free(tenantId, t, shape, tz, SLOT_CHANNEL.INTERNAL), tz, now), tz);
    const home = p.serviceLocation === "HOME";
    const address = home ? decryptVisitAddress(p.visitAddressCiphertext, tenantId) : null;
    const seq0 = await this.prisma.carePlanVisit.count({ where: { carePlanId: p.id } });
    let booked = 0, failed = shortfall;
    for (const pick of picks) {
      try {
        const b = await this.bookOne(tenantId, actor, home, { ...t, patientId: p.patientId, startsAt: pick.startsAt, endsAt: pick.endsAt, address, addressConfirmed: true, followUp: true });
        await this.prisma.carePlanVisit.create({ data: { carePlanId: p.id, appointmentId: b.appointmentId, sequence: seq0 + booked + 1 } });
        booked += 1;
      } catch (e) {
        failed += 1;
        this.log.warn(`visit for plan ${p.id} not booked: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return { shape, booked, unscheduled: failed };
  }

  /** Live future visits of a plan (used by views and tests). */
  async futureVisits(tenantId: string, id: string, now = new Date()) {
    const links = await this.prisma.carePlanVisit.findMany({ where: { carePlanId: id } });
    return this.prisma.appointment.findMany({ where: { tenantId, id: { in: links.map((l) => l.appointmentId) }, status: { in: LIVE }, startsAt: { gt: now } }, orderBy: { startsAt: "asc" }, select: { id: true, startsAt: true } });
  }
}

function defaultTitle(s: PlanShape) {
  switch (s.kind) {
    case "ONE_TIME": return "One visit";
    case "WEEKS": return `${s.visitsWanted / s.perWeek!} week${s.visitsWanted / s.perWeek! === 1 ? "" : "s"}, ${s.perWeek} visit${s.perWeek === 1 ? "" : "s"} a week`;
    case "MONTHLY": return `Monthly subscription, ${s.perWeek} visit${s.perWeek === 1 ? "" : "s"} a week`;
    case "SESSIONS": return `${s.visitsWanted} session${s.visitsWanted === 1 ? "" : "s"}`;
  }
}
