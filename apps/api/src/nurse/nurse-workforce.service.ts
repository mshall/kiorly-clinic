import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { HomeVisitState, Profession, UserRole } from "@prisma/client";
import { workforcePlan } from "@kiorly/engines";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { HomeVisitService, checkGenderRestriction } from "../home-visits/home-visit.service";
import { PrismaService } from "../prisma/prisma.service";
import { normalizeWeekJson } from "../scheduling/branch-hours.service";
import { effectiveProfession } from "../scope-of-practice/scope-of-practice.service";
import { loadApprovedLeaveSpans } from "../enterprise/workforce-leave-days";
import { approvedLeaveDays } from "../enterprise/workforce-availability.core";
import { attendanceFromShifts, localWindow, registrationsToCredentials, toMinor } from "./nurse-workforce.logic";
import { suggestReplacement, type ClinicStaff } from "./replacement-suggest";

const MANAGERS: UserRole[] = [UserRole.CLINIC_ADMIN, UserRole.GROUP_ADMIN, UserRole.BRANCH_MANAGER];
const isManager = (u: JwtUser) => Boolean(u.isTenantOwner) || hasAnyRole(u, MANAGERS);
const LIVE: HomeVisitState[] = [HomeVisitState.REQUESTED, HomeVisitState.CONFIRMED, HomeVisitState.ON_MY_WAY, HomeVisitState.ARRIVED];
/** Egypt launch market; per-tenant zones are not read yet (stated in notConsidered). */
const DEFAULT_ZONE = "Africa/Cairo";
/** Hours that the engine does not know about; stated in every response so nobody reads silence as "checked". */
const NOT_CONSIDERED = ["weekly workload", "travel time and district coverage", "tenant time zone (Africa/Cairo assumed)"] as const;

/**
 * V5 Part 9 §90/§92 replacement suggestions and V5.1 payroll DRAFT. Both are READ-ONLY: nothing is assigned, paid or filed.
 * Guarded by the launch-locked flags `nurse.replacement_suggestions` and `nurse.payroll_draft` (controller). Assignment itself stays
 * `POST /home-visits/:id/assign` with its own checks; this only proposes.
 */
