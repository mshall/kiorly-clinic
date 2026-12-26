import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { FeatureFlagsService, flagOn } from "../feature-flags/feature-flags-public";
import {
  AcquisitionOrigin,
  CommissionChargeStatus,
  CommissionDecisionKind,
  CommissionDisputeReason,
  CreditReason,
  Prisma,
  type KiorlyCommissionCharge,
} from "@prisma/client";
import { recordLinkAttended } from "../growth/provider-links/link-attended";
import type { JwtUser } from "../auth/jwt-user";
import { parsePageParams } from "../common/pagination";
import { reasonForFeeReturn } from "../credits/credit-categories";
import { CreditWalletService } from "../credits/credit-wallet.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { loadSponsoredBasis } from "../promotions/promotion-basis";
import { PrismaService } from "../prisma/prisma.service";
import { effectiveProfession } from "../scope-of-practice/scope-of-practice.service";
import { COMMISSION_ADJUSTED, COMMISSION_CHARGE_CREATED, COMMISSION_CHARGE_REVERSED, COMMISSION_CHARGE_STATUS_CHANGED } from "./commission-charge-topics";
import {
  DECISION_REASON,
  commissionPolicyVersion,
  decideCommissionGate,
  resolveCommissionHandling,
  writeCommissionDecision,
  type DecisionRowInput,
} from "./commission-decision";
import { isActiveCommissionChargeStatus } from "./commission-charge-status";
import { buildCommercialEvidence, detectAttributionConflict } from "./commercial-evidence";
import { integrationRuleFor, resolveCommercialPolicy, verifyAgreement, type ConnectConsentFacts } from "./commercial-policy";
import { MarketplaceCommissionService } from "./kiorly-commission.service";
import { resolveDisputeDeadlineDays } from "./kiorly-commission-config";
import { disputeWindowDaysWith } from "./commission-rate-params";
import { rateParamsOf } from "./commission-rate-view";
import { commissionTenderKind, tenderKindName, type TenderKind } from "./commission-tender";
import { commissionAmountMinor, effectiveRateAt, specForTender, type RateHistoryRow } from "./commission-rate-view";
import { carePlanSequenceOf } from "../nurse/nursing-owner-reads.contract";

const AUTO_CONFIRM_MS = 24 * 60 * 60 * 1000;

type Tx = Prisma.TransactionClient;
type EvidenceRate = { source: string | null; rateId: string | null; version: number | null; treatment: string | null };
type EvidenceCtx = {
  origin: AcquisitionOrigin | null;
  bookingSource: DecisionRowInput["bookingSource"];
  attributionJson: unknown;
  attributionDecisionId: string | null;
  conflicting: boolean;
  agreement: ReturnType<typeof verifyAgreement>;
  integrationRule: ReturnType<typeof integrationRuleFor>;
  jurisdiction: string | null;
  rate: EvidenceRate | null;
  calculationBaseMinor: number | null;
};

export type BilledReversalCreditIntent = {
  tenantId: string;
  amount: Prisma.Decimal;
  chargeId: string;
  appointmentId: string;
  reason: string;
};

export type MarketplaceCommissionChargeView = {
  id: string;
  appointmentId: string;
  attendedAt: string;
  confirmedAt: string | null;
  disputeDeadline: string;
  amount: string;
  currency: string;
  status: CommissionChargeStatus;
  clinicianName: string;
  patientInitials: string;
  reversalReason: string | null;
  canDispute: boolean;
  dispute?: {
    id: string;
    reason: string;
    status: string;
    note: string | null;
    resolution: string | null;
    createdAt: string;
    resolvedAt: string | null;
  } | null;
};

@Injectable()
export class CommissionChargeService {
  private readonly log = new Logger(CommissionChargeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly kiorlyRates: MarketplaceCommissionService,
    private readonly outbox: OutboxEventService,
    private readonly creditWallet: CreditWalletService,
    @Optional() private readonly flags?: FeatureFlagsService,
  ) {}

