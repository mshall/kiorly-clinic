import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { insuranceCore } from "@kiorly/engines";
import { Prisma, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { FeatureFlagsService, requireFeature } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import { ageing, DENIAL_CODES, DENIAL_REASONS, DENIAL_WORK_STATUSES, type AgeingBucket } from "./insurance-denial-codes";
import { WcInsuranceService } from "./wc-insurance.service";
import { isAgencyManager, trimText } from "./wc-nurse-scope";
import { singleCurrencyTotal } from "../common/single-currency";

export const INSURANCE_V2_FLAG = "clinic.insurance_v2";
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const day = (d: Date) => d.toISOString().slice(0, 10);
const minor = (d: Prisma.Decimal | number | string) => Math.round(Number(d) * 100);
const DEFAULT_PLAN = "DEFAULT";

type PlanInput = { planRef?: string; nameEn?: string; nameAr?: string; coverageBps?: number; copayMinor?: number | null; annualLimitMinor?: number | null; preauthRequired?: string[]; excludedServices?: string[]; active?: boolean };

/**
 * CM06 (founder-approved, flag clinic.insurance_v2, launch-locked OFF), on the engines insurance core next to the existing payer register (clinic.payers_tpa)
 * and the S06 rows (clinic.insurance_claims), which are unchanged:
 *  - plan registry under each payer (a default plan is created the first time the registry is opened) and plan prices (plan price, then payer price);
 *  - a share estimate by plan (coverage, copay, exclusions, pre-authorisation needed);
 *  - a denial work queue over the existing rejected claim lines: coded reason, follow-up status, assignee, ageing (the claim lines are never changed);
 *  - coverage at booking and check-in: the patient's primary card (CM04) and the latest usable eligibility answer; a check is MANUAL or MOCK (REAL refused).
 */
@Injectable()
export class WcInsuranceV2Service {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly s06: WcInsuranceService, @Optional() private readonly flags?: FeatureFlagsService) {}

  private async gate(tenantId: string) {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { edition: true, baseCurrency: true } });
    if (!t) throw new NotFoundException("Organisation not found");
    if (t.edition === "NURSE") throw new ForbiddenException({ code: "VERTICAL_SCOPE_REQUIRED", message: "Insurance plans are not part of the Nurse edition" });
    if (this.flags) await requireFeature(this.flags, tenantId, INSURANCE_V2_FLAG);
    return { currency: t.baseCurrency || "EGP" };
  }
  private staff(u: JwtUser) {
    if (isAgencyManager(u) || hasAnyRole(u, [UserRole.RECEPTIONIST, UserRole.FINANCE_OFFICER])) return;
    throw new ForbiddenException({ code: "INSURANCE_ROLE_REQUIRED", message: "Only the front desk, finance or a manager handle insurance" });
  }
  private manager(u: JwtUser) {
    if (isAgencyManager(u) || hasAnyRole(u, [UserRole.FINANCE_OFFICER])) return;
    throw new ForbiddenException({ code: "INSURANCE_MANAGER_REQUIRED", message: "Only finance or a manager change plans and work denials" });
  }
  private async payer(tenantId: string, payerCompanyId: string) {
    const p = await this.prisma.payerCompany.findFirst({ where: { id: payerCompanyId, tenantId }, select: { id: true, nameEn: true, nameAr: true, active: true } });
    if (!p) throw new NotFoundException({ code: "PAYER_NOT_FOUND", message: "Payer not found" });
    return p;
  }

  // ---------------------------------------------------------------- plan registry
  private planDto(p: { id: string; payerCompanyId: string; planRef: string; nameEn: string; nameAr: string; coverageBps: number; copayMinor: number | null; annualLimitMinor: number | null; preauthRequired: string[]; excludedServices: string[]; isDefault: boolean; active: boolean }) {
    return { id: p.id, payerCompanyId: p.payerCompanyId, planRef: p.planRef, nameEn: p.nameEn, nameAr: p.nameAr, coverageBps: p.coverageBps, copayMinor: p.copayMinor, annualLimitMinor: p.annualLimitMinor, preauthRequired: p.preauthRequired, excludedServices: p.excludedServices, isDefault: p.isDefault, active: p.active };
  }
  private enginePlan(p: { planRef: string; nameEn: string; coverageBps: number; copayMinor: number | null; annualLimitMinor: number | null; preauthRequired: string[]; excludedServices: string[] }): insuranceCore.Plan {
    return { planRef: p.planRef, name: p.nameEn, coverageBps: p.coverageBps, ...(p.copayMinor != null ? { copayMinor: p.copayMinor } : {}), ...(p.annualLimitMinor != null ? { annualLimitMinor: p.annualLimitMinor } : {}), preauthRequired: p.preauthRequired, excludedServices: p.excludedServices };
  }

  /** Every payer of the organisation with its plans; a payer without plans gets its default plan here (100% coverage, the payer-wide prices). */
  async registry(tenantId: string) {
    await this.gate(tenantId);
    const payers = await this.prisma.payerCompany.findMany({ where: { tenantId }, select: { id: true, nameEn: true, nameAr: true, active: true, _count: { select: { plans: true } } }, orderBy: { nameEn: "asc" } });
    const missing = payers.filter((p) => p._count.plans === 0);
    if (missing.length) {
      await this.prisma.payerPlan.createMany({ data: missing.map((p) => ({ tenantId, payerCompanyId: p.id, planRef: DEFAULT_PLAN, nameEn: "Default plan", nameAr: "الخطة الافتراضية", coverageBps: 10000, isDefault: true })), skipDuplicates: true });
    }
    const plans = await this.prisma.payerPlan.findMany({ where: { tenantId }, orderBy: [{ isDefault: "desc" }, { nameEn: "asc" }] });
    return { payers: payers.map((p) => ({ id: p.id, nameEn: p.nameEn, nameAr: p.nameAr, active: p.active, plans: plans.filter((x) => x.payerCompanyId === p.id).map((x) => this.planDto(x)) })) };
  }

  private async cleanPlan(tenantId: string, b: PlanInput, partial: boolean) {
    const out: Prisma.PayerPlanUncheckedUpdateInput = {};
    if (!partial || b.nameEn !== undefined) { const n = trimText(b.nameEn, 120); if (!n) throw new BadRequestException({ code: "PLAN_NAME_REQUIRED", message: "The plan needs a name" }); out.nameEn = n; }
    if (b.nameAr !== undefined) out.nameAr = trimText(b.nameAr, 120);
    if (!partial || b.coverageBps !== undefined) {
      if (!Number.isInteger(b.coverageBps) || b.coverageBps! < 0 || b.coverageBps! > 10000) throw new BadRequestException({ code: "PLAN_COVERAGE_INVALID", message: "Coverage is 0 to 10000 basis points (0% to 100%)" });
      out.coverageBps = b.coverageBps!;
    }
    for (const k of ["copayMinor", "annualLimitMinor"] as const) {
      if (b[k] === undefined) continue;
      if (b[k] !== null && (!Number.isInteger(b[k]) || b[k]! < 0)) throw new BadRequestException(`${k} must be a whole number of minor units`);
      out[k] = b[k];
    }
    for (const k of ["preauthRequired", "excludedServices"] as const) {
      if (b[k] === undefined) continue;
      const ids = [...new Set((b[k] ?? []).filter((x) => typeof x === "string"))];
      if (ids.length > 500) throw new BadRequestException(`${k}: at most 500 services`);
      if (ids.length && (await this.prisma.serviceCatalogItem.count({ where: { tenantId, id: { in: ids } } })) !== ids.length) throw new BadRequestException({ code: "SERVICE_NOT_FOUND", message: `${k}: a service is not in this organisation's catalogue` });
      out[k] = ids;
    }
    if (b.active !== undefined) out.active = Boolean(b.active);
    return out;
  }

  async createPlan(tenantId: string, user: JwtUser, payerCompanyId: string, b: PlanInput) {
    await this.gate(tenantId);
    this.manager(user);
    await this.payer(tenantId, payerCompanyId);
    const planRef = trimText(b.planRef, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!planRef || planRef === DEFAULT_PLAN) throw new BadRequestException({ code: "PLAN_REF_INVALID", message: "Give the plan a short code (letters, digits, - or _), not DEFAULT" });
    const data = await this.cleanPlan(tenantId, b, false);
    try {
      const p = await this.prisma.payerPlan.create({ data: { ...(data as Prisma.PayerPlanUncheckedCreateInput), tenantId, payerCompanyId, planRef } });
      await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "insurance.plan_created", resource: "PayerPlan", resourceId: p.id, metadata: { payerCompanyId, planRef } });
      return this.planDto(p);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new BadRequestException({ code: "PLAN_REF_TAKEN", message: "This payer already has a plan with that code" });
      throw e;
    }
  }

  async updatePlan(tenantId: string, user: JwtUser, planId: string, b: PlanInput) {
    await this.gate(tenantId);
    this.manager(user);
    const plan = await this.prisma.payerPlan.findFirst({ where: { id: planId, tenantId } });
    if (!plan) throw new NotFoundException("Plan not found");
    const data = await this.cleanPlan(tenantId, b, true);
    const p = await this.prisma.payerPlan.update({ where: { id: planId }, data });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "insurance.plan_updated", resource: "PayerPlan", resourceId: planId, metadata: { fields: Object.keys(data) } });
    return this.planDto(p);
  }

  async setPlanPrice(tenantId: string, user: JwtUser, planId: string, b: { catalogItemId: string; amountMinor: number; effectiveFrom: string; effectiveTo?: string | null }) {
    const { currency } = await this.gate(tenantId);
    this.manager(user);
    const plan = await this.prisma.payerPlan.findFirst({ where: { id: planId, tenantId }, select: { id: true } });
    if (!plan) throw new NotFoundException("Plan not found");
    if (!(await this.prisma.serviceCatalogItem.findFirst({ where: { id: b.catalogItemId, tenantId }, select: { id: true } }))) throw new BadRequestException({ code: "SERVICE_NOT_FOUND", message: "Service not in this organisation's catalogue" });
    if (!Number.isInteger(b.amountMinor) || b.amountMinor < 0) throw new BadRequestException("amountMinor must be a whole number of minor units");
    if (!DATE.test(b.effectiveFrom ?? "") || (b.effectiveTo && (!DATE.test(b.effectiveTo) || b.effectiveTo < b.effectiveFrom))) throw new BadRequestException("effectiveFrom/effectiveTo must be dates (YYYY-MM-DD), to on or after from");
    const row = await this.prisma.payerPlanServicePrice.create({ data: { tenantId, payerPlanId: planId, catalogItemId: b.catalogItemId, amountMinor: b.amountMinor, currency, effectiveFrom: new Date(`${b.effectiveFrom}T00:00:00Z`), effectiveTo: b.effectiveTo ? new Date(`${b.effectiveTo}T00:00:00Z`) : null, createdById: user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "insurance.plan_price_set", resource: "PayerPlan", resourceId: planId, metadata: { catalogItemId: b.catalogItemId, amountMinor: b.amountMinor } });
    return { id: row.id };
  }

  // ---------------------------------------------------------------- estimate by plan (read only)
  /** Plan price, else payer price (engines PayerRegistry); coverage = plan coverage, capped by the payer contract's copay and the latest usable answer. */
  async estimate(tenantId: string, b: { patientId: string; planId: string; catalogItemId: string; on?: string }) {
    const { currency } = await this.gate(tenantId);
    const plan = await this.prisma.payerPlan.findFirst({ where: { id: b.planId, tenantId } });
    if (!plan) throw new NotFoundException("Plan not found");
    if (!(await this.prisma.patient.findFirst({ where: { id: b.patientId, tenantId }, select: { id: true } }))) throw new NotFoundException("Patient not found");
    const on = b.on && DATE.test(b.on) ? b.on : day(new Date());
    const onDate = new Date(`${on}T00:00:00Z`);
    const [planPrices, payerPrices] = await Promise.all([
      this.prisma.payerPlanServicePrice.findMany({ where: { tenantId, payerPlanId: plan.id, catalogItemId: b.catalogItemId } }),
      this.prisma.contractServicePrice.findMany({ where: { tenantId, payerCompanyId: plan.payerCompanyId, catalogItemId: b.catalogItemId } }),
    ]);
    const reg = new insuranceCore.PayerRegistry();
    reg.addPayer({ orgRef: tenantId, payerRef: plan.payerCompanyId, name: "payer", mode: "MANUAL", currency, plans: [this.enginePlan(plan)], active: true });
    const entries = <T,>(rows: T[], f: (r: T) => insuranceCore.PriceEntry) => rows.map(f);
    if (payerPrices.length) reg.setPriceList({ orgRef: tenantId, payerRef: plan.payerCompanyId, currency, entries: entries(payerPrices, (r) => ({ serviceRef: r.catalogItemId, priceMinor: minor(r.amount), validFrom: day(r.effectiveFrom), ...(r.effectiveTo ? { validTo: day(r.effectiveTo) } : {}) })) });
    if (planPrices.length) reg.setPriceList({ orgRef: tenantId, payerRef: plan.payerCompanyId, planRef: plan.planRef, currency, entries: entries(planPrices, (r) => ({ serviceRef: r.catalogItemId, priceMinor: r.amountMinor, validFrom: day(r.effectiveFrom), ...(r.effectiveTo ? { validTo: day(r.effectiveTo) } : {}) })) });
    const price = reg.contractedPrice({ orgRef: tenantId, payerRef: plan.payerCompanyId, planRef: plan.planRef, serviceRef: b.catalogItemId, on });
    const preauthRequired = plan.preauthRequired.includes(b.catalogItemId);
    if (!price) return { on, contracted: false, reason: "NO_CONTRACTED_PRICE" as const, preauthRequired };
    let coverageBps = plan.coverageBps;
    if (price.source === "PAYER") {
      const row = payerPrices.filter((r) => r.effectiveFrom <= onDate && (!r.effectiveTo || r.effectiveTo >= onDate)).sort((x, y) => y.effectiveFrom.getTime() - x.effectiveFrom.getTime())[0];
      if (row) coverageBps = Math.min(coverageBps, Math.round((100 - Number(row.patientCopayPercent)) * 100));
    }
    const checks = await this.prisma.insuranceEligibilityCheck.findMany({ where: { tenantId, patientId: b.patientId, payerCompanyId: plan.payerCompanyId }, orderBy: { checkedAt: "desc" }, take: 10 });
    const usable = checks.map((c) => c.recordJson as unknown as insuranceCore.EligibilityRecord).find((e) => insuranceCore.eligibilityUsable(e, on));
    const excluded = plan.excludedServices.includes(b.catalogItemId);
    if (!usable) return { on, contracted: true, priceMinor: price.priceMinor, priceSource: price.source, currency: price.currency, eligibility: null, reason: "ELIGIBILITY_NOT_USABLE" as const, preauthRequired, share: { payerMinor: 0, patientMinor: price.priceMinor } };
    if (usable.coveragePercent != null) coverageBps = Math.min(coverageBps, usable.coveragePercent * 100);
    const limit = plan.annualLimitMinor != null ? await this.remainingLimit(tenantId, b.patientId, plan.payerCompanyId, plan.annualLimitMinor, on) : null;
    const share = insuranceCore.splitShare({ amountMinor: price.priceMinor, coverageBps: Math.max(0, coverageBps), copayMinor: usable.copayMinor ?? plan.copayMinor ?? 0, excluded, ...(limit ? { remainingLimitMinor: limit.remainingMinor } : {}) });
    return { on, contracted: true, priceMinor: price.priceMinor, priceSource: price.source, currency: price.currency, eligibility: { checkId: usable.checkId, status: usable.status, coveragePercent: usable.coveragePercent ?? null }, preauthRequired, ...(limit ? { annualLimit: limit } : {}), share };
  }

  /**
   * CM06 annual limit: the plan's yearly benefit less what this payer already approved for the patient in the calendar year of the service date
   * (accepted or paid claim lines; a resubmitted line counts once through its resubmission). Never below zero.
   */
  private async remainingLimit(tenantId: string, patientId: string, payerCompanyId: string, annualLimitMinor: number, on: string) {
    const year = on.slice(0, 4);
    const lines = await this.prisma.claimLine.findMany({
      where: { tenantId, patientId, status: { in: ["ACCEPTED", "PAID"] }, batch: { payerCompanyId }, createdAt: { gte: new Date(`${year}-01-01T00:00:00Z`), lt: new Date(`${Number(year) + 1}-01-01T00:00:00Z`) } },
      select: { amountApproved: true, amountPaid: true },
    });
    const usedMinor = lines.reduce((x, l) => x + minor(l.amountApproved ?? l.amountPaid ?? 0), 0);
    return { year, limitMinor: annualLimitMinor, usedMinor, remainingMinor: Math.max(0, annualLimitMinor - usedMinor) };
  }

  // ---------------------------------------------------------------- coverage at booking and check-in
  /** The patient's primary active card (CM04) and the latest usable answer for that payer on the date. Read only. */
  async coverage(tenantId: string, patientId: string, on?: string) {
    await this.gate(tenantId);
    if (!(await this.prisma.patient.findFirst({ where: { id: patientId, tenantId }, select: { id: true } }))) throw new NotFoundException("Patient not found");
    const date = on && DATE.test(on) ? on : day(new Date());
    const m = await this.prisma.patientInsuranceMembership.findFirst({ where: { tenantId, patientId, active: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], include: { payerCompany: { select: { nameEn: true, nameAr: true, active: true } } } });
    if (!m) return { on: date, state: "NO_INSURANCE" as const, membership: null, eligibility: null };
    const membership = { id: m.id, payerCompanyId: m.payerCompanyId, payerNameEn: m.payerCompany.nameEn, payerNameAr: m.payerCompany.nameAr, planRef: m.planRef, memberNumber: m.memberNumber, validFrom: m.validFrom ? day(m.validFrom) : null, validUntil: m.validUntil ? day(m.validUntil) : null };
    if ((membership.validUntil && date > membership.validUntil) || (membership.validFrom && date < membership.validFrom)) return { on: date, state: "CARD_NOT_VALID" as const, membership, eligibility: null };
    const checks = await this.prisma.insuranceEligibilityCheck.findMany({ where: { tenantId, patientId, payerCompanyId: m.payerCompanyId }, orderBy: { checkedAt: "desc" }, take: 10 });
    const records = checks.map((c) => c.recordJson as unknown as insuranceCore.EligibilityRecord);
    const usable = records.find((e) => insuranceCore.eligibilityUsable(e, date));
    const latest = records[0] ?? null;
    const pick = usable ?? latest;
    const eligibility = pick ? { checkId: pick.checkId, status: pick.status, coveragePercent: pick.coveragePercent ?? null, validUntil: pick.validUntil ?? null, checkedAt: pick.checkedAt, mode: pick.payer.mode, usable: Boolean(usable) } : null;
    const state = usable ? (usable.status === "PARTIAL" ? "PARTIAL" : "ELIGIBLE") : latest && latest.status === "NOT_ELIGIBLE" ? "NOT_ELIGIBLE" : "NEEDS_CHECK";
    return { on: date, state: state as "ELIGIBLE" | "PARTIAL" | "NOT_ELIGIBLE" | "NEEDS_CHECK", membership, eligibility };
  }

  /** Records an eligibility answer for the primary card: MANUAL (the payer's answer) or MOCK (deterministic, with the card's plan); REAL refused (S06 rules). */
  async checkCoverage(tenantId: string, user: JwtUser, patientId: string, b: { mode: string; manual?: { status: string; coveragePercent?: number; copayMinor?: number }; validUntil?: string }) {
    await this.gate(tenantId);
    this.staff(user);
    const m = await this.prisma.patientInsuranceMembership.findFirst({ where: { tenantId, patientId, active: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] });
    if (!m) throw new BadRequestException({ code: "NO_INSURANCE_CARD", message: "Add the patient's insurance card first" });
    const plan = m.planRef ? await this.prisma.payerPlan.findFirst({ where: { tenantId, payerCompanyId: m.payerCompanyId, planRef: m.planRef, active: true } }) : null;
    await this.s06.eligibilityRecord(tenantId, user, { patientId, payerCompanyId: m.payerCompanyId, mode: b.mode, memberRef: m.memberNumber, ...(b.validUntil ? { validUntil: b.validUntil } : {}), ...(b.manual ? { manual: b.manual } : {}) }, plan ? this.enginePlan(plan) : undefined);
    return this.coverage(tenantId, patientId);
  }

  // ---------------------------------------------------------------- denial work queue
  async denialQueue(tenantId: string, user: JwtUser, q: { status?: string; bucket?: string }) {
    await this.gate(tenantId);
    this.manager(user);
    const now = new Date();
    const lines = await this.prisma.claimLine.findMany({
      where: { tenantId, status: "REJECTED" },
      select: { id: true, externalRef: true, amountClaimed: true, rejectionReason: true, updatedAt: true, patientId: true, batch: { select: { payerCompanyId: true, currency: true, payerCompany: { select: { nameEn: true, nameAr: true } } } }, denialWork: true, _count: { select: { resubmissions: true } } },
      orderBy: { updatedAt: "asc" },
    });
    const items = lines.map((l) => {
      const a = ageing(l.updatedAt, now);
      const resubmitted = l._count.resubmissions > 0;
      return {
        claimLineId: l.id, externalRef: l.externalRef, patientId: l.patientId, payerCompanyId: l.batch.payerCompanyId, payerNameEn: l.batch.payerCompany.nameEn, payerNameAr: l.batch.payerCompany.nameAr,
        amountMinor: minor(l.amountClaimed), currency: l.batch.currency, payerReason: l.rejectionReason, deniedAt: l.updatedAt.toISOString(), ageDays: a.days, bucket: a.bucket,
        reasonCode: l.denialWork?.reasonCode ?? null, note: l.denialWork?.note ?? null, assignedToUserId: l.denialWork?.assignedToUserId ?? null,
        status: resubmitted ? "RESUBMITTED" : (l.denialWork?.status ?? "OPEN"),
      };
    });
    const filtered = items.filter((i) => (!q.status || i.status === q.status) && (!q.bucket || i.bucket === q.bucket));
    const buckets: Record<AgeingBucket, { count: number; amountMinor: number | null }> = { "0_30": { count: 0, amountMinor: 0 }, "31_60": { count: 0, amountMinor: 0 }, "61_90": { count: 0, amountMinor: 0 }, OVER_90: { count: 0, amountMinor: 0 } };
    const open = items.filter((i) => i.status === "OPEN" || i.status === "IN_PROGRESS" || i.status === "APPEALED");
    // The age chips are money totals: with claims in several currencies there is no total, only counts.
    for (const b of Object.keys(buckets) as AgeingBucket[]) {
      const of = open.filter((i) => i.bucket === b);
      buckets[b] = { count: of.length, amountMinor: singleCurrencyTotal(open, (i) => (i.bucket === b ? i.amountMinor : 0)) };
    }
    return { reasons: DENIAL_REASONS, items: filtered, openByAge: buckets, uncoded: items.filter((i) => !i.reasonCode && i.status !== "RESUBMITTED").length };
  }

  async workDenial(tenantId: string, user: JwtUser, claimLineId: string, b: { reasonCode?: string | null; status?: string; note?: string | null; assignedToUserId?: string | null }) {
    await this.gate(tenantId);
    this.manager(user);
    const line = await this.prisma.claimLine.findFirst({ where: { id: claimLineId, tenantId }, select: { id: true, status: true } });
    if (!line) throw new NotFoundException("Claim line not found");
    if (line.status !== "REJECTED") throw new BadRequestException({ code: "NOT_A_DENIAL", message: "Only a rejected claim line is a denial" });
    const data: { reasonCode?: string | null; status?: string; note?: string | null; assignedToUserId?: string | null } = {};
    if (b.reasonCode !== undefined) {
      if (b.reasonCode !== null && !DENIAL_CODES.includes(b.reasonCode)) throw new BadRequestException({ code: "DENIAL_CODE_INVALID", message: `reasonCode must be one of ${DENIAL_CODES.join(", ")}` });
      data.reasonCode = b.reasonCode;
    }
    if (b.status !== undefined) {
      if (!(DENIAL_WORK_STATUSES as readonly string[]).includes(b.status)) throw new BadRequestException({ code: "DENIAL_STATUS_INVALID", message: `status must be one of ${DENIAL_WORK_STATUSES.join(", ")}` });
      data.status = b.status;
    }
    if (b.note !== undefined) data.note = b.note === null ? null : trimText(b.note, 1000) || null;
    if (b.assignedToUserId !== undefined) {
      if (b.assignedToUserId !== null && !(await this.prisma.user.findFirst({ where: { id: b.assignedToUserId, tenantId, deletedAt: null }, select: { id: true } }))) throw new BadRequestException({ code: "USER_NOT_FOUND", message: "Assignee not found" });
      data.assignedToUserId = b.assignedToUserId;
    }
    if ((data.status === "WRITTEN_OFF" || data.status === "CLOSED") && !(data.reasonCode ?? (await this.prisma.claimDenialWork.findUnique({ where: { claimLineId }, select: { reasonCode: true } }))?.reasonCode)) {
      throw new BadRequestException({ code: "DENIAL_CODE_REQUIRED", message: "Code the denial reason before closing or writing it off" });
    }
    await this.prisma.claimDenialWork.upsert({ where: { claimLineId }, create: { tenantId, claimLineId, ...data, updatedByUserId: user.userId }, update: { ...data, updatedByUserId: user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "insurance.denial_worked", resource: "ClaimLine", resourceId: claimLineId, metadata: { fields: Object.keys(data), ...(data.status ? { status: data.status } : {}), ...(data.reasonCode ? { reasonCode: data.reasonCode } : {}) } });
    return { ok: true };
  }
}
