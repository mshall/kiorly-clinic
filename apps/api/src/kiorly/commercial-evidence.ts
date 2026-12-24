import { AcquisitionOrigin, BookingSource } from "@prisma/client";
import { canonicalJson, sha256Hex, type AgreementEvidence } from "./commercial-policy";

/**
 * D-AP / D-AQ immutable commercial evidence (pure). One record per commission DECISION, written in the same transaction as the decision, so history stays
 * reproducible after agreements, rates or policies change. It references the canonical records (agreement id/version/hash, consent ref, decision id, rate
 * source/id/version); it never copies agreement documents. Source, channel and eligibility are SEPARATE fields.
 */
export const COMMERCIAL_EVIDENCE_SCHEMA = 1;
export const ELIGIBILITY_RULESET_ID = "ELIG";
export const ELIGIBILITY_RULESET_VERSION = "1";

/** Acquisition source (who brought the patient). UNKNOWN = missing; UNATTRIBUTED = explicitly recorded as not attributable; CONFLICTING = evidence disagrees. */
export type AttributionSource = "MARKETPLACE" | "PROVIDER_LED" | "UNATTRIBUTED" | "UNKNOWN" | "CONFLICTING";
/** Booking channel (how the booking arrived). Never decides eligibility. */
export type BookingChannel =
  | "MARKETPLACE" | "KIORLY_WHATSAPP" | "PROVIDER_WEBSITE" | "PROVIDER_QR" | "PROVIDER_WHATSAPP" | "PASSPORT_ONLY"
  | "WALK_IN" | "DIRECT_PHONE" | "FRONT_DESK" | "EXTERNAL_INTEGRATION" | "IMPORT";
export type EligibilityStatus = "ELIGIBLE" | "NOT_ELIGIBLE";

const CHANNEL_HINTS: Record<string, BookingChannel> = { PROVIDER_QR: "PROVIDER_QR", PROVIDER_WHATSAPP: "PROVIDER_WHATSAPP", PASSPORT: "PASSPORT_ONLY", PASSPORT_ONLY: "PASSPORT_ONLY" };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function classifyChannel(source: BookingSource, attributionJson?: unknown): BookingChannel {
  const hint = isObj(attributionJson) && typeof attributionJson.channel === "string" ? CHANNEL_HINTS[attributionJson.channel.toUpperCase()] : undefined;
  switch (source) {
    case BookingSource.KIORLY_MARKETPLACE: return "MARKETPLACE";
    case BookingSource.KIORLY_WHATSAPP: return "KIORLY_WHATSAPP";
    case BookingSource.CLINIC_LINK: return hint === "PROVIDER_QR" ? "PROVIDER_QR" : "PROVIDER_WEBSITE";
    case BookingSource.WALK_IN: return "WALK_IN";
    case BookingSource.PHONE: return hint === "PROVIDER_WHATSAPP" ? "PROVIDER_WHATSAPP" : "DIRECT_PHONE";
    case BookingSource.FRONT_DESK: return hint ?? "FRONT_DESK";
    case BookingSource.INTEGRATION: return "EXTERNAL_INTEGRATION";
    case BookingSource.IMPORT: return "IMPORT";
    default: return "FRONT_DESK";
  }
}

/** Attribution evidence that disagrees with the stored origin (e.g. a recorded provider touch on a marketplace-attributed booking). Disagreement is held, never guessed. */
export function detectAttributionConflict(origin: AcquisitionOrigin | null | undefined, attributionJson: unknown): boolean {
  if (!isObj(attributionJson)) return false;
  if (attributionJson.conflict === true) return true;
  const claimed = typeof attributionJson.origin === "string" ? attributionJson.origin.toUpperCase() : null;
  if (claimed && (claimed === "MARKETPLACE" || claimed === "PROVIDER_LED" || claimed === "UNATTRIBUTED") && origin && claimed !== origin) return true;
  return false;
}

export function classifySource(origin: AcquisitionOrigin | null | undefined, conflicting: boolean): AttributionSource {
  if (conflicting) return "CONFLICTING";
  if (origin === AcquisitionOrigin.MARKETPLACE) return "MARKETPLACE";
  if (origin === AcquisitionOrigin.PROVIDER_LED) return "PROVIDER_LED";
  if (origin === AcquisitionOrigin.UNATTRIBUTED) return "UNATTRIBUTED";
  return "UNKNOWN";
}