  /** `opts.policyTag` (attribution correction only) names a NEW policy version `<policy>+<tag>` so a re-calculation appends its own decision and evidence instead of reusing the first outcome. */
  async onCheckIn(tx: Tx, tenantId: string, appointmentId: string, attendedAt: Date, opts?: { policyTag?: string }): Promise<void> {
    const apt = await tx.appointment.findFirst({
      where: { id: appointmentId, tenantId },
      select: {
        id: true,
        tenantId: true,
        clinicId: true,
        patientId: true,
        clinicianId: true,
        feeAmount: true,
        bookingSource: true,
        isNewPatientAtBooking: true,
        acquisitionOrigin: true,
        attributionJson: true,
        acquisitionDecisionRef: true,
        serviceLocation: true,
        patient: { select: { isSample: true } },
        clinic: { select: { defaultCurrency: true, tenant: { select: { marketId: true, providerSettings: true, market: { select: { id: true, code: true, featureDefaults: true } } } } } },
        clinician: { select: { profession: true, role: true, additionalRoles: true, employee: { select: { clinicalSpecialty: true } } } },
      },
    });
    if (!apt || apt.patient.isSample) return;
    // GRW-P1-D1: the first attended visit of a booking made through a provider link counts on that link (counters only; independent of commission).
    await recordLinkAttended(tx, apt, attendedAt);
    // BR55: only the FIRST attended visit is commissionable. A care-plan follow-up (sequence > 1) never is, whatever its booking source.
    const planSequence = await carePlanSequenceOf(tx, appointmentId);
    const followUpVisit = planSequence !== null && planSequence > 1;
    // clinic.commission_settlement OFF: new commission charges stop; already-CONFIRMED charges still settle.
    if (!(await flagOn(this.flags, tenantId, "clinic.commission_settlement"))) return;

    const marketId = apt.clinic.tenant.marketId;
    const currency =
      apt.clinic.defaultCurrency?.trim() ||
      (await tx.tenant.findUnique({ where: { id: tenantId }, select: { baseCurrency: true } }))?.baseCurrency ||
      "EGP";
    const origin = apt.acquisitionOrigin ?? AcquisitionOrigin.UNATTRIBUTED;
    const isNew = Boolean(apt.isNewPatientAtBooking);
    const rows = marketId ? await tx.kiorlyCommissionRate.findMany({ where: { marketId } }) : [];
    const policyVersion = `${commissionPolicyVersion(rows, attendedAt)}${opts?.policyTag ? `+${opts.policyTag}` : ""}`;
    // GRW-P2-S: a sponsored booking names the basis the fee is computed on (default: the fee before the sponsored discount, so the amount is unchanged); other bookings get no new field
    const sponsoredBasis = await loadSponsoredBasis(tx, tenantId, apt.id, apt.feeAmount);
    const base = { tenantId, clinicId: apt.clinicId, appointmentId: apt.id, policyVersion, origin, bookingSource: apt.bookingSource, isNewPatient: isNew, followUpVisit, currency, ...sponsoredBasis };

    // GRW-P1-D2: one append-only explanation per appointment and policy version, for BOTH outcomes ("why was I charged" / "why was I not").
    // D-AP Option B / D-AQ Option A: eligibility needs a VERIFIED marketplace attribution (or an explicit contractual rule) and an applicable accepted agreement.
    const policy = resolveCommercialPolicy(apt.clinic.tenant.market?.featureDefaults);
    const integrationRule = integrationRuleFor(policy, tenantId, attendedAt);
    const agreement = verifyAgreement({ consent: this.consentOf(apt.clinic.tenant.providerSettings), tenantId, policy, at: attendedAt });
    const conflicting = detectAttributionConflict(origin, apt.attributionJson);
    const gate = decideCommissionGate({
      origin,
      bookingSource: apt.bookingSource,
      isNewPatient: isNew,
      followUpVisit,
      agreementStatus: agreement.status,
      integrationRuleApplies: integrationRule != null,
      conflictingEvidence: conflicting,
    });
    const evidenceCtx = { origin: apt.acquisitionOrigin, bookingSource: apt.bookingSource, attributionJson: apt.attributionJson, attributionDecisionId: apt.acquisitionDecisionRef, conflicting, agreement, integrationRule, jurisdiction: apt.clinic.tenant.market?.code ?? null, rate: null as EvidenceRate | null, calculationBaseMinor: null as number | null };
    if (gate.decision === "NO_CHARGE") {
      await this.writeDecision(tx, { ...base, decision: CommissionDecisionKind.NO_CHARGE, reasonCodes: gate.reasonCodes }, evidenceCtx);
      return;
    }
    if (!marketId) {
      await this.writeDecision(tx, { ...base, decision: CommissionDecisionKind.NO_CHARGE, reasonCodes: [DECISION_REASON.NO_MARKET] }, evidenceCtx);
      return;
    }

    const specialty = apt.clinician.employee?.clinicalSpecialty ?? null;
    const visitFee = sponsoredBasis.feeBasisMinor !== undefined ? sponsoredBasis.feeBasisMinor / 100 : Number(apt.feeAmount);
    // BR56: the home surcharge is a separate field (Appointment.homeSurchargeAmount) and is never part of visitFee (S) or the commission base (C).
    const profession = effectiveProfession(apt.clinician);
    // COM-2: the rate Kiorly reported for THIS organisation (default for clinics, or the organisation's own rate, effective-dated) prices the charge; without one the Clinic's market rate table applies as before.
    // Nothing is invented: no Kiorly rate and no market row = no charge (NO_RATE_CONFIGURED).
    const orgRate = await this.kiorlyOrgRateAt(tx, tenantId, attendedAt);
    const marketRate = this.kiorlyRates.resolveForBooking(rows, specialty, visitFee, attendedAt, { profession, serviceLocation: apt.serviceLocation });
    // LG-COM-20: the treatment of the visit's tender kind (ONLINE, CASH, CASH_TRANSFER) from the same rate policy row; a kind with no setting, or a tender not reported, takes the base rate, so nothing changes until Kiorly sets it
    const tenderNow = await this.tenderKindOf(tx, tenantId, appointmentId);
    const forTender = orgRate ? specForTender(orgRate.spec!, tenderKindName(tenderNow ?? {})) : null;
    const resolved: { commissionAmount: number; rate: { id: string } | null; source: string | null; version: number | null; treatment: string | null } = orgRate
      ? { commissionAmount: commissionAmountMinor(Math.round(visitFee * 100), forTender!.spec) / 100, rate: null, source: orgRate.source === "OVERRIDE" ? "KIORLY_OVERRIDE" : "KIORLY_DEFAULT", version: orgRate.version, treatment: forTender!.treatment }
      : { commissionAmount: marketRate.commissionAmount, rate: marketRate.rate, source: marketRate.rate ? "MARKET_ROW" : null, version: null, treatment: null };
    const tenderData = tenderNow ? { tender: tenderNow.tender, tenderMethod: tenderNow.tenderMethod, tenderDetail: tenderNow.tenderDetail } : {};
    if (!orgRate && !resolved.rate) {
      await this.writeDecision(tx, { ...base, decision: CommissionDecisionKind.NO_CHARGE, reasonCodes: [DECISION_REASON.NO_RATE_CONFIGURED] }, evidenceCtx);
      return;
    }
    const amount = new Prisma.Decimal(resolved.commissionAmount.toFixed(2));
    // a Kiorly rate change is a new policy version: the decision of an earlier version stays as it was written (append-only), the new one explains the new price
    const priced = orgRate ? { ...base, policyVersion: `${base.policyVersion}+${resolved.source}:v${resolved.version}` } : base;
    evidenceCtx.rate = { source: resolved.source, rateId: resolved.rate?.id ?? null, version: resolved.version, treatment: resolved.treatment };
    evidenceCtx.calculationBaseMinor = Math.round(visitFee * 100);
    const written = await this.writeDecision(tx, {
      ...priced,
      decision: CommissionDecisionKind.CHARGE,
      reasonCodes: gate.reasonCodes,
      rateId: resolved.rate?.id ?? null,
      rateSource: orgRate ? resolved.source : null,
      amount: amount.toFixed(2),
      extra: { visitFee: visitFee.toFixed(2), ...(resolved.source ? { rateSource: resolved.source, ...(resolved.version != null ? { rateVersion: resolved.version } : {}) } : {}), ...(resolved.treatment ? { rateTreatment: resolved.treatment, tenderKind: tenderKindName(tenderNow ?? {}) } : {}) },
    }, evidenceCtx);

    // COM-3: the dispute window Kiorly set on the organisation's rate (days) replaces the market-pack / built-in 30 when present
    const disputeDays = disputeWindowDaysWith(resolveDisputeDeadlineDays(apt.clinic.tenant.market?.featureDefaults), rateParamsOf(orgRate?.spec));
    const disputeDeadline = new Date(attendedAt);
    disputeDeadline.setDate(disputeDeadline.getDate() + disputeDays);

    const existing = await tx.kiorlyCommissionCharge.findUnique({ where: { appointmentId } });
    if (existing) {
      if (isActiveCommissionChargeStatus(existing.status)) return;
      if (existing.status === CommissionChargeStatus.REVERSED || existing.status === CommissionChargeStatus.WAIVED) {
        const charge = await tx.kiorlyCommissionCharge.update({
          where: { id: existing.id },
          data: {
            status: CommissionChargeStatus.PENDING,
            attendedAt,
            confirmedAt: null,
            disputeDeadline,
            rateId: resolved.rate?.id ?? null,
            rateSource: resolved.source,
            rateVersion: resolved.version,
            rateTreatment: resolved.treatment,
            ...tenderData,
            amount,
            currency,
            reversalReason: null,
            commercialEvidenceId: written.evidenceId,
          },
        });
        await this.auditCharge(tx, tenantId, "kiorly.commission_charge.reactivated", charge);
        await this.outbox.enqueue(
          tenantId,
          COMMISSION_CHARGE_CREATED,
          await this.outboxPayload(tx, charge),
          tx,
        );
      }
      return;
    }

    // Concurrency: two simultaneous calculations for one appointment race on the unique appointmentId. The loser writes nothing (skipDuplicates) and stops; the winner's charge stands.
    const chargeId = randomUUID();
    const inserted = await tx.kiorlyCommissionCharge.createMany({
      skipDuplicates: true,
      data: [{
        id: chargeId,
        tenantId,
        clinicId: apt.clinicId,
        appointmentId: apt.id,
        patientId: apt.patientId,
        clinicianId: apt.clinicianId,
        rateId: resolved.rate?.id ?? null,
        rateSource: resolved.source,
        rateVersion: resolved.version,
        rateTreatment: resolved.treatment,
        ...tenderData,
        amount,
        currency,
        status: CommissionChargeStatus.PENDING,
        attendedAt,
        disputeDeadline,
        commercialEvidenceId: written.evidenceId,
      }],
    });
    if (inserted.count === 0) return;
    const charge = await tx.kiorlyCommissionCharge.findUniqueOrThrow({ where: { id: chargeId, tenantId } });
    await this.auditCharge(tx, tenantId, "kiorly.commission_charge.created", charge);
    await this.outbox.enqueue(tenantId, COMMISSION_CHARGE_CREATED, await this.outboxPayload(tx, charge), tx);
  }

