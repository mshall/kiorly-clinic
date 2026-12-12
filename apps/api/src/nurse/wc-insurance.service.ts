import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { insuranceCore } from "@kiorly/engines";
import { Prisma, UserRole } from "@prisma/client";
import { DateTime } from "luxon";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { FeatureFlagsService, requireFeature } from "../feature-flags/feature-flags-public";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { PrismaService } from "../prisma/prisma.service";
import { isAgencyManager, trimText } from "./wc-nurse-scope";
import { emitVerticalEvent, VERTICAL_EVENT } from "../common/vertical-events";

export const INSURANCE_FLAG = "clinic.insurance_claims";
type Mode = "MANUAL" | "MOCK";
const minor = (d: Prisma.Decimal | number | string) => Math.round(Number(d) * 100);
const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * FC-WC S06 for every clinic (contracts 1.62.0 `clinic.insurance_claims`), on the engines insurance core and the clinic's existing payer register
 * (`clinic.payers_tpa`: payers, contracted prices, claim batches, remittances stay exactly as they are). New here:
 *  - eligibility answers per patient and payer: MANUAL (the answer the payer gave staff) or MOCK (deterministic, never in production); REAL is refused;
 *  - a pre-authorisation workflow in its own table (the engine's states; moves serialised per request);
 *  - a patient-share estimate from the contracted price and the latest usable eligibility answer (read only);
 *  - a denial and short-payment report over the existing claim lines (read only).
 * Nurse-edition organisations are not in scope (their insurance row is not part of FC-WC).
 */
@Injectable()
export class WcInsuranceService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, @Optional() private readonly flags?: FeatureFlagsService, @Optional() private readonly outbox?: OutboxEventService) {}

  private async gate(tenantId: string) {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { edition: true, baseCurrency: true } });
    if (!t) throw new NotFoundException("Organisation not found");
    if (t.edition === "NURSE") throw new ForbiddenException({ code: "VERTICAL_SCOPE_REQUIRED", message: "Insurance claims are not part of the Nurse edition" });
    if (this.flags) await requireFeature(this.flags, tenantId, INSURANCE_FLAG);
    return { currency: t.baseCurrency || "EGP" };
  }
  private staff(u: JwtUser) {
    if (isAgencyManager(u) || hasAnyRole(u, [UserRole.RECEPTIONIST, UserRole.FINANCE_OFFICER])) return;
    throw new ForbiddenException({ code: "INSURANCE_ROLE_REQUIRED", message: "Only the front desk, finance or a manager handle insurance" });
  }
  private mode(m: unknown): Mode {
    if (m === "REAL") throw new ConflictException({ code: "REAL_PAYER_DISABLED", message: "Live payer connections are off: record the payer's answer (MANUAL)" });
    if (m !== "MANUAL" && m !== "MOCK") throw new BadRequestException("mode must be MANUAL or MOCK");
    if (m === "MOCK" && process.env.NODE_ENV === "production") throw new ConflictException({ code: "MOCK_PAYER_DISABLED", message: "The mock payer is for testing only" });
    insuranceCore.assertPayerMode(m);
    return m;
  }
  private async payer(tenantId: string, payerCompanyId: string) {
    const p = await this.prisma.payerCompany.findFirst({ where: { id: payerCompanyId, tenantId, active: true }, select: { id: true, nameEn: true } });
    if (!p) throw new NotFoundException({ code: "PAYER_NOT_FOUND", message: "Payer not found" });
    return p;
  }
  private async patient(tenantId: string, patientId: string) {
    const p = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId }, select: { id: true } });
    if (!p) throw new NotFoundException("Patient not found");
  }

  // ---------------------------------------------------------------- eligibility
  /** `plan` (CM06): the card's plan, used by the MOCK answer for its coverage; omitted, the answer is exactly as before. */
  async eligibilityRecord(tenantId: string, user: JwtUser, b: { patientId: string; payerCompanyId: string; mode: string; memberRef?: string; validUntil?: string; manual?: { status: string; coveragePercent?: number; copayMinor?: number } }, plan?: insuranceCore.Plan) {
    const { currency } = await this.gate(tenantId);
    this.staff(user);
    const mode = this.mode(b.mode);
    await this.patient(tenantId, b.patientId);
    await this.payer(tenantId, b.payerCompanyId);
    const memberRef = trimText(b.memberRef, 64) || undefined;
    if (mode === "MOCK" && !memberRef) throw new BadRequestException("memberRef is required for the mock payer");
    if (b.validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(b.validUntil)) throw new BadRequestException("validUntil must be YYYY-MM-DD");
    if (mode === "MANUAL") {
      const m = b.manual;
      if (!m || !insuranceCore.ELIGIBILITY_STATUSES.includes(m.status as insuranceCore.EligibilityStatus)) throw new BadRequestException({ code: "PAYER_ANSWER_REQUIRED", message: "Record the payer's answer (status)" });
      if (m.coveragePercent != null && (!Number.isInteger(m.coveragePercent) || m.coveragePercent < 0 || m.coveragePercent > 100)) throw new BadRequestException("coveragePercent must be 0-100");
      if (m.copayMinor != null && (!Number.isInteger(m.copayMinor) || m.copayMinor < 0)) throw new BadRequestException("copayMinor must be a whole number of minor units");
    }
    const id = `elg_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    let rec: insuranceCore.EligibilityRecord;
    try {
      rec = insuranceCore.recordEligibility({
        checkId: id, product: "CLINIC", orgRef: tenantId, patientRef: b.patientId, payer: { payerRef: b.payerCompanyId, mode, ...(memberRef ? { memberRef } : {}) }, currency, checkedAt: new Date().toISOString(),
        ...(b.validUntil ? { validUntil: b.validUntil } : {}),
        ...(plan ? { plan } : {}),
        ...(mode === "MANUAL" ? { manual: { status: b.manual!.status as insuranceCore.EligibilityStatus, ...(b.manual!.coveragePercent != null ? { coveragePercent: b.manual!.coveragePercent } : {}), ...(b.manual!.copayMinor != null ? { copayMinor: b.manual!.copayMinor } : {}) } } : {}),
      });
    } catch (e) {
      if (e instanceof insuranceCore.InsuranceError) throw new BadRequestException({ code: e.code, message: e.message });
      throw e;
    }
    await this.prisma.insuranceEligibilityCheck.create({ data: { id, tenantId, patientId: b.patientId, payerCompanyId: b.payerCompanyId, mode, status: rec.status, coveragePercent: rec.coveragePercent ?? null, copayMinor: rec.copayMinor ?? null, currency, validUntil: rec.validUntil ? new Date(rec.validUntil) : null, recordJson: rec as unknown as Prisma.InputJsonValue, checkedById: user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "insurance.eligibility_recorded", resource: "InsuranceEligibilityCheck", resourceId: id, metadata: { mode, status: rec.status } });
    return rec;
  }

  async eligibilityList(tenantId: string, patientId: string) {
    await this.gate(tenantId);
    const rows = await this.prisma.insuranceEligibilityCheck.findMany({ where: { tenantId, patientId }, orderBy: { checkedAt: "desc" }, take: 50 });
    const today = day(new Date());
    return { items: rows.map((r) => ({ ...(r.recordJson as unknown as insuranceCore.EligibilityRecord), usableToday: insuranceCore.eligibilityUsable(r.recordJson as unknown as insuranceCore.EligibilityRecord, today) })) };
  }

  // ---------------------------------------------------------------- estimate (read only)
  /** Payer and patient share for one catalogue service with the payer's contracted price on a date and the latest usable eligibility answer. */
  async estimate(tenantId: string, b: { patientId: string; payerCompanyId: string; catalogItemId: string; on?: string }) {
    const { currency } = await this.gate(tenantId);
    await this.patient(tenantId, b.patientId);
    await this.payer(tenantId, b.payerCompanyId);
    const on = b.on && /^\d{4}-\d{2}-\d{2}$/.test(b.on) ? b.on : day(new Date());
    const onDate = new Date(`${on}T00:00:00Z`);
    const price = await this.prisma.contractServicePrice.findFirst({ where: { tenantId, payerCompanyId: b.payerCompanyId, catalogItemId: b.catalogItemId, effectiveFrom: { lte: onDate }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: onDate } }] }, orderBy: { effectiveFrom: "desc" } });
    if (!price) return { on, contracted: false, reason: "NO_CONTRACTED_PRICE" as const };
    const checks = await this.prisma.insuranceEligibilityCheck.findMany({ where: { tenantId, patientId: b.patientId, payerCompanyId: b.payerCompanyId }, orderBy: { checkedAt: "desc" }, take: 10 });
    const usable = checks.map((c) => c.recordJson as unknown as insuranceCore.EligibilityRecord).find((e) => insuranceCore.eligibilityUsable(e, on));
    const amountMinor = minor(price.amount);
    if (!usable) return { on, contracted: true, priceMinor: amountMinor, currency: price.currency || currency, eligibility: null, reason: "ELIGIBILITY_NOT_USABLE" as const, share: { payerMinor: 0, patientMinor: amountMinor } };
    // the contract's patient copay percent applies on top of the payer's coverage answer: coverage = min(answer, 100 - contract copay)
    const coverage = Math.min(usable.coveragePercent ?? 100, 100 - Number(price.patientCopayPercent));
    const share = insuranceCore.splitShare({ amountMinor, coverageBps: Math.max(0, Math.round(coverage * 100)), copayMinor: usable.copayMinor ?? 0 });
    return { on, contracted: true, priceMinor: amountMinor, currency: price.currency || currency, eligibility: { checkId: usable.checkId, status: usable.status, coveragePercent: usable.coveragePercent ?? null }, share };
  }

  // ---------------------------------------------------------------- pre-authorisation
  async preauthCreate(tenantId: string, user: JwtUser, b: { patientId: string; payerCompanyId: string; mode: string; memberRef?: string; items: { catalogItemId: string; quantity: number; amountMinor: number }[]; idempotencyKey: string }) {
    const { currency } = await this.gate(tenantId);
    this.staff(user);
    const mode = this.mode(b.mode);
    const key = trimText(b.idempotencyKey, 80);
    if (!key) throw new BadRequestException("idempotencyKey is required");
    const prior = await this.prisma.insurancePreauthorisation.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: key } } });
    if (prior) return { ...(prior.recordJson as unknown as insuranceCore.Preauthorisation), replayed: true };
    await this.patient(tenantId, b.patientId);
    await this.payer(tenantId, b.payerCompanyId);
    if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 30) throw new BadRequestException("1-30 items");
    const ids = [...new Set(b.items.map((i) => i.catalogItemId))];
    const found = await this.prisma.serviceCatalogItem.count({ where: { tenantId, id: { in: ids } } });
    if (found !== ids.length) throw new NotFoundException({ code: "SERVICE_NOT_FOUND", message: "A service is not in the clinic's catalogue" });
    for (const i of b.items) if (!Number.isInteger(i.quantity) || i.quantity < 1 || !Number.isInteger(i.amountMinor) || i.amountMinor < 0) throw new BadRequestException("quantity >= 1 and amountMinor >= 0, whole numbers");
    const id = `pa_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const memberRef = trimText(b.memberRef, 64) || undefined;
    const p = insuranceCore.newPreauth({ preauthId: id, product: "CLINIC", orgRef: tenantId, patientRef: b.patientId, payer: { payerRef: b.payerCompanyId, mode, ...(memberRef ? { memberRef } : {}) }, items: b.items.map((i) => ({ serviceRef: i.catalogItemId, quantity: i.quantity, amountMinor: i.amountMinor })), currency, updatedAt: new Date().toISOString() });
    const total = p.items.reduce((s, i) => s + i.amountMinor, 0);
    try {
      await this.prisma.insurancePreauthorisation.create({ data: { id, tenantId, patientId: b.patientId, payerCompanyId: b.payerCompanyId, mode, status: p.status, currency, totalMinor: total, recordJson: p as unknown as Prisma.InputJsonValue, idempotencyKey: key, createdById: user.userId } });
    } catch (e) {
      if ((e as { code?: string })?.code === "P2002") {
        const again = await this.prisma.insurancePreauthorisation.findUniqueOrThrow({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: key } } });
        return { ...(again.recordJson as unknown as insuranceCore.Preauthorisation), replayed: true };
      }
      throw e;
    }
    await emitVerticalEvent({ prisma: this.prisma, flags: this.flags, outbox: this.outbox }, { tenantId, type: VERTICAL_EVENT.INSURANCE_CLAIM_STATE_CHANGED, aggregateId: id, data: insuranceCore.claimStateChangedData("PREAUTHORISATION", p) });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "insurance.preauth_created", resource: "InsurancePreauthorisation", resourceId: id, metadata: { mode, items: p.items.length } });
    return { ...p, replayed: false };
  }

  /** Moves a pre-authorisation through the engine's states (one move at a time per request); approval amounts per item never exceed the requested amount. */
  async preauthMove(tenantId: string, user: JwtUser, id: string, b: { to: string; payerReference?: string; approvedMinor?: number[]; validUntil?: string }) {
    await this.gate(tenantId);
    this.staff(user);
    if (!insuranceCore.PREAUTH_STATUSES.includes(b.to as insuranceCore.PreauthStatus)) throw new BadRequestException("Unknown status");
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM "InsurancePreauthorisation" WHERE id = ${id} FOR UPDATE`;
      const row = await tx.insurancePreauthorisation.findFirst({ where: { id, tenantId } });
      if (!row) throw new NotFoundException("Pre-authorisation not found");
      let p = row.recordJson as unknown as insuranceCore.Preauthorisation;
      if (b.approvedMinor && (b.approvedMinor.length !== p.items.length || b.approvedMinor.some((a, i) => !Number.isInteger(a) || a < 0 || a > p.items[i]!.amountMinor))) throw new BadRequestException({ code: "APPROVAL_ABOVE_REQUEST", message: "One approved amount per item, between 0 and the requested amount" });
      try {
        p = insuranceCore.movePreauth(p, b.to as insuranceCore.PreauthStatus, new Date().toISOString(), { byRef: user.userId, ...(b.payerReference ? { payerReference: trimText(b.payerReference, 80) } : {}), ...(b.approvedMinor ? { approvedMinor: b.approvedMinor } : {}), ...(b.validUntil ? { validUntil: b.validUntil } : {}) });
      } catch (e) {
        if (e instanceof insuranceCore.InsuranceError) throw new ConflictException({ code: e.code, message: e.message });
        throw e;
      }
      const approved = p.items.some((i) => i.approvedMinor != null) ? p.items.reduce((s, i) => s + (i.approvedMinor ?? 0), 0) : null;
      await tx.insurancePreauthorisation.update({ where: { id }, data: { status: p.status, payerReference: p.payerReference ?? null, validUntil: p.validUntil ? new Date(p.validUntil) : null, approvedMinor: approved, recordJson: p as unknown as Prisma.InputJsonValue } });
      if (p.status !== "EXPIRED") await emitVerticalEvent({ prisma: this.prisma, flags: this.flags, outbox: this.outbox }, { tenantId, type: VERTICAL_EVENT.INSURANCE_CLAIM_STATE_CHANGED, aggregateId: id, data: insuranceCore.claimStateChangedData("PREAUTHORISATION", p) }, tx);
      await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "insurance.preauth_moved", resource: "InsurancePreauthorisation", resourceId: id, metadata: { to: p.status } });
      return p;
    });
  }

  async preauthList(tenantId: string, patientId?: string) {
    await this.gate(tenantId);
    const rows = await this.prisma.insurancePreauthorisation.findMany({ where: { tenantId, ...(patientId ? { patientId } : {}) }, orderBy: { createdAt: "desc" }, take: 100 });
    return { items: rows.map((r) => r.recordJson as unknown as insuranceCore.Preauthorisation) };
  }

  // ---------------------------------------------------------------- denials (read only over the existing claim lines)
  async denials(tenantId: string, q: { from?: string; to?: string }) {
    const { currency } = await this.gate(tenantId);
    const to = q.to ? DateTime.fromISO(q.to, { zone: "utc" }) : DateTime.utc();
    const from = q.from ? DateTime.fromISO(q.from, { zone: "utc" }) : to.minus({ days: 90 });
    if (!from.isValid || !to.isValid || to < from || to.diff(from, "days").days > 366) throw new BadRequestException("from/to must be dates at most a year apart");
    const lines = await this.prisma.claimLine.findMany({ where: { tenantId, status: { not: "PENDING" }, createdAt: { gte: from.toJSDate(), lte: to.endOf("day").toJSDate() }, batch: { currency } }, select: { id: true, patientId: true, amountClaimed: true, amountApproved: true, amountPaid: true, status: true, rejectionReason: true, batch: { select: { payerCompanyId: true } } } });
    const asClaims: insuranceCore.InsuranceClaim[] = lines.map((l) => {
      const total = minor(l.amountClaimed);
      const status: insuranceCore.ClaimStatus = l.status === "REJECTED" ? "REJECTED" : l.status === "PAID" ? "PAID" : l.status === "ACCEPTED" ? (l.amountApproved != null && minor(l.amountApproved) < total ? "PARTIALLY_APPROVED" : "APPROVED") : l.status === "RESUBMITTED" ? "CANCELLED" : "SUBMITTED";
      return { claimId: l.id, product: "CLINIC", orgRef: tenantId, patientRef: l.patientId, payer: { payerRef: l.batch.payerCompanyId, mode: "MANUAL" }, items: [{ serviceRef: "line", quantity: 1, amountMinor: total, ...(l.amountApproved != null ? { approvedMinor: minor(l.amountApproved) } : {}) }], currency, totalMinor: total, ...(l.amountApproved != null ? { approvedMinor: minor(l.amountApproved) } : {}), ...(l.amountPaid != null ? { paidMinor: minor(l.amountPaid) } : {}), status, ...(l.status === "REJECTED" ? { rejectionCode: trimText(l.rejectionReason, 40) || "UNSPECIFIED" } : {}), history: [], updatedAt: new Date().toISOString() };
    });
    return { from: from.toISODate(), to: to.toISODate(), lines: lines.length, ...insuranceCore.denialSummary(asClaims, currency) };
  }
}