@Injectable()
export class NurseWorkforceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly homeVisits: HomeVisitService,
  ) {}

  async replacements(tenantId: string, actor: JwtUser, visitId: string) {
    if (!isManager(actor) && !hasAnyRole(actor, [UserRole.RECEPTIONIST, UserRole.CALL_CENTER])) throw new ForbiddenException("Managers and dispatchers only");
    const visit = await this.prisma.homeVisit.findFirst({ where: { id: visitId, tenantId }, select: { id: true, patientId: true, clinicianId: true, plannedStartsAt: true, plannedEndsAt: true, state: true } });
    if (!visit) throw new NotFoundException("Visit not found");
    const [patient, users, prior] = await Promise.all([
      this.prisma.patient.findFirst({ where: { id: visit.patientId, tenantId }, select: { gender: true } }),
      this.prisma.user.findMany({
        where: { tenantId, deletedAt: null, deactivatedAt: null, OR: [{ profession: Profession.NURSE }, { role: UserRole.NURSE }] },
        select: { id: true, role: true, additionalRoles: true, profession: true },
      }),
      this.prisma.homeVisit.findFirst({ where: { tenantId, patientId: visit.patientId, state: HomeVisitState.FINISHED, clinicianId: { not: null } }, orderBy: { finishedAt: "desc" }, select: { clinicianId: true } }),
    ]);
    // Aides (ASSISTANT) are never sent alone; the existing dispatch guard decides who is VERIFIED and active.
    const nurses = users.filter((u) => effectiveProfession(u) !== Profession.ASSISTANT);
    const ids = nurses.map((n) => n.id);
    const [regs, templates, settings, busyVisits, busyShifts, leaveSpans] = await Promise.all([
      this.prisma.professionalRegistration.findMany({ where: { tenantId, userId: { in: ids } }, select: { id: true, userId: true, status: true, registrationNumber: true, expiresAt: true } }),
      this.prisma.clinicianAvailabilityTemplate.findMany({ where: { tenantId, clinicianId: { in: ids } }, select: { clinicianId: true, weekJson: true } }),
      this.prisma.clinicianHomeSettings.findMany({ where: { tenantId, clinicianId: { in: ids } }, select: { clinicianId: true, restrictToPatientGender: true } }),
      this.prisma.homeVisit.findMany({ where: { tenantId, clinicianId: { in: ids }, id: { not: visit.id }, state: { in: LIVE }, plannedStartsAt: { lt: visit.plannedEndsAt }, plannedEndsAt: { gt: visit.plannedStartsAt } }, select: { clinicianId: true } }),
      this.prisma.shiftBooking.findMany({ where: { tenantId, nurseId: { in: ids }, status: { notIn: ["CANCELLED", "COMPLETED"] }, startsAt: { lt: visit.plannedEndsAt }, endsAt: { gt: visit.plannedStartsAt } }, select: { nurseId: true } }),
      loadApprovedLeaveSpans(this.prisma, tenantId, ids, { from: visit.plannedStartsAt, to: visit.plannedEndsAt }),
    ]);

    const pre: Array<{ staffId: string; reason: string }> = [];
    const staff: ClinicStaff[] = [];
    const busyIds = new Set<string>([...busyVisits.map((b) => b.clinicianId!), ...busyShifts.map((b) => b.nurseId)]);
    for (const n of nurses) {
      const dispatch = await this.homeVisits.isDispatchable(tenantId, n.id);
      if (!dispatch.ok) { pre.push({ staffId: n.id, reason: dispatch.reason ?? "not dispatchable" }); continue; }
      const restrict = settings.find((s) => s.clinicianId === n.id)?.restrictToPatientGender;
      if (patient?.gender && restrict && !checkGenderRestriction(restrict, patient.gender).ok) { pre.push({ staffId: n.id, reason: "clinician restricts patient gender" }); continue; }
      const week = normalizeWeekJson(templates.find((t) => t.clinicianId === n.id)?.weekJson);
      const zone = DEFAULT_ZONE;
      const w = localWindow(visit.plannedStartsAt, visit.plannedEndsAt, zone);
      const toMin = (hm: string) => Number(hm.split(":")[0]) * 60 + Number(hm.split(":")[1]);
      const availability = (week.days.find((d) => d.weekday === w.weekday)?.slots ?? []).map((s) => ({ day: w.day, fromMin: toMin(s.start), toMin: toMin(s.end) }));
      const leaveDays = approvedLeaveDays(n.id, leaveSpans);
      staff.push({
        id: n.id,
        orgRef: tenantId,
        qualifications: ["nurse"],
        credentials: registrationsToCredentials(regs.filter((r) => r.userId === n.id), zone),
        maxWeeklyMinutes: 7 * 24 * 60,
        availability,
        ...(leaveDays.length ? { leaveDays } : {}),
        ...(busyIds.has(n.id) ? { busy: [{ day: w.day, startMin: w.startMin, endMin: w.endMin }] } : {}),
      });
    }
    const w0 = localWindow(visit.plannedStartsAt, visit.plannedEndsAt, DEFAULT_ZONE);
    const result = suggestReplacement(
      { visitId: visit.id, orgRef: tenantId, day: w0.day, startMin: w0.startMin, endMin: w0.endMin, requiredQualification: "nurse", requiredCredentialKinds: ["PROFESSIONAL_LICENCE"], absentStaffId: visit.clinicianId ?? "", ...(prior?.clinicianId ? { usualStaffId: prior.clinicianId } : {}) },
      staff,
    );
    return { visitId: visit.id, ...result, excluded: [...pre, ...result.excluded], notConsidered: NOT_CONSIDERED, proposalOnly: true as const };
  }

  /** Payroll DRAFT for completed shifts and finished visits in [from, to). Never pays, never files payroll tax; flags go to a person. */
  async payrollDraft(tenantId: string, actor: JwtUser, from: Date, to: Date, opts: { overtimeAfterMinutes?: number; overtimeBps?: number } = {}) {
    if (!isManager(actor)) throw new ForbiddenException("Managers only");
    if (!(to.getTime() > from.getTime()) || to.getTime() - from.getTime() > 93 * 86400_000) throw new BadRequestException("Period must be positive and at most 93 days");
    const overtimeAfterMinutes = opts.overtimeAfterMinutes ?? Number.MAX_SAFE_INTEGER;
    const overtimeBps = opts.overtimeBps ?? 15000;
    const [shifts, profiles, visitCounts] = await Promise.all([
      this.prisma.shiftBooking.findMany({ where: { tenantId, status: "COMPLETED", checkOutAt: { gte: from, lt: to } }, select: { nurseId: true, durationHours: true, checkInAt: true, checkOutAt: true } }),
      this.prisma.nurseRosterProfile.findMany({ where: { tenantId }, select: { userId: true, payPerVisit: true, payPerShiftHour: true } }),
      this.prisma.homeVisit.groupBy({ by: ["clinicianId"], where: { tenantId, state: HomeVisitState.FINISHED, clinicianId: { not: null }, finishedAt: { gte: from, lt: to } }, _count: { _all: true } }),
    ]);
    const att = attendanceFromShifts(shifts);
    const ids = new Set<string>([...att.map((a) => a.staffId), ...visitCounts.map((v) => v.clinicianId!)]);
    const lines = [];
    let totalGrossMinor = 0;
    for (const staffId of [...ids].sort()) {
      const p = profiles.find((x) => x.userId === staffId);
      const a = att.find((x) => x.staffId === staffId);
      const hourlyMinor = toMinor(p?.payPerShiftHour?.toString());
      const draft = workforcePlan.payrollDraft(a ? [a] : [], { hourlyMinor, overtimeAfterMinutes, overtimeBps });
      const line = draft.lines[0];
      const visits = visitCounts.find((v) => v.clinicianId === staffId)?._count._all ?? 0;
      const visitPayMinor = visits * toMinor(p?.payPerVisit?.toString());
      const flags = [...(line?.flags ?? [])];
      if (!p || (!p.payPerShiftHour && !p.payPerVisit)) flags.push("no pay rate configured: amounts are zero until a manager sets one");
      const grossMinor = (line?.grossMinor ?? 0) + visitPayMinor;
      totalGrossMinor += grossMinor;
      lines.push({ staffId, regularMinutes: line?.regularMinutes ?? 0, overtimeMinutes: line?.overtimeMinutes ?? 0, shiftPayMinor: line?.grossMinor ?? 0, visits, visitPayMinor, grossMinor, flags });
    }
    return { status: "DRAFT" as const, executesPayment: false as const, filesPayrollTax: false as const, period: { from: from.toISOString(), to: to.toISOString() }, currencyUnit: "minor", lines, totalGrossMinor };
  }
}