  /** The organisation's accepted marketplace agreement (connect consent), or null when none is on record. */
  private consentOf(providerSettings: unknown): ConnectConsentFacts | null {
    const doc = (providerSettings as { kiorlyConnect?: { consent?: ConnectConsentFacts } } | null | undefined)?.kiorlyConnect;
    return doc?.consent ?? null;
  }

  /**
   * D-AQ: appends the decision and, in the same transaction, its immutable commercial evidence (idempotent: one evidence row per decision id).
   * The STORED decision (the first outcome for the policy version) drives the evidence, so a retry or a concurrent calculation records nothing new.
   */
  private async writeDecision(tx: Tx, row: DecisionRowInput, ctx: EvidenceCtx): Promise<{ decisionId: string; evidenceId: string | null }> {
    // D-AQ: a decision written BEFORE this change (no evidence row) is historical: it is never given evidence computed from today's agreement. Re-delivery leaves it as it was.
    const prior = await tx.kiorlyCommissionDecision.findUnique({ where: { appointmentId_policyVersion: { appointmentId: row.appointmentId, policyVersion: row.policyVersion }, tenantId: row.tenantId }, select: { id: true } });
    const dec = await writeCommissionDecision(tx, row);
    if (prior && !(await tx.kiorlyCommissionEvidence.findUnique({ where: { decisionId: prior.id, tenantId: row.tenantId }, select: { id: true } }))) return { decisionId: dec.id, evidenceId: null };
    const ev = buildCommercialEvidence({
      tenantId: dec.tenantId,
      clinicId: dec.clinicId,
      appointmentId: dec.appointmentId,
      decisionId: dec.id,
      decision: dec.decision === CommissionDecisionKind.CHARGE ? "CHARGE" : "NO_CHARGE",
      reasonCodes: dec.reasonCodes,
      origin: ctx.origin,
      bookingSource: ctx.bookingSource,
      attributionJson: ctx.attributionJson,
      attributionDecisionId: ctx.attributionDecisionId,
      conflicting: ctx.conflicting,
      agreement: ctx.agreement,
      integrationRule: ctx.integrationRule ? { ruleId: ctx.integrationRule.ruleId, version: ctx.integrationRule.version } : null,
      commissionPolicyVersion: dec.policyVersion,
      jurisdiction: ctx.jurisdiction,
      rate: ctx.rate ?? (dec.rateSource || dec.rateId ? { source: dec.rateSource, rateId: dec.rateId, version: null, treatment: null } : null),
      calculationBaseMinor: ctx.calculationBaseMinor,
      amount: dec.amount?.toFixed(2) ?? null,
      currency: dec.currency,
      calculatedAt: new Date(),
    });
    await tx.kiorlyCommissionEvidence.createMany({ data: [ev], skipDuplicates: true });
    const stored = await tx.kiorlyCommissionEvidence.findUniqueOrThrow({ where: { decisionId: dec.id, tenantId: dec.tenantId }, select: { id: true } });
    return { decisionId: dec.id, evidenceId: stored.id };
  }