/** Opaque reference to the attribution evidence (decision id of the growth attribution, else a stable hash of the stored attribution JSON). Never the raw payload. */
export function attributionEvidenceRef(attributionDecisionId: string | null | undefined, attributionJson: unknown): string | null {
  if (attributionDecisionId) return `growth-attribution:${attributionDecisionId}`;
  if (isObj(attributionJson) && Object.keys(attributionJson).length) return `booking-attribution-sha256:${sha256Hex(canonicalJson(attributionJson))}`;
  return null;
}

export interface CommercialEvidenceInput {
  tenantId: string;
  clinicId: string;
  appointmentId: string;
  decisionId: string;
  decision: "CHARGE" | "NO_CHARGE";
  reasonCodes: string[];
  origin: AcquisitionOrigin | null | undefined;
  bookingSource: BookingSource;
  attributionJson?: unknown;
  attributionDecisionId?: string | null;
  conflicting: boolean;
  agreement: AgreementEvidence;
  integrationRule?: { ruleId: string; version: string } | null;
  commissionPolicyVersion: string;
  /** market code, the jurisdiction the commercial policy was resolved for. */
  jurisdiction: string | null;
  rate?: { source: string | null; rateId: string | null; version: number | null; treatment: string | null } | null;
  calculationBaseMinor?: number | null;
  amount?: string | null;
  currency?: string | null;
  calculatedAt: Date;
}

export interface CommercialEvidenceRecord {
  schemaVersion: number;
  tenantId: string;
  clinicId: string;
  appointmentId: string;
  decisionId: string;
  agreementId: string;
  agreementVersion: string | null;
  agreementStatus: string;
  agreementHash: string | null;
  consentRef: string | null;
  agreementAcceptedAt: Date | null;
  attributionSource: AttributionSource;
  bookingChannel: BookingChannel;
  attributionEvidenceRef: string | null;
  eligibility: EligibilityStatus;
  eligibilityReason: string;
  ruleId: string;
  ruleVersion: string;
  rateSource: string | null;
  rateId: string | null;
  rateVersion: number | null;
  rateTreatment: string | null;
  calculationBaseMinor: number | null;
  amount: string | null;
  currency: string | null;
  calculatedAt: Date;
  bookingRef: string;
  jurisdiction: string | null;
  commissionPolicyVersion: string;
  evidenceHash: string;
}

/** Builds the immutable record. Pure and deterministic: same input => same record and same `evidenceHash`. */
export function buildCommercialEvidence(i: CommercialEvidenceInput): CommercialEvidenceRecord {
  const eligible = i.decision === "CHARGE";
  const rule = i.integrationRule && i.reasonCodes.includes("INTEGRATION_CONTRACT_RULE") ? i.integrationRule : null;
  const body = {
    schemaVersion: COMMERCIAL_EVIDENCE_SCHEMA,
    tenantId: i.tenantId,
    clinicId: i.clinicId,
    appointmentId: i.appointmentId,
    decisionId: i.decisionId,
    agreementId: i.agreement.agreementId,
    agreementVersion: i.agreement.version,
    agreementStatus: i.agreement.status,
    agreementHash: i.agreement.hash,
    consentRef: i.agreement.consentRef,
    agreementAcceptedAt: i.agreement.acceptedAt ? new Date(i.agreement.acceptedAt) : null,
    attributionSource: classifySource(i.origin, i.conflicting),
    bookingChannel: classifyChannel(i.bookingSource, i.attributionJson),
    attributionEvidenceRef: attributionEvidenceRef(i.attributionDecisionId, i.attributionJson),
    eligibility: (eligible ? "ELIGIBLE" : "NOT_ELIGIBLE") as EligibilityStatus,
    eligibilityReason: i.reasonCodes.join(","),
    ruleId: rule ? rule.ruleId : ELIGIBILITY_RULESET_ID,
    ruleVersion: rule ? rule.version : ELIGIBILITY_RULESET_VERSION,
    rateSource: i.rate?.source ?? null,
    rateId: i.rate?.rateId ?? null,
    rateVersion: i.rate?.version ?? null,
    rateTreatment: i.rate?.treatment ?? null,
    calculationBaseMinor: i.calculationBaseMinor ?? null,
    amount: i.amount ?? null,
    currency: i.currency ?? null,
    calculatedAt: i.calculatedAt,
    bookingRef: i.appointmentId,
    jurisdiction: i.jurisdiction,
    commissionPolicyVersion: i.commissionPolicyVersion,
  };
  return { ...body, evidenceHash: sha256Hex(canonicalJson({ ...body, agreementAcceptedAt: body.agreementAcceptedAt?.toISOString() ?? null, calculatedAt: i.calculatedAt.toISOString() })) };
}
