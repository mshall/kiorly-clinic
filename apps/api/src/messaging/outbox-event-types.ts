/** Kiorex / marketplace outbox event types (KX-05). */
export const OUTBOX_EVENT = {
  APPOINTMENT_CONFIRMED: "APPOINTMENT_CONFIRMED",
  APPOINTMENT_RESCHEDULED: "RESCHEDULED",
  CANCELLED_BY_CLINIC: "CANCELLED_BY_CLINIC",
  CANCELLED_BY_PATIENT: "CANCELLED_BY_PATIENT",
  CHECKED_IN: "CHECKED_IN",
  CHECK_IN_REVERTED: "CHECK_IN_REVERTED",
  COMPLETED: "COMPLETED",
  NO_SHOW: "NO_SHOW",
  PROVIDER_PROFILE_UPDATED: "PROVIDER_PROFILE_UPDATED",
  LISTING_STATUS_CHANGED: "LISTING_STATUS_CHANGED",
  SLOTS_CHANGED: "SLOTS_CHANGED",
  COMMISSION_CHARGE_CREATED: "COMMISSION_CHARGE_CREATED",
  COMMISSION_CHARGE_REVERSED: "COMMISSION_CHARGE_REVERSED",
  REVIEW_INVITATION_ELIGIBLE: "REVIEW_INVITATION_ELIGIBLE",
  REVIEW_REPLY_POSTED: "REVIEW_REPLY_POSTED",
  /** KX-11 — signed visit summary pushed to Kiorex patient app when consented. */
  VISIT_SUMMARY_SHARED: "VISIT_SUMMARY_SHARED",
  PRESCRIPTION_SHARED: "PRESCRIPTION_SHARED",
  RECORD_SHARE_REVOKED: "RECORD_SHARE_REVOKED",
  /** KCV203 — e-prescription handed off to Kiorly Pharmacy via Kiorex (patient consent token required, KX-09 §04). */
  PRESCRIPTION_ISSUED: "PrescriptionIssued",
  /** ERX P2-6 (contracts 1.16.0): the doctor cancelled an issued prescription; aggregateType Prescription, ids and a closed reason code only. */
  PRESCRIPTION_CANCELLED: "PrescriptionCancelled",
  /** ERX P2-6 (contracts 1.16.0): an amend replaced a prescription version; names the new version. Ids and times only. */
  PRESCRIPTION_SUPERSEDED: "PrescriptionSuperseded",
  /** OB-24 (contracts 1.72.0, clinic.credential_events): a clinician's licence was verified, rejected, expired or revoked; ids, kind, status, date only. */
  PROVIDER_CREDENTIAL_STATUS_CHANGED: "ProviderCredentialStatusChanged",
  /** KCV204 — lab order handed off to Kiorly Lab via Kiorex (patient consent token required). */
  LAB_ORDER_PLACED: "LabOrderPlaced",
  /** L-P1-1 (contracts 1.17.0): a verified practitioner issued an immutable, hashed electronic lab order version; aggregateType LabOrderDocument. */
  LAB_ORDER_ISSUED: "LabOrderIssued",
  LAB_ORDER_CANCELLED: "LabOrderCancelled",
  LAB_ORDER_SUPERSEDED: "LabOrderSuperseded",
  /** Radiology programme (contracts 1.19.0): a verified practitioner issued an immutable, hashed electronic radiology referral version; aggregateType RadiologyReferral. The opaque reference is never in an event. */
  RADIOLOGY_REFERRAL_ISSUED: "RadiologyReferralIssued",
  RADIOLOGY_REFERRAL_CANCELLED: "RadiologyReferralCancelled",
  RADIOLOGY_REFERRAL_SUPERSEDED: "RadiologyReferralSuperseded",
  /** Contracts 1.18.0: the ordering doctor acknowledged a critical lab result in the Clinic; ids, who, when and channel only, never values. Kiorex relays it to the lab. */
  LAB_CRITICAL_ACKNOWLEDGED: "LabCriticalAcknowledged",
  /** Contracts 1.13.0: the clinician of a signed visit suggested follow-up care at home (ids and a time only). */
  CARE_PLAN_SUGGESTED: "CARE_PLAN_SUGGESTED",
  /** KX waitlist — a slot opened for a Kiorex-sourced waitlist entry; Kiorex offers it to the patient. */
  WAITLIST_OFFER: "WAITLIST_OFFER",
  /** GRW-GC-2 G-8 (contracts 1.12.0): explicit counterparts; WAITLIST_OFFER stays the delivered event. */
  WAITLIST_OFFER_CREATED: "WAITLIST_OFFER_CREATED",
  WAITLIST_OFFER_EXPIRED: "WAITLIST_OFFER_EXPIRED",
  /** GRW-P2-C (contracts 1.12.0): provider asks Kiorex ops to update a verified listing field. */
  PROVIDER_VERIFICATION_UPDATE_REQUESTED: "ProviderVerificationUpdateRequested",
  /** GRW-P4-C (unreleased contracts 1.14.0 set): a provider referred a company to Kiorex as an enterprise lead. Company data only; no reward or fee share. */
  CORPORATE_LEAD_REFERRED: "CorporateLeadReferred",
  /** Patient identity programme (contracts 1.21.0): minimal-PII events, opaque ids and closed codes only; aggregateType PatientIdentity. */
  PATIENT_REGISTRATION_STARTED: "PatientRegistrationStarted",
  PATIENT_REGISTRATION_COMPLETED: "PatientRegistrationCompleted",
  PATIENT_REGISTRATION_FAILED: "PatientRegistrationFailed",
  PATIENT_IDENTITY_CREATED: "PatientIdentityCreated",
  PATIENT_IDENTITY_VERIFIED: "PatientIdentityVerified",
  PATIENT_IDENTITY_MATCHED: "PatientIdentityMatched",
  PATIENT_IDENTITY_CONFLICT_DETECTED: "PatientIdentityConflictDetected",
  PATIENT_PROFILE_UPDATED: "PatientProfileUpdated",
  PATIENT_RECORD_LINKED: "PatientRecordLinked",
  PATIENT_IDENTITY_MERGED: "PatientIdentityMerged",
  PATIENT_CONSENT_GRANTED: "PatientConsentGranted",
  PATIENT_CONSENT_REVOKED: "PatientConsentRevoked",
  PATIENT_RELATIONSHIP_CREATED: "PatientRelationshipCreated",
  PATIENT_MIGRATION_COMPLETED: "PatientMigrationCompleted",
  /** Depth Master 06.07 (contracts 1.87.0, clinic.continuity_events): the ordering team reviewed a released result version. Ids, a closed outcome and times only. */
  RESULT_REVIEWED: "ResultReviewed",
  /** Depth Master 06.08 (contracts 1.87.0, clinic.continuity_events): a clinician instructed a recall (the approval the Platform needs). */
  RECALL_INSTRUCTION_ISSUED: "RecallInstructionIssued",
  /** Depth Master 06.06 (contracts 1.87.0, clinic.rx_clarification): the prescriber answered a pharmacy clarification request (closed outcome only). */
  PRESCRIPTION_CLARIFICATION_ANSWERED: "PrescriptionClarificationAnswered",
} as const;