  /** LG-COM-20: how the visit was paid, as a kind (see commission-tender.ts); null when unknown. */
  private async tenderKindOf(tx: Tx, tenantId: string, appointmentId: string): Promise<TenderKind | null> {
    const [visit, deposits] = await Promise.all([
      tx.appointment.findUnique({ where: { id: appointmentId }, select: { checkInCollectionMode: true, checkInTransferChannel: true } }),
      tx.patientDeposit.findMany({ where: { tenantId, appointmentId }, select: { method: true, source: true, status: true } }),
    ]);
    return commissionTenderKind({ checkInCollectionMode: visit?.checkInCollectionMode, checkInTransferChannel: visit?.checkInTransferChannel, deposits });
  }

  /** COM-2: the effective Kiorly rate of this organisation at `at` (computed from the reported history), or null when none is in force. */
  private async kiorlyOrgRateAt(tx: Tx, tenantId: string, at: Date) {
    const row = await tx.kiorlyCommissionRateView.findUnique({ where: { tenantId }, select: { view: true } });
    const history = ((row?.view as { history?: RateHistoryRow[] } | null)?.history ?? []);
    const eff = effectiveRateAt(history, at);
    return eff.state === "SET" && eff.spec ? eff : null;
  }

  async onRevert(
    tx: Tx,
    tenantId: string,
    appointmentId: string,
    reason: string,
  ): Promise<BilledReversalCreditIntent | null> {
    return this.reverseActiveCharge(tx, tenantId, appointmentId, reason, { creditIfBilled: true });
  }

