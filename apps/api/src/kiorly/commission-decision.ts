import { AcquisitionOrigin, BookingSource, CommissionDecisionKind, Prisma } from "@prisma/client";
import { computeInputsHash } from "../growth/acquisition-contract";
import { isCommissionChargeableBooking } from "../appointments/booking-attribution";

/**
 * GRW-P1-D2 commission decision (ARCH 6.7). Pure, deterministic, versioned. It decides nothing new about money: it EXPLAINS the existing rules
 * (new patient, Kiorly source, follow-up) and adds ONE way to be non-chargeable (origin PROVIDER_LED). Evidence can only remove a fee, never add one.
 */
export const COMMISSION_POLICY_ID = "CP1";

/**
 * Policy version = policy id + the effective date of the newest fee rate IN FORCE at attendance (validFrom <= at < validTo), read from the existing
 * KiorlyCommissionRate rows. When a rate is superseded or ended the version changes, so a re-check-in under new rates appends a fresh decision.
 */
export function commissionPolicyVersion(rates: ReadonlyArray<{ validFrom: Date; validTo?: Date | null }>, at: Date): string {
  let best: Date | null = null;
  for (const r of rates) if (r.validFrom <= at && (!r.validTo || r.validTo > at) && (!best || r.validFrom > best)) best = r.validFrom;
  return `${COMMISSION_POLICY_ID}@${best ? best.toISOString().slice(0, 10) : "base"}`;
}

export const DECISION_REASON = {
  PROVIDER_LED: "PROVIDER_LED",
  CLINIC_LINK_CHANNEL: "CLINIC_LINK_CHANNEL",
  FOLLOW_UP_VISIT: "FOLLOW_UP_VISIT",
  RETURNING_PATIENT: "RETURNING_PATIENT",
  SOURCE_NOT_COMMISSIONABLE: "SOURCE_NOT_COMMISSIONABLE",
  NO_RATE_CONFIGURED: "NO_RATE_CONFIGURED",
  NO_MARKET: "NO_MARKET",
  KIORLY_NEW_PATIENT: "KIORLY_NEW_PATIENT",
  MARKETPLACE_ORIGIN: "MARKETPLACE_ORIGIN",
  /** LEGACY: written only by decisions made before D-AP Option B (25 Dec 2026); kept so history stays explainable. Never produced by the gate any more. */
  UNATTRIBUTED_TREATED_AS_MARKETPLACE: "UNATTRIBUTED_TREATED_AS_MARKETPLACE",
  PROVIDER_LED_EVIDENCE: "PROVIDER_LED_EVIDENCE",
  MANUAL_OVERRIDE: "MANUAL_OVERRIDE",
  /** D-AP Option B (25 Dec 2026): no verified commission-eligible attribution and no applicable contractual rule. Recorded, never silently charged. */
  ATTRIBUTION_UNKNOWN: "ATTRIBUTION_UNKNOWN",
  /** An integration booking is not attribution evidence by itself and no explicit accepted contractual rule applies. */
  INTEGRATION_NO_CONTRACT_RULE: "INTEGRATION_NO_CONTRACT_RULE",
  /** An explicit, effective contractual rule makes this integration booking commission-eligible. */
  INTEGRATION_CONTRACT_RULE: "INTEGRATION_CONTRACT_RULE",
  /** The stored attribution disagrees with the attribution evidence: held for review, never charged. */
  ATTRIBUTION_CONFLICT: "ATTRIBUTION_CONFLICT",
  /** D-AQ: no applicable accepted agreement for this transaction. */
  AGREEMENT_MISSING: "AGREEMENT_MISSING",
  AGREEMENT_EXPIRED: "AGREEMENT_EXPIRED",
  AGREEMENT_INVALID: "AGREEMENT_INVALID",
} as const;