export type OutboxEventType = (typeof OUTBOX_EVENT)[keyof typeof OUTBOX_EVENT];

export const OUTBOX_STATUS = {
  PENDING: "PENDING",
  SENT: "SENT",
  FAILED: "FAILED",
  DEAD: "DEAD",
  /** G-P0-02: terminal; a governed share whose consent was revoked before delivery. Never dispatched, never retried. */
  CANCELLED: "CANCELLED",
} as const;

export const OUTBOX_TARGET_MARKETPLACE = "KIOREX";
/** In-app / legacy topics not dispatched to HTTP (front desk, billing). */
export const OUTBOX_TARGET_INTERNAL = "INTERNAL";

export function isDispatchableOutboxTarget(target: string): boolean {
  return target === OUTBOX_TARGET_MARKETPLACE || target.startsWith("TENANT_WEBHOOK:");
}

export function outboxTargetTenantWebhook(webhookId: string): string {
  return `TENANT_WEBHOOK:${webhookId}`;
}

/**
 * G-XP-03 (4A): patient identity and consent events (contracts 1.21.0, every `Patient*` wire type the Clinic produces) are on by default. Where the
 * Kiorex target is not configured (no KIOREX_OUTBOX_WEBHOOK_URL or secret) they WAIT in the outbox as PENDING: never marked SENT without a send,
 * never claimed, never counted as lag, never logged per row. They leave on the first dispatch after the target is configured.
 */
export const HELD_UNTIL_MARKETPLACE_CONFIGURED_PREFIX = "Patient";
export function heldUntilMarketplaceConfigured(row: { target: string; type: string }): boolean {
  return row.target === OUTBOX_TARGET_MARKETPLACE && /^Patient[A-Z]/.test(row.type);
}
export function marketplaceOutboxConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.KIOREX_OUTBOX_WEBHOOK_URL?.trim() && env.KIOREX_OUTBOX_WEBHOOK_SECRET?.trim());
}

export const OUTBOX_DISPATCH_MAX_ATTEMPTS = 8;
export const OUTBOX_LAG_ALERT_MS = 2 * 60 * 1000;
/**
 * Rev 2.3 events (kiorex-contracts 1.5.0, KX-09 §04). Additive to `OUTBOX_EVENT`; payload builders live in
 * `home-visits/home-visit-events.ts` and are validated against the contract JSON Schemas in CI.
 */
export const OUTBOX_EVENT_V23 = {
  HOME_VISIT_ASSIGNED: "HOME_VISIT_ASSIGNED",
  HOME_VISIT_EN_ROUTE: "HOME_VISIT_EN_ROUTE",
  HOME_VISIT_ABORTED_UNSAFE: "HOME_VISIT_ABORTED_UNSAFE",
  SAFETY_ALERT_RAISED: "SAFETY_ALERT_RAISED",
  CARE_PLAN_CONFIRMED: "CARE_PLAN_CONFIRMED",
  CARE_PLAN_ENDED: "CARE_PLAN_ENDED",
  REFERRAL_ISSUED: "ReferralIssued",
  MEDICATION_ORDER_SHARED: "MedicationOrderShared",
  /** contracts 1.56.0 (N01, T02): an assessment or outcome measure was scored. Ids, instrument and an opaque patient key only; never answers or scores. */
  ASSESSMENT_SCORED: "AssessmentScored",
} as const;