  async grantLateReversalCredit(intent: BilledReversalCreditIntent): Promise<void> {
    // GRW-P2-W: a billed fee returns as credit once (idempotent on the charge id), with a named reason (dispute win, goodwill waiver or the generic late reversal)
    const v2 = await flagOn(this.flags, intent.tenantId, "clinic.provider_credit_v2");
    await this.creditWallet.grantInTransaction({
      tenantId: intent.tenantId,
      amount: intent.amount,
      reason: v2 ? CreditReason[reasonForFeeReturn(intent.reason)] : CreditReason.KIORLY_LATE_REVERSAL,
      idempotencyKey: v2 ? `fee-return:${intent.chargeId}` : undefined,
      note: `Kiorly marketplace commission reversal · appointment ${intent.appointmentId}`,
      sourceRef: intent.chargeId,
      metadata: {
        chargeId: intent.chargeId,
        appointmentId: intent.appointmentId,
        reversalReason: intent.reason,
      },
    });
  }

  async applyCreditIntents(intents: BilledReversalCreditIntent[]): Promise<void> {
    for (const intent of intents) {
      try {
        await this.grantLateReversalCredit(intent);
      } catch (e) {
        this.log.warn(e instanceof Error ? e.message : String(e));
      }
    }
  }

  async onComplete(tx: Tx, tenantId: string, appointmentId: string): Promise<void> {
    const charge = await tx.kiorlyCommissionCharge.findFirst({
      where: { tenantId, appointmentId, status: CommissionChargeStatus.PENDING },
    });
    if (!charge) return;
    const confirmedAt = new Date();
    const updated = await tx.kiorlyCommissionCharge.update({
      where: { id: charge.id },
      data: { status: CommissionChargeStatus.CONFIRMED, confirmedAt },
    });
    await this.auditCharge(tx, tenantId, "kiorly.commission_charge.confirmed", updated);
    await this.emitStatusChanged(tx, updated);
  }

  async onCancelOrNoShow(tx: Tx, tenantId: string, appointmentId: string): Promise<BilledReversalCreditIntent | null> {
    // GRW-P1-D2: configurable per market (`featureDefaults.kiorly.commissionHandling.cancelledNoShow`); the default REVERSE is today's behaviour.
    const handling = await this.handlingFor(tx, tenantId);
    if (handling.cancelledNoShow === "KEEP") return null;
    return this.reverseActiveCharge(tx, tenantId, appointmentId, "appointment_cancelled_or_no_show", {
      creditIfBilled: handling.refunded === "CREDIT",
    });
  }

  private async handlingFor(tx: Tx, tenantId: string) {
    const t = await tx.tenant.findUnique({ where: { id: tenantId }, select: { market: { select: { featureDefaults: true } } } });
    return resolveCommissionHandling(t?.market?.featureDefaults);
  }

  async onApprovedDispute(tx: Tx, tenantId: string, chargeId: string): Promise<BilledReversalCreditIntent | null> {
    const charge = await tx.kiorlyCommissionCharge.findFirst({
      where: { id: chargeId, tenantId, status: CommissionChargeStatus.DISPUTED },
    });
    if (!charge) throw new NotFoundException("Disputed charge not found");
    const handling = await this.handlingFor(tx, tenantId);
    const intent = await this.reverseActiveCharge(tx, tenantId, charge.appointmentId, "dispute_approved", {
      creditIfBilled: handling.refunded === "CREDIT",
      fromStatus: CommissionChargeStatus.DISPUTED,
    });
    // GRW-P1-D2: a PROVIDER_LED_EVIDENCE dispute leaves its own append-only decision (origin PROVIDER_LED, NO_CHARGE) and a CommissionAdjusted event.
    const dispute = await tx.commissionDispute.findUnique({ where: { chargeId }, select: { reason: true } });
    if (dispute?.reason === CommissionDisputeReason.PROVIDER_LED_EVIDENCE) {
      await this.adjustToProviderLed(tx, tenantId, charge, DECISION_REASON.PROVIDER_LED_EVIDENCE, "PLE");
    }
    await tx.auditLog.create({
      data: {
        tenantId,
        action: "kiorly.commission_charge.dispute_approved",
        resource: "KiorlyCommissionCharge",
        resourceId: chargeId,
        metadata: {
          appointmentId: charge.appointmentId,
          amount: charge.amount.toFixed(2),
        } as Prisma.InputJsonValue,
      },
    });
    return intent;
  }