export interface GateInput {
  origin: AcquisitionOrigin | null | undefined;
  bookingSource: BookingSource;
  isNewPatient: boolean | null | undefined;
  /** BR55: care-plan visit number > 1. */
  followUpVisit: boolean;
  /**
   * D-AP/D-AQ inputs. `agreementStatus` undefined = the caller does not check the agreement (pure legacy callers and guard tests); the commission write site
   * ALWAYS passes it (asserted by a source test). `integrationRuleApplies` = an explicit, effective, accepted contractual rule makes an INTEGRATION booking eligible.
   */
  agreementStatus?: "VALID" | "MISSING" | "EXPIRED" | "INVALID";
  integrationRuleApplies?: boolean;
  /** Attribution evidence disagrees with the stored origin (see `detectAttributionConflict`). */
  conflictingEvidence?: boolean;
}

/**
 * Ordered, de-duplicated reasons; CHARGE only when none of the exclusion reasons apply.
 * D-AP Option B (founder, 25 Dec 2026): even a new patient from a Kiorly source is NOT charged unless the acquisition is a verified marketplace
 * acquisition (origin MARKETPLACE, decided by the Kiorly attribution function) or an explicit contractual rule applies (integration channel only),
 * and (D-AQ) an applicable accepted agreement is in force. Unknown or missing attribution is recorded and never auto-reclassified as marketplace.
 * Source, channel and eligibility are separate: the channel alone (including INTEGRATION) is never attribution evidence. Same input => same output.
 */
export function decideCommissionGate(i: GateInput): { decision: "CHARGE" | "NO_CHARGE"; reasonCodes: string[] } {
  const r: string[] = [];
  if (i.origin === AcquisitionOrigin.PROVIDER_LED) r.push(DECISION_REASON.PROVIDER_LED);
  if (i.bookingSource === BookingSource.CLINIC_LINK) r.push(DECISION_REASON.CLINIC_LINK_CHANNEL);
  if (i.followUpVisit) r.push(DECISION_REASON.FOLLOW_UP_VISIT);
  if (!i.isNewPatient) r.push(DECISION_REASON.RETURNING_PATIENT);
  if (i.bookingSource !== BookingSource.CLINIC_LINK && !isCommissionChargeableBooking(i.bookingSource, true, null)) r.push(DECISION_REASON.SOURCE_NOT_COMMISSIONABLE);
  if (r.length) return { decision: "NO_CHARGE", reasonCodes: r };

  if (i.conflictingEvidence) return { decision: "NO_CHARGE", reasonCodes: [DECISION_REASON.ATTRIBUTION_CONFLICT] };
  const verifiedMarketplace = i.origin === AcquisitionOrigin.MARKETPLACE;
  const contractRule = !verifiedMarketplace && i.bookingSource === BookingSource.INTEGRATION && i.integrationRuleApplies === true;
  if (!verifiedMarketplace && !contractRule) {
    return { decision: "NO_CHARGE", reasonCodes: [DECISION_REASON.ATTRIBUTION_UNKNOWN, ...(i.bookingSource === BookingSource.INTEGRATION ? [DECISION_REASON.INTEGRATION_NO_CONTRACT_RULE] : [])] };
  }
  if (i.agreementStatus && i.agreementStatus !== "VALID") return { decision: "NO_CHARGE", reasonCodes: [DECISION_REASON[`AGREEMENT_${i.agreementStatus}` as "AGREEMENT_MISSING" | "AGREEMENT_EXPIRED" | "AGREEMENT_INVALID"]] };
  return { decision: "CHARGE", reasonCodes: [DECISION_REASON.KIORLY_NEW_PATIENT, verifiedMarketplace ? DECISION_REASON.MARKETPLACE_ORIGIN : DECISION_REASON.INTEGRATION_CONTRACT_RULE] };
}