  /**
   * Waive an active (PENDING / CONFIRMED / BILLED) charge for a platform-authorised reason without a dispute: GOODWILL_WAIVER or POLICY_CORRECTION.
   * Direction is removal only. Writes a new append-only decision (`<policy>+OVR<n>`), reverses through the same path as a dispute, emits CommissionAdjusted.
   */
  async onOverrideWaive(tx: Tx, tenantId: string, appointmentId: string, reason: string, actorId: string): Promise<BilledReversalCreditIntent | null> {
    const charge = await tx.kiorlyCommissionCharge.findFirst({ where: { tenantId, appointmentId } });
    if (!charge || !isActiveCommissionChargeStatus(charge.status)) throw new BadRequestException("No active charge to waive for this appointment");
    const handling = await this.handlingFor(tx, tenantId);
    const prior = await tx.kiorlyCommissionDecision.count({ where: { appointmentId, policyVersion: { contains: "+OVR" } } });
    const intent = await this.reverseActiveCharge(tx, tenantId, appointmentId, `override_${reason.toLowerCase()}`, { creditIfBilled: handling.refunded === "CREDIT" });
    await this.adjustToProviderOrWaived(tx, tenantId, charge, reason, `OVR${prior + 1}`, actorId);
    return intent;
  }

  /** PROVIDER_LED_EVIDENCE: the decision flips the origin to PROVIDER_LED (never the other way). */
  private async adjustToProviderLed(tx: Tx, tenantId: string, charge: KiorlyCommissionCharge, reason: string, tag: string) {
    await tx.appointment.update({ where: { id: charge.appointmentId }, data: { acquisitionOrigin: AcquisitionOrigin.PROVIDER_LED } });
    await this.adjustToProviderOrWaived(tx, tenantId, charge, reason, tag, null, AcquisitionOrigin.PROVIDER_LED);
  }

  private async adjustToProviderOrWaived(
    tx: Tx,
    tenantId: string,
    charge: KiorlyCommissionCharge,
    reason: string,
    tag: string,
    actorId: string | null,
    originOverride?: AcquisitionOrigin,
  ) {
    const apt = await tx.appointment.findUniqueOrThrow({
      where: { id: charge.appointmentId },
      select: { clinicId: true, bookingSource: true, isNewPatientAtBooking: true, acquisitionOrigin: true },
    });
    const prev = await tx.kiorlyCommissionDecision.findFirst({ where: { appointmentId: charge.appointmentId }, orderBy: { createdAt: "desc" }, select: { policyVersion: true } });
    const root = (prev?.policyVersion ?? "CP1@base").split("+")[0]!;
    const origin = originOverride ?? apt.acquisitionOrigin ?? AcquisitionOrigin.UNATTRIBUTED;
    const decision = await writeCommissionDecision(tx, {
      tenantId,
      clinicId: apt.clinicId,
      appointmentId: charge.appointmentId,
      policyVersion: `${root}+${tag}`,
      origin,
      bookingSource: apt.bookingSource,
      isNewPatient: Boolean(apt.isNewPatientAtBooking),
      followUpVisit: false,
      decision: CommissionDecisionKind.NO_CHARGE,
      reasonCodes: [reason, ...(actorId ? [DECISION_REASON.MANUAL_OVERRIDE] : [])],
      currency: charge.currency,
      extra: { previousAmount: charge.amount.toFixed(2), chargeId: charge.id },
    });
    await tx.auditLog.create({
      data: {
        tenantId,
        actorId,
        action: "kiorly.commission_charge.adjusted",
        resource: "KiorlyCommissionCharge",
        resourceId: charge.id,
        metadata: { appointmentId: charge.appointmentId, reason, decisionRef: decision.id, previousAmount: charge.amount.toFixed(2) } as Prisma.InputJsonValue,
      },
    });
    await this.outbox.enqueue(
      tenantId,
      COMMISSION_ADJUSTED,
      {
        chargeId: charge.id,
        appointmentId: charge.appointmentId,
        previousAmount: charge.amount.toFixed(2),
        adjustedAmount: "0.00",
        currency: charge.currency,
        reason,
        decisionRef: decision.id,
        origin: decision.origin,
        policyVersion: decision.policyVersion,
        adjustedAt: new Date().toISOString(),
      },
      tx,
    );
  }

  async beforeAppointmentDelete(tenantId: string, appointmentId: string): Promise<void> {
    const intent = await this.prisma.$transaction((tx) =>
      this.reverseActiveCharge(tx, tenantId, appointmentId, "appointment_deleted", { creditIfBilled: true }),
    );
    if (intent) await this.grantLateReversalCredit(intent);
  }

  async runAutoConfirmPending(): Promise<number> {
    const cutoff = new Date(Date.now() - AUTO_CONFIRM_MS);
    const pending = await this.prisma.kiorlyCommissionCharge.findMany({
      where: { status: CommissionChargeStatus.PENDING, attendedAt: { lt: cutoff } },
      take: 200,
      select: { id: true, tenantId: true, appointmentId: true },
    });
    let confirmed = 0;
    for (const row of pending) {
      try {
        await this.prisma.$transaction(async (tx) => {
          const fresh = await tx.kiorlyCommissionCharge.findFirst({
            where: { id: row.id, status: CommissionChargeStatus.PENDING },
          });
          if (!fresh || fresh.attendedAt >= cutoff) return;
          const updated = await tx.kiorlyCommissionCharge.update({
            where: { id: row.id },
            data: { status: CommissionChargeStatus.CONFIRMED, confirmedAt: new Date() },
          });
          await this.auditCharge(tx, row.tenantId, "kiorly.commission_charge.auto_confirmed", updated);
          await this.emitStatusChanged(tx, updated);
          confirmed++;
        });
      } catch (e) {
        this.log.warn(e instanceof Error ? e.message : String(e));
      }
    }
    return confirmed;
  }

  async listForTenant(
    user: JwtUser,
    tenantId: string,
    opts?: { period?: string; status?: CommissionChargeStatus; page?: number; pageSize?: number },
  ) {
    if (user.tenantId !== tenantId) throw new ForbiddenException();
    const { page, pageSize, skip } = parsePageParams(
      opts?.page != null ? String(opts.page) : undefined,
      opts?.pageSize != null ? String(opts.pageSize) : undefined,
    );
    const where: Prisma.KiorlyCommissionChargeWhereInput = { tenantId };
    if (opts?.status) where.status = opts.status;
    if (opts?.period?.trim()) {
      const [y, m] = opts.period.split("-").map((x) => Number(x));
      if (Number.isFinite(y) && Number.isFinite(m) && m >= 1 && m <= 12) {
        const start = new Date(Date.UTC(y, m - 1, 1));
        const end = new Date(Date.UTC(y, m, 1));
        where.attendedAt = { gte: start, lt: end };
      }
    }

    const [total, rows] = await Promise.all([
      this.prisma.kiorlyCommissionCharge.count({ where }),
      this.prisma.kiorlyCommissionCharge.findMany({
        where,
        orderBy: { attendedAt: "desc" },
        skip,
        take: pageSize,
        include: {
          clinician: { select: { displayName: true } },
          patient: { select: { firstNameEn: true, lastNameEn: true } },
          commissionDispute: true,
        },
      }),
    ]);

    const now = new Date();
    return {
      items: rows.map((r) => this.mapRow(r, now)),
      page,
      pageSize,
      total,
    };
  }

  mapRowPublic(
    row: KiorlyCommissionCharge & {
      clinician: { displayName: string };
      patient: { firstNameEn: string; lastNameEn: string };
      commissionDispute?: {
        id: string;
        reason: string;
        status: string;
        note: string | null;
        resolution: string | null;
        createdAt: Date;
        resolvedAt: Date | null;
      } | null;
    },
    now: Date,
  ): MarketplaceCommissionChargeView {
    return this.mapRow(row, now);
  }

  private async reverseActiveCharge(
    tx: Tx,
    tenantId: string,
    appointmentId: string,
    reason: string,
    opts: { creditIfBilled: boolean; fromStatus?: CommissionChargeStatus },
  ): Promise<BilledReversalCreditIntent | null> {
    const charge = await tx.kiorlyCommissionCharge.findFirst({ where: { tenantId, appointmentId } });
    if (!charge) return null;
    const allowedFrom = opts.fromStatus ?? null;
    if (allowedFrom && charge.status !== allowedFrom) return null;
    if (!isActiveCommissionChargeStatus(charge.status)) return null;

    const wasBilled = charge.status === CommissionChargeStatus.BILLED;
    const updated = await tx.kiorlyCommissionCharge.update({
      where: { id: charge.id },
      data: {
        status: CommissionChargeStatus.REVERSED,
        reversalReason: reason,
        confirmedAt: null,
      },
    });
    await this.auditCharge(tx, tenantId, "kiorly.commission_charge.reversed", updated, { reason });
    await this.outbox.enqueue(tenantId, COMMISSION_CHARGE_REVERSED, { ...(await this.outboxPayload(tx, updated)), reason }, tx);

    if (wasBilled && opts.creditIfBilled) {
      return {
        tenantId,
        amount: charge.amount,
        chargeId: charge.id,
        appointmentId,
        reason,
      };
    }
    return null;
  }