export interface DecisionRowInput {
  tenantId: string;
  clinicId: string;
  appointmentId: string;
  policyVersion: string;
  origin: AcquisitionOrigin;
  bookingSource: BookingSource;
  isNewPatient: boolean;
  followUpVisit: boolean;
  decision: CommissionDecisionKind;
  reasonCodes: string[];
  rateId?: string | null;
  /** COM-2: KIORLY_DEFAULT | KIORLY_OVERRIDE when the Kiorly rate of the organisation priced the charge (rateId is then null). */
  rateSource?: string | null;
  amount?: string | null;
  currency?: string | null;
  /** Anything else that influenced the outcome (fee base, attribution evidence hash). Included in the hash. */
  extra?: Record<string, unknown>;
  /** GRW-P2-S reference fields (contracts 1.12.0). Stored with the decision, NOT part of the hash: a promotion never changes the decision, it only names the basis. */
  feeBasisMinor?: number;
  sponsoredDiscountMinor?: number;
  basisPolicyVersion?: string;
}

export function decisionInputsHash(i: DecisionRowInput): string {
  return computeInputsHash({
    booking: {
      appointmentId: i.appointmentId,
      origin: i.origin,
      bookingSource: i.bookingSource,
      isNewPatient: i.isNewPatient,
      followUpVisit: i.followUpVisit,
      decision: i.decision,
      reasonCodes: i.reasonCodes,
      rateId: i.rateId ?? null,
      amount: i.amount ?? null,
      ...(i.extra ?? {}),
    },
    touches: [],
    policyVersion: i.policyVersion,
  });
}

/**
 * Append-only, idempotent write: `ON CONFLICT DO NOTHING` on (appointmentId, policyVersion), so retries and concurrent check-ins write one row and the
 * first outcome for a policy version stands. Returns the stored row (the existing one on a retry).
 */
export async function writeCommissionDecision(tx: Prisma.TransactionClient, i: DecisionRowInput) {
  await tx.kiorlyCommissionDecision.createMany({
    data: [
      {
        tenantId: i.tenantId,
        clinicId: i.clinicId,
        appointmentId: i.appointmentId,
        policyVersion: i.policyVersion,
        origin: i.origin,
        bookingSource: i.bookingSource,
        isNewPatient: i.isNewPatient,
        decision: i.decision,
        reasonCodes: i.reasonCodes,
        rateId: i.rateId ?? null,
        rateSource: i.rateSource ?? null,
        amount: i.amount != null ? new Prisma.Decimal(i.amount) : null,
        currency: i.currency ?? null,
        inputsHash: decisionInputsHash(i),
        feeBasisMinor: i.feeBasisMinor ?? null,
        sponsoredDiscountMinor: i.sponsoredDiscountMinor ?? null,
        basisPolicyVersion: i.basisPolicyVersion ?? null,
      },
    ],
    skipDuplicates: true,
  });
  return tx.kiorlyCommissionDecision.findUniqueOrThrow({ where: { appointmentId_policyVersion: { appointmentId: i.appointmentId, policyVersion: i.policyVersion } } });
}

/** Market handling of cancelled / no-show / refunded visits (`featureDefaults.kiorly.commissionHandling`); defaults equal today's behaviour. */
export interface CommissionHandling {
  /** REVERSE (default): a cancelled or no-show visit reverses its charge. KEEP: the charge stands. */
  cancelledNoShow: "REVERSE" | "KEEP";
  /** CREDIT (default): reversing an already-BILLED charge grants the wallet credit. NONE: no credit. */
  refunded: "CREDIT" | "NONE";
}
export const DEFAULT_COMMISSION_HANDLING: CommissionHandling = { cancelledNoShow: "REVERSE", refunded: "CREDIT" };

export function resolveCommissionHandling(featureDefaults: unknown): CommissionHandling {
  const root = featureDefaults && typeof featureDefaults === "object" && !Array.isArray(featureDefaults) ? (featureDefaults as Record<string, unknown>) : {};
  const k = root.kiorly && typeof root.kiorly === "object" ? (root.kiorly as Record<string, unknown>) : {};
  const h = k.commissionHandling && typeof k.commissionHandling === "object" ? (k.commissionHandling as Record<string, unknown>) : {};
  return {
    cancelledNoShow: h.cancelledNoShow === "KEEP" ? "KEEP" : "REVERSE",
    refunded: h.refunded === "NONE" ? "NONE" : "CREDIT",
  };
}