  /** Additive contract 1.10.0 fields: the decision that explains the charge (latest append-only row). Absent when no decision exists (legacy). */
  private async outboxPayload(tx: Tx, charge: KiorlyCommissionCharge): Promise<Record<string, unknown>> {
    const d = await tx.kiorlyCommissionDecision.findFirst({ where: { appointmentId: charge.appointmentId }, orderBy: { createdAt: "desc" }, select: { id: true, origin: true, policyVersion: true, feeBasisMinor: true, sponsoredDiscountMinor: true, basisPolicyVersion: true } });
    const dec = d ? await tx.kiorlyCommissionDecision.findUnique({ where: { id: d.id }, select: { amount: true, decision: true } }) : null;
    const disp = await tx.commissionDispute.findUnique({ where: { chargeId: charge.id }, select: { status: true } });
    // COM-3 / LG-COM-20: how the visit was paid (CASH accrues and is netted in the next bank-transfer settlement; Kiorly never holds cash). A direct transfer or card terminal is CASH on the wire with kind CASH_TRANSFER (additive fields). Not reported when unknown: nothing is guessed.
    const kind = await this.tenderKindOf(tx, charge.tenantId, charge.appointmentId);
    const tender = kind?.tender ?? null;
    if (kind && (kind.tender !== charge.tender || kind.tenderMethod !== charge.tenderMethod || kind.tenderDetail !== charge.tenderDetail)) await tx.kiorlyCommissionCharge.update({ where: { id: charge.id }, data: { tender: kind.tender, tenderMethod: kind.tenderMethod, tenderDetail: kind.tenderDetail } });
    return {
      ...(tender ? { tender } : {}),
      ...(kind?.tenderMethod ? { tenderMethod: kind.tenderMethod, ...(kind.tenderDetail ? { tenderDetail: kind.tenderDetail } : {}) } : {}),
      // COM-1 (additive): everything Kiorly needs to mirror the claim and to reconcile it with the decision
      tenantId: charge.tenantId, clinicId: charge.clinicId, disputeDeadline: charge.disputeDeadline.toISOString(), disputeStatus: disp?.status ?? null,
      ...(dec?.decision === CommissionDecisionKind.CHARGE && dec.amount ? { decisionAmount: dec.amount.toFixed(2) } : {}),
      ...(d ? { decisionRef: d.id, origin: d.origin, policyVersion: d.policyVersion } : {}),
      // GRW-P2-S (additive, contracts 1.12.0): present only for a sponsored booking
      ...(d?.feeBasisMinor != null ? { feeBasisMinor: d.feeBasisMinor, sponsoredDiscountMinor: d.sponsoredDiscountMinor ?? 0, basisPolicyVersion: d.basisPolicyVersion ?? undefined } : {}),
      chargeId: charge.id,
      appointmentId: charge.appointmentId,
      amount: charge.amount.toFixed(2),
      currency: charge.currency,
      status: charge.status,
      attendedAt: charge.attendedAt.toISOString(),
    };
  }

  /** COM-1: tell Kiorly a charge changed status (confirmed, disputed, dispute rejected). Idempotent per charge, status and time bucket through the outbox dedupe on the caller's transaction. */
  async emitStatusChanged(tx: Tx, charge: KiorlyCommissionCharge): Promise<void> {
    await this.outbox.enqueue(charge.tenantId, COMMISSION_CHARGE_STATUS_CHANGED, { ...(await this.outboxPayload(tx, charge)), confirmedAt: charge.confirmedAt?.toISOString() ?? null }, tx);
  }

  private async auditCharge(
    tx: Tx,
    tenantId: string,
    action: string,
    charge: KiorlyCommissionCharge,
    extra?: Record<string, unknown>,
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        tenantId,
        action,
        resource: "KiorlyCommissionCharge",
        resourceId: charge.id,
        metadata: {
          appointmentId: charge.appointmentId,
          amount: charge.amount.toFixed(2),
          currency: charge.currency,
          status: charge.status,
          ...extra,
        } as Prisma.InputJsonValue,
      },
    });
  }

  private mapRow(
    row: KiorlyCommissionCharge & {
      clinician: { displayName: string };
      patient: { firstNameEn: string; lastNameEn: string };
      commissionDispute?: {
        id: string;
        reason: string;
        status: string;
        note: string | null;
        resolution: string | null;
        createdAt: Date;
        resolvedAt: Date | null;
      } | null;
    },
    now: Date,
  ): MarketplaceCommissionChargeView {
    const first = row.patient.firstNameEn?.trim()?.[0] ?? "";
    const last = row.patient.lastNameEn?.trim()?.[0] ?? "";
    const canDispute =
      !row.commissionDispute &&
      (row.status === CommissionChargeStatus.PENDING || row.status === CommissionChargeStatus.CONFIRMED) &&
      now <= row.disputeDeadline;
    const d = row.commissionDispute;
    return {
      id: row.id,
      appointmentId: row.appointmentId,
      attendedAt: row.attendedAt.toISOString(),
      confirmedAt: row.confirmedAt?.toISOString() ?? null,
      disputeDeadline: row.disputeDeadline.toISOString(),
      amount: row.amount.toFixed(2),
      currency: row.currency,
      status: row.status,
      clinicianName: row.clinician.displayName,
      patientInitials: `${first}${last}`.toUpperCase() || "—",
      reversalReason: row.reversalReason,
      canDispute,
      dispute: d
        ? {
            id: d.id,
            reason: d.reason,
            status: d.status,
            note: d.note,
            resolution: d.resolution,
            createdAt: d.createdAt.toISOString(),
            resolvedAt: d.resolvedAt?.toISOString() ?? null,
          }
        : null,
    };
  }
}
