/**
 * D-15 — versioned M1–M16 data-use matrix (Clinic slice).
 *
 * This is the reviewable register the founder directive asked for: every data-use item M1–M16 declares
 * its data category, permitted purposes, proposed lawful basis, consent requirement, minimisation field
 * set, retention status, Clinic role classification, audit requirement and external approval gate.
 *
 * It is deliberately NOT a legal opinion and it fabricates no approval:
 *  - every lawful-basis cell is `PENDING_DPO_LEGAL_APPROVAL`;
 *  - every retention period is `PENDING_COUNSEL_DPO_APPROVAL` with no approved months (retain, no disposal);
 *  - every role classification is `PENDING_PRODUCT_OWNER_APPROVAL`;
 *  - every external approval (DPO, LEGAL, PRODUCT_OWNER) starts PENDING and `RECORDED_EXTERNAL_APPROVAL_EVIDENCE`
 *    is empty. Nothing in this module reads approvals from the environment or a request body.
 *
 * Enforcement is a pure, fail-closed decision (`decideDataUse` / `assertDataUseAllowed`):
 *  1. unknown item, purpose or data mode is denied;
 *  2. the purpose must be on the item's allowlist (explicit purpose limitation);
 *  3. the principal must hold one of the item's classified Clinic roles (platform-only roles never qualify);
 *  4. REAL_DATA use is denied while any required DPO / LEGAL / PRODUCT_OWNER approval is missing;
 *  5. where the purpose has a consent rule, the required consent must be granted.
 * `decideRetention` retains records while no approved period exists (the default for every row) and
 * `minimizeData` projects a record down to the row's declared field allowlist.
 *
 * The current-state facts in each row are taken from the 2026-12-17 S12 data-use matrix and the S22
 * permission matrix (workspace closure-32 deliverables). Source references are kept per row so reviewers
 * can correct a cell without guessing.
 */
import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles, hasAnyRoleInSet } from "../common/effective-roles";
import { CONSENT_PURPOSE_AI, CONSENT_PURPOSE_MESSAGING_MARKETING } from "./consent-policy.constants";

/** Version of the M1–M16 register. Bump for every semantic cell change so reviews are against a pinned matrix. */
export const DATA_USE_MATRIX_VERSION = "2026-12-19.1" as const;
export const DATA_USE_MATRIX_ITEM_IDS = Object.freeze([
  "M1",
  "M2",
  "M3",
  "M4",
  "M5",
  "M6",
  "M7",
  "M8",
  "M9",
  "M10",
  "M11",
  "M12",
  "M13",
  "M14",
  "M15",
  "M16",
] as const);
export type DataUseItemId = (typeof DATA_USE_MATRIX_ITEM_IDS)[number];

/** Machine-checked purposes. A purpose outside this list or outside a row's list is denied. */
export const DATA_USE_PURPOSES = Object.freeze([
  "CARE_DELIVERY",
  "CLINIC_OPERATIONS",
  "BILLING_AND_TAX",
  "AI_PROCESSING",
  "MARKETPLACE_SHARING",
  "MARKETPLACE_ACCOUNT",
  "MARKETPLACE_BOOKING",
  "MARKETPLACE_LISTING",
  "MARKETPLACE_ACQUISITION",
  "RECORD_SHARING",
  "CONSENT_MANAGEMENT",
  "MARKETING_MESSAGING",
  "ATTRIBUTION",
  "ANALYTICS",
  "REFERRALS_AND_REWARDS",
  "CORPORATE_BENEFITS",
  "COMMISSION_BILLING",
  "FRAUD_PREVENTION",
  "CROSS_PRODUCT_CONTINUITY",
  "DATA_SUBJECT_REQUEST",
  "EXPORT_AND_REPORTING",
] as const);
export type DataUsePurpose = (typeof DATA_USE_PURPOSES)[number];

/** The three external owners whose signed, dated approval is a precondition for REAL_DATA processing. */
export const EXTERNAL_APPROVERS = Object.freeze(["DPO", "LEGAL", "PRODUCT_OWNER"] as const);
export type ExternalApprover = (typeof EXTERNAL_APPROVERS)[number];

/** The statuses this register can report. Only signed evidence in the register can ever make one APPROVED. */
export type ExternalApprovalStatus = "PENDING" | "APPROVED";

export type DataUseMode = "SYNTHETIC" | "REAL_DATA";
export type DataUseController = "CLINIC" | "KIORLY_MARKETPLACE";

/** A consent rule keyed by the data-use purpose it gates. Each rule names the consent record that satisfies it. */
export type ConsentRule = {
  readonly purpose: DataUsePurpose;
  readonly consentKind: string;
  readonly note: string;
};

export type ConsentRequirement = {
  readonly required: boolean;
  readonly rules: readonly ConsentRule[];
  readonly note: string;
};

export type LawfulBasis = {
  /** Proposed basis for DPO/legal review. Never presented as an approved legal basis. */
  readonly proposed: string;
  readonly status: "PENDING_DPO_LEGAL_APPROVAL";
  readonly note: string;
};

export type MinimizationPolicy = {
  /** Field allowlist of the minimised projection. Unknown fields are dropped by `minimizeData`. */
  readonly fields: readonly string[];
  readonly rule: string;
};

export type RetentionPolicy = {
  readonly status: "PENDING_COUNSEL_DPO_APPROVAL";
  /** Always null in this version: no counsel/DPO-approved period exists for this row yet. Null = retain. */
  readonly approvedMonths: null;
  /** What the current-state matrix records as coded/documented/proposed, for review only — never enforced. */
  readonly proposed: string;
  readonly trigger: string;
  readonly note: string;
};

export type AuditRequirement = {
  readonly required: boolean;
  /** What must be recorded for every access/use. A requirement statement, not a claim that every route calls it. */
  readonly requirement: string;
  /** Existing audit actions/outbox evidence named by the current-state matrix, where known. */
  readonly observedEvidence?: readonly string[];
};

export type RoleClassification = {
  readonly status: "PENDING_PRODUCT_OWNER_APPROVAL";
  /** Clinic roles proposed for this item. Empty means no Clinic staff role has standing access (processor-only item). */
  readonly clinicRoles: readonly UserRole[];
  readonly note: string;
};

export type DataUseItem = {
  readonly id: DataUseItemId;
  readonly dataCategory: string;
  /** Human-readable purpose statement for reviewers. */
  readonly purpose: string;
  /** Allowlist enforced by `decideDataUse`. */
  readonly purposes: readonly DataUsePurpose[];
  readonly lawfulBasis: LawfulBasis;
  readonly consent: ConsentRequirement;
  readonly minimization: MinimizationPolicy;
  readonly retention: RetentionPolicy;
  readonly roleClassification: RoleClassification;
  readonly audit: AuditRequirement;
  /** All three external approvals are PENDING in this version. Never populated from the environment or request. */
  readonly externalApprovals: Readonly<Record<ExternalApprover, "PENDING">>;
  /** REAL_DATA activation is blocked until all three external approvals are recorded with signed, dated evidence. */
  readonly realDataActivation: "BLOCKED_PENDING_EXTERNAL_APPROVAL";
  readonly controllers: readonly DataUseController[];
  /** References to the current-state source documents used to draft the row. */
  readonly sourceRefs: readonly string[];
};

type DataUseItemSpec = {
  readonly id: DataUseItemId;
  readonly dataCategory: string;
  readonly purpose: string;
  readonly purposes: readonly DataUsePurpose[];
  readonly proposedLawfulBasis: string;
  readonly lawfulBasisNote: string;
  readonly consentRules?: readonly ConsentRule[];
  readonly consentNote: string;
  readonly minimizationFields: readonly string[];
  readonly minimizationRule: string;
  readonly retentionProposed: string;
  readonly retentionTrigger: string;
  readonly retentionNote: string;
  readonly clinicRoles: readonly UserRole[];
  readonly roleNote: string;
  readonly audit: AuditRequirement;
  readonly controllers: readonly DataUseController[];
  readonly sourceRefs: readonly string[];
};

const PENDING_EXTERNAL_APPROVALS: Readonly<Record<ExternalApprover, "PENDING">> = Object.freeze({
  DPO: "PENDING",
  LEGAL: "PENDING",
  PRODUCT_OWNER: "PENDING",
});

/** Build a frozen row. Approval, retention and role-classification statuses are literal constants, not inputs. */
function defineDataUseItem(spec: DataUseItemSpec): DataUseItem {
  const consentRules = Object.freeze([...(spec.consentRules ?? [])]);
  return Object.freeze({
    id: spec.id,
    dataCategory: spec.dataCategory,
    purpose: spec.purpose,
    purposes: Object.freeze([...spec.purposes]),
    lawfulBasis: Object.freeze({
      proposed: spec.proposedLawfulBasis,
      status: "PENDING_DPO_LEGAL_APPROVAL" as const,
      note: spec.lawfulBasisNote,
    }),
    consent: Object.freeze({
      required: consentRules.length > 0,
      rules: consentRules,
      note: spec.consentNote,
    }),
    minimization: Object.freeze({
      fields: Object.freeze([...spec.minimizationFields]),
      rule: spec.minimizationRule,
    }),
    retention: Object.freeze({
      status: "PENDING_COUNSEL_DPO_APPROVAL" as const,
      approvedMonths: null,
      proposed: spec.retentionProposed,
      trigger: spec.retentionTrigger,
      note: spec.retentionNote,
    }),
    roleClassification: Object.freeze({
      status: "PENDING_PRODUCT_OWNER_APPROVAL" as const,
      clinicRoles: Object.freeze([...spec.clinicRoles]),
      note: spec.roleNote,
    }),
    audit: Object.freeze({
      required: spec.audit.required,
      requirement: spec.audit.requirement,
      ...(spec.audit.observedEvidence
        ? { observedEvidence: Object.freeze([...spec.audit.observedEvidence]) }
        : {}),
    }),
    externalApprovals: PENDING_EXTERNAL_APPROVALS,
    realDataActivation: "BLOCKED_PENDING_EXTERNAL_APPROVAL" as const,
    controllers: Object.freeze([...spec.controllers]),
    sourceRefs: Object.freeze([...spec.sourceRefs]),
  });
}

const R = UserRole;
const S12 = "S12_DATA_USE_MATRIX_2026-12-17";

/**
 * The M1–M16 register. Rows are intentionally explicit: a reviewer can correct one cell of one row
 * without touching the resolver. "Current" facts describe what the 17 Dec 2026 current-state matrix
 * observed; nothing here turns a current-state observation into an approval.
 */
const ROWS: readonly DataUseItem[] = [
  defineDataUseItem({
    id: "M1",
    dataCategory:
      "Clinic patient chart: identity/contact, MRN, appointments, encounters/notes, prescriptions, documents, invoices",
    purpose:
      "Care delivery, clinic operations, billing, optional AI assistant and data-subject requests",
    purposes: ["CARE_DELIVERY", "CLINIC_OPERATIONS", "BILLING_AND_TAX", "AI_PROCESSING", "DATA_SUBJECT_REQUEST"],
    proposedLawfulBasis:
      "Care/contract, legal obligation (billing) and explicit consent for optional AI — proposed, not an approved legal determination",
    lawfulBasisNote:
      "Clinic is proposed controller for PHI and Kiorly processor for SaaS hosting/backup (Docs/RECORDS_OF_PROCESSING_EG.md); controller/processor allocation and wording remain NEEDS_HUMAN (S12 G1).",
    consentRules: [
      {
        purpose: "AI_PROCESSING",
        consentKind: CONSENT_PURPOSE_AI,
        note: "AiGateway requires AI_PROCESSING consent when a patientId is set.",
      },
    ],
    consentNote:
      "DATA_PROCESSING consent is captured at check-in and enforced on the health-twin path. Whether role-based care reads rest on a separate lawful basis is an open DPO question (D-17); this matrix does not invent a consent rule for them.",
    minimizationFields: [
      "patientId",
      "mrn",
      "nameEn",
      "nameAr",
      "phone",
      "email",
      "dateOfBirth",
      "appointments",
      "encounters",
      "prescriptions",
      "documents",
      "invoices",
    ],
    minimizationRule:
      "Least fields needed for the stated purpose; support views are masked by default; a minimised projection may only carry fields on this allowlist.",
    retentionProposed:
      "No approved period for any market: records are kept and disposal is disabled until counsel/DPO sets an approved period per market and record type (S12 M1; CM09).",
    retentionTrigger: "Not set (no approved period); legal hold always wins.",
    retentionNote:
      "Without an approved period every record is retained (NO_APPROVED_PERIOD); the retention overview never deletes or anonymises.",
    clinicRoles: [
      R.GROUP_ADMIN,
      R.GROUP_SUPERVISOR,
      R.BRANCH_MANAGER,
      R.CLINIC_ADMIN,
      R.CLINIC_ASSISTANT,
      R.PHYSICIAN,
      R.NURSE,
      R.RECEPTIONIST,
      R.CALL_CENTER,
      R.FINANCE_OFFICER,
    ],
    roleNote:
      "Proposed Clinic chart-access roles; tenant/branch RBAC, money visibility and support masking still apply. HR_OFFICER, SALES_REP and PLATFORM_SUPER_ADMIN are not granted chart access.",
    audit: {
      required: true,
      requirement:
        "Every access/use is attributable; consent capture, record-share consent and support access are audited; report export is audited by D-51.",
      observedEvidence: ["PATIENT_CONSENT_CAPTURED", "patient.record_share_consent", "reports.export_downloaded"],
    },
    controllers: ["CLINIC"],
    sourceRefs: [`${S12} M1`, "S22_PERMISSION_MATRIX §3.4–§3.6, §5.1", "Docs/PATIENT_CONSENT.md", "Docs/RECORDS_OF_PROCESSING_EG.md"],
  }),
  defineDataUseItem({
    id: "M2",
    dataCategory:
      "Clinic appointment operations and commission provenance (bookingSource, acquisitionOrigin, attributionDecisionId, isNewPatientAtBooking, visit times, commission decisions/charges)",
    purpose: "Booking operations, commission charge/no-charge decisions, attribution evidence and billing",
    purposes: ["CLINIC_OPERATIONS", "BILLING_AND_TAX", "COMMISSION_BILLING", "ANALYTICS"],
    proposedLawfulBasis:
      "Contract/operations, legal obligation (accounting) and legitimate interest (commission integrity) — proposed, not approved",
    lawfulBasisNote:
      "Commission decisions follow the deterministic CP1 policy and provider-led evidence; no adjudicated legal basis is recorded (S12 M2).",
    consentNote:
      "Not consent-based today: provider-led evidence, signed marketplace calls and policy rules. Append-only commission decisions have no patient withdrawal path (residual).",
    minimizationFields: [
      "appointmentId",
      "patientId",
      "bookingSource",
      "acquisitionOrigin",
      "attributionDecisionId",
      "isNewPatientAtBooking",
      "startsAt",
      "endsAt",
      "commissionDecisionId",
      "commissionChargeId",
      "policyVersion",
      "origin",
    ],
    minimizationRule:
      "Outbox status payloads carry ids, booleans and times only (no patient name/phone); commission outbox carries ids/amounts/origin/policyVersion; minimised views carry no extra identity fields.",
    retentionProposed:
      "UNKNOWN — no approved period for appointments or commission evidence; decisions are append-only and outlive erasure (S12 M2, §7).",
    retentionTrigger: "Not set (no approved period).",
    retentionNote: "Commission decisions are append-only by database trigger; legal hold and erasure plans still win.",
    clinicRoles: [
      R.GROUP_ADMIN,
      R.GROUP_SUPERVISOR,
      R.BRANCH_MANAGER,
      R.CLINIC_ADMIN,
      R.CLINIC_ASSISTANT,
      R.RECEPTIONIST,
      R.CALL_CENTER,
      R.FINANCE_OFFICER,
      R.PHYSICIAN,
      R.NURSE,
    ],
    roleNote:
      "Proposed Clinic operations roles; finance/admin for commission provenance; reception never sees commission statements (that is M12).",
    audit: {
      required: true,
      requirement:
        "Append-only commission decision trigger, outbox events and audited commission exports; appointment status outbox.",
      observedEvidence: ["kiorly_commission_decision_immutable trigger", "KIORLY_COMMISSION_EXPORT"],
    },
    controllers: ["CLINIC"],
    sourceRefs: [`${S12} M2`, "apps/api/src/kiorly/commission-decision.ts", "apps/api/src/appointments/booking-attribution.ts"],
  }),
  defineDataUseItem({
    id: "M3",
    dataCategory:
      "Clinic public provider catalogue/profile, availability and verification (provider business data, not patient data)",
    purpose: "Marketplace search/bookability, verification and public profile",
    purposes: ["MARKETPLACE_LISTING"],
    proposedLawfulBasis: "Provider/organisation contract and marketplace terms — proposed, not approved",
    lawfulBasisNote:
      "Provider business data: terms acceptance (termsVersion 2026-11, feeAcknowledged, feeSnapshot) is audited; post-disconnect legal allocation is UNKNOWN (S12 M3).",
    consentNote: "No patient consent: this is provider business data, not patient data.",
    minimizationFields: [
      "providerOrgRef",
      "clinicName",
      "address",
      "geo",
      "phone",
      "logo",
      "bookingSlug",
      "specialty",
      "providerProfile",
      "fees",
      "payers",
      "serviceLocations",
    ],
    minimizationRule:
      "Public profile contains provider fields only (no patient data); verification evidence is read live in the source product, not stored in the projection.",
    retentionProposed:
      "No approved post-disconnect retention period; sync rows kept current and delisted when the source disappears (S12 M3, §7).",
    retentionTrigger: "Not set (no approved period).",
    retentionNote: "Delisting happens on source disappearance; retention of post-disconnect rows is UNKNOWN.",
    clinicRoles: [R.GROUP_ADMIN, R.BRANCH_MANAGER, R.CLINIC_ADMIN],
    roleNote: "Proposed: organisation/clinic administrators who manage the provider profile; no clinical or front-desk role is granted.",
    audit: {
      required: true,
      requirement:
        "Provider terms acceptance audited; provider profile snapshot outbox; refused market changes and verification updates audited.",
      observedEvidence: ["kiorly.connect.terms_accepted", "provider.market_change_refused"],
    },
    controllers: ["CLINIC", "KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M3`, "apps/api/src/marketplace/marketplace-provider-profile.service.ts", "apps/api/src/marketplace/kiorly-connect.service.ts"],
  }),
  defineDataUseItem({
    id: "M4",
    dataCategory:
      "Marketplace account and bookings (PatientProfile, Dependant, BookingIntent/Event, patientSnapshot, KiorlyPatientLink, home-visit address)",
    purpose: "Marketplace account, booking lifecycle, notifications, deposits and support",
    purposes: ["MARKETPLACE_ACCOUNT", "MARKETPLACE_BOOKING"],
    proposedLawfulBasis:
      "Contract and consent for marketplace processing — proposed, not approved (legal allocation NEEDS_HUMAN)",
    lawfulBasisNote:
      "Marketplace operator is treated as controller in current code; controller/processor allocation has no signed decision (S12 M4).",
    consentRules: [
      {
        purpose: "MARKETPLACE_BOOKING",
        consentKind: "MARKETPLACE_PROCESSING",
        note: "Marketplace confirm requires MARKETPLACE_PROCESSING consent; Clinic intake records MARKETPLACE_SHARING.",
      },
      {
        purpose: "MARKETPLACE_ACCOUNT",
        consentKind: "MARKETPLACE_PROCESSING",
        note: "Account processing relies on the marketplace consent captured at confirm.",
      },
    ],
    consentNote:
      "Confirm refuses without MARKETPLACE_PROCESSING; optional reminders have separate consent. Withdrawal does not erase existing bookings.",
    minimizationFields: [
      "sub",
      "patientProfile",
      "dependant",
      "bookingIntent",
      "bookingEvent",
      "patientSnapshot",
      "kiorlyPatientLink",
      "visitAddress",
    ],
    minimizationRule:
      "Booking payload carries only the intake fields (name, phone, gender, national id, e-mail, notes); home-visit address is masked 24 h after a terminal state; deletion anonymises identifiers.",
    retentionProposed:
      "No published period; deletion anonymises sub/patientSnapshot and nulls profile fields; legally required booking/payment rows are kept without personal identifiers (S12 M4, §7).",
    retentionTrigger: "Not set (no approved period); home-visit address masked 24 h after terminal state.",
    retentionNote: "Current-state anonymisation is not a retention schedule; no approved period is recorded.",
    clinicRoles: [],
    roleNote:
      "Processor-only for this item: no Clinic staff role has standing access to the marketplace account store; marketplace operator roles are out of scope for this Clinic guard.",
    audit: {
      required: true,
      requirement:
        "BookingEvent/outbox, patient.nid_check audit, consent outbox and access history for own records.",
      observedEvidence: ["BookingEvent", "patient.nid_check", "PatientConsentUpdated"],
    },
    controllers: ["KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M4`, "Docs/CONSENT.md (marketplace)", "S22_PERMISSION_MATRIX §2"],
  }),
  defineDataUseItem({
    id: "M5",
    dataCategory:
      "Record sharing: Clinic → Kiorly vault copy; per-scope share to a named person/organisation (grants, scopes, expiry, access events)",
    purpose: "Patient's own record view/continuity, approved partner view, prescription/lab hand-off",
    purposes: ["RECORD_SHARING", "CARE_DELIVERY"],
    proposedLawfulBasis: "Patient per-scope consent and care continuity — proposed, not approved",
    lawfulBasisNote:
      "Patient owns the grant; Clinic is source/controller and Kiorly vault is recipient; legal allocation is NEEDS_HUMAN (S12 M5).",
    consentRules: [
      {
        purpose: "RECORD_SHARING",
        consentKind: "RECORD_SHARING_CONSENT",
        note: "Per-scope share consent with expiry; owner/guardian only; revocation cancels queued shares and kills viewer tokens.",
      },
      {
        purpose: "CARE_DELIVERY",
        consentKind: "RECORD_SHARING_CONSENT",
        note: "Continuity shares are still per-scope patient consent, not an unconditional care-read permission.",
      },
    ],
    consentNote:
      "Nothing is shared without an active per-scope consent; revocation is checked at dispatch and by the share guard; already downloaded copies are not revocable.",
    minimizationFields: [
      "grantId",
      "patientId",
      "recipientRef",
      "scopes",
      "expiresAt",
      "revokedAt",
      "recordAccessEvents",
      "vaultCopyRef",
    ],
    minimizationRule:
      "Only the named scopes (VISIT_SUMMARY, PRESCRIPTIONS, LAB_RESULTS, SHARE_WITH_OTHER_CLINICS, RADIOLOGY_REFERRALS) are shared; a recipient sees named records only while the grant is active.",
    retentionProposed:
      "Grants expire/revoke and the vault copy follows subject erasure; no approved retention period; exported/downloaded copies cannot be recalled (S12 M5, S12-EXP).",
    retentionTrigger: "Not set (no approved period); grant expiry/revocation stops future access.",
    retentionNote: "Revocation stops future shares; it does not retract an already exported copy.",
    clinicRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.BRANCH_MANAGER, R.PHYSICIAN, R.NURSE, R.RECEPTIONIST],
    roleNote:
      "Proposed Clinic roles that may act on record-share grants/revocations; the patient grant itself remains the primary control.",
    audit: {
      required: true,
      requirement:
        "RecordAccessEvent (who/role/outcome), patient.record_share_consent audit, records.viewer_tokens_revoked on marketplace withdrawal.",
      observedEvidence: ["RecordAccessEvent", "patient.record_share_consent", "records.viewer_tokens_revoked"],
    },
    controllers: ["CLINIC", "KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M5`, "apps/api/src/marketplace/record-share.service.ts", "S22_EXPORTED_COPY_LIMITS"],
  }),
  defineDataUseItem({
    id: "M6",
    dataCategory:
      "Consent records, preferences and suppression (ConsentRecord, GrowthVisitorConsent, MessagingConsent, PatientConsent, CommunicationSuppression)",
    purpose: "Consent evidence, preference centre, opt-out/suppression and send gating",
    purposes: ["CONSENT_MANAGEMENT"],
    proposedLawfulBasis: "Legal obligation to evidence consent and preference — proposed, not approved",
    lawfulBasisNote:
      "Consent is the evidence itself; consent wording/regime/defaults and DPO review remain NEEDS_HUMAN (S12 M6, G11).",
    consentNote:
      "Consent records are the evidence itself; holding them does not need a separate patient consent. Latest decision wins for gating; history is append-only.",
    minimizationFields: [
      "consentRecordId",
      "subRef",
      "purpose",
      "granted",
      "version",
      "source",
      "channel",
      "capturedAt",
      "withdrawnAt",
      "suppressionHash",
    ],
    minimizationRule:
      "Keyed refs and hashes only where possible; outbox carries keyed subRef (no sub/phone/e-mail); suppression is a keyed hash of phone/e-mail.",
    retentionProposed:
      "Append-only consent evidence; no purge period found for ConsentRecord/GrowthVisitorConsent (S12 M6, §7).",
    retentionTrigger: "Not set (no approved period).",
    retentionNote: "Append-only triggers refuse UPDATE/DELETE; no purge exists.",
    clinicRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.BRANCH_MANAGER, R.RECEPTIONIST, R.PHYSICIAN, R.NURSE],
    roleNote:
      "Proposed Clinic roles that capture or read patient consent/preferences; all writes remain patient-scoped and audited.",
    audit: {
      required: true,
      requirement:
        "Append-only ConsentRecord and same-transaction outbox; Clinic consent capture is audited; STOP/opt-out audited.",
      observedEvidence: ["PATIENT_CONSENT_CAPTURED", "PatientConsentGranted", "PatientConsentUpdated"],
    },
    controllers: ["CLINIC", "KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M6`, "Docs/PATIENT_CONSENT.md", "Docs/MESSAGING_CONSENT.md"],
  }),
  defineDataUseItem({
    id: "M7",
    dataCategory:
      "Growth attribution (GrowthTouchpoint, GrowthAttributionDecision, GrowthEvent, BookingIntent.acquisitionOrigin)",
    purpose: "Attribution for commission provenance/reporting, funnel measurement and fraud signals",
    purposes: ["ATTRIBUTION", "ANALYTICS"],
    proposedLawfulBasis:
      "Visitor consent for analytics measurement and legitimate interest in commission integrity — proposed, not approved",
    lawfulBasisNote:
      "Analytics measurement consent exists for visitors; written attribution decisions outlive the person; active attribution policy approval NEEDS_HUMAN (S12 M7).",
    consentRules: [
      {
        purpose: "ATTRIBUTION",
        consentKind: "ANALYTICS_MEASUREMENT",
        note: "Visitor ANALYTICS_MEASUREMENT consent; withdrawal filters touches recorded before the latest withdrawal from new attribution.",
      },
      {
        purpose: "ANALYTICS",
        consentKind: "ANALYTICS_MEASUREMENT",
        note: "Visitor-linked processing requires the analytics consent; aggregate reporting is M8.",
      },
    ],
    consentNote:
      "Withdrawal stops new visitor-linked processing; it does not recompute written decisions. Signed provider-led evidence is not a consent basis.",
    minimizationFields: [
      "visitorKey",
      "subRef",
      "ipHash",
      "utm",
      "lt",
      "acquisitionOrigin",
      "attributionDecisionId",
      "policyVersion",
    ],
    minimizationRule:
      "Keyed hashes/random visitor keys; IP hash blanked after 24 h; decision snapshots carry no personal data; events are allowlisted facts.",
    retentionProposed:
      "PROPOSED defaults (not approved): IP hash blanked 24 h; unlinked touches 13 months; decision-cited touches 25 months; decisions append-only and not purged (S12 M7, §7).",
    retentionTrigger: "Not approved; proposed triggers are touch age / decision citation.",
    retentionNote: "Proposed coded defaults are not a counsel-approved period and never justify disposal by this matrix.",
    clinicRoles: [],
    roleNote:
      "Growth-processor item: no Clinic staff role has standing access; marketplace growth/ops roles are out of scope for this Clinic guard.",
    audit: {
      required: true,
      requirement:
        "Append-only triggers, erasure/purge AuditLog, growth.attribution.correct audit and PatientConsentUpdated.",
      observedEvidence: ["GrowthAttributionDecision append-only trigger", "growth.attribution.correct", "PatientConsentUpdated"],
    },
    controllers: ["KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M7`, "Docs/GROWTH.md (marketplace)", "apps/api/src/growth/attribution/attribution.service.ts"],
  }),
  defineDataUseItem({
    id: "M8",
    dataCategory:
      "Growth analytics and reporting (GrowthMetricDaily, GrowthRevenueFact, attribution-model results/path snapshots, provider analytics, experiment footprints)",
    purpose: "Aggregate measurement, unit economics and experiment/lift reporting",
    purposes: ["ANALYTICS"],
    proposedLawfulBasis:
      "Legitimate interest in aggregate measurement with k-anonymity safeguards — proposed, not approved",
    lawfulBasisNote:
      "Aggregate-only k≥10 with secondary suppression; analytics/experiment flags are launch-locked; legal basis wording remains NEEDS_HUMAN (S12 M8, G11).",
    consentNote:
      "No separate consent gate at aggregate level: payloads are aggregate-only k≥10; subject withdrawal affects visitor-linked touches at M7 and erasure removes subject events.",
    minimizationFields: ["metricDate", "metricKey", "value", "dimension", "kAnonymityFloor", "suppressionApplied"],
    minimizationRule:
      "Aggregate-only; k≥10 with secondary suppression; visitor-stream rows never carry specialty/provider/doctor/branch/city/district; arms below 10 suppressed.",
    retentionProposed:
      "Aggregates/rollups stay; events purge 25 months (PROPOSED); experiment exposures erased with subject and purged 13 months; attribution-model results retention UNKNOWN (S12 M8, §7).",
    retentionTrigger: "Not approved; proposed event purge age 25 months.",
    retentionNote: "Aggregate state is not subject to a single approved retention period; no disposal is authorized by this matrix.",
    clinicRoles: [],
    roleNote:
      "Growth-processor item: no Clinic staff role has standing access; marketplace ops/finance read under their own role gates.",
    audit: {
      required: true,
      requirement:
        "Role gates, signed partner authentication with own-org scope, k-anonymity assertions, erasure/purge audit.",
      observedEvidence: ["growth-analytics role/partner gates", "kanon k≥10 tests"],
    },
    controllers: ["KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M8`, "Docs/GROWTH.md (marketplace)", "apps/api/src/growth/analytics"],
  }),
  defineDataUseItem({
    id: "M9",
    dataCategory:
      "Campaigns, lifecycle journeys, marketing messages and Clinic marketplace-invitation permission/mint records",
    purpose:
      "Campaign planning/approval, lifecycle marketing and consent-based marketplace invitations; no external ad spend",
    purposes: ["MARKETING_MESSAGING", "MARKETPLACE_ACQUISITION"],
    proposedLawfulBasis:
      "Explicit marketing consent for messages and separate patient invitation permission; programme flags are launch-locked — proposed, not approved",
    lawfulBasisNote:
      "Marketing messaging requires marketing flag + per-channel marketing consent + suppression; Clinic acquisition flag is launch-locked behind counsel/pilot/template gates (NEEDS_HUMAN).",
    consentRules: [
      {
        purpose: "MARKETING_MESSAGING",
        consentKind: CONSENT_PURPOSE_MESSAGING_MARKETING,
        note: "Per-channel marketing consent, no opt-out/suppression, quiet hours/caps; one purpose per template.",
      },
      {
        purpose: "MARKETPLACE_ACQUISITION",
        consentKind: "MARKETPLACE_INVITATION_PERMISSION",
        note: "Patient invitation permission must be AUTHORIZED before a claim can be minted; live send remains hard-blocked until counsel enablement.",
      },
    ],
    consentNote:
      "Marketing messages require per-channel consent; marketplace invitations are optional, never required for care, and permission/mint/send are separate steps. Clinic send() is hard-blocked.",
    minimizationFields: [
      "campaignId",
      "templateId",
      "purpose",
      "decision",
      "patientRef",
      "channel",
      "consentState",
      "suppressionState",
      "inviteId",
      "inviteState",
    ],
    minimizationRule:
      "Campaign audiences are allowlisted lifecycle segments; optional purposes never carry clinical/financial data; Clinic activation claim is PHI-free; event payloads carry ids/times only.",
    retentionProposed:
      "LifecycleMessageDecision 24 months (PROPOSED); campaign/creative/spend retention UNKNOWN; invitation rows follow their state/expiry; no approved period (S12 M9, §7).",
    retentionTrigger: "Not approved; proposed lifecycle decision age 24 months.",
    retentionNote: "No approved retention period exists for campaigns or invitation records.",
    clinicRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.BRANCH_MANAGER, R.RECEPTIONIST],
    roleNote:
      "Clinic side of M9 only: the four invitation staff roles (same set as ADR-110 invitation API). Marketplace growth roles are not Clinic roles and cannot pass this guard; every other Clinic role is denied.",
    audit: {
      required: true,
      requirement:
        "Campaign transition/audit, append-only LifecycleMessageDecision, and acquisition permission/request/queue/fixture-dispatch audits; live send stays disabled.",
      observedEvidence: [
        "marketplace.acquisition.permission_requested",
        "marketplace.acquisition.queued_local",
        "marketplace.acquisition.fixture_dispatch",
      ],
    },
    controllers: ["CLINIC", "KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M9`, "apps/api/src/patients/acquisition-invite.controller.ts", "Docs/GROWTH.md (marketplace)"],
  }),
  defineDataUseItem({
    id: "M10",
    dataCategory:
      "Patient referrals, rewards/credit and loyalty (ReferralCode/Relationship, ReferralShare, RewardLot/LedgerEntry, RefundDestinationChoice, LoyaltyAccount/AccrualEntry)",
    purpose: "Patient referral programme, rewards/credit and loyalty points",
    purposes: ["REFERRALS_AND_REWARDS"],
    proposedLawfulBasis:
      "Programme terms and consent where required — proposed, not approved; programme flags are launch-locked",
    lawfulBasisNote:
      "Programme flags are launch-locked; legal text and price gates remain NEEDS_HUMAN (S12 M10).",
    consentNote:
      "No single Clinic consent gate recorded; referral/rewards/loyalty flags are launch-locked and amounts are zero by default; legal text gates NEEDS_HUMAN.",
    minimizationFields: [
      "referralCode",
      "relationshipRef",
      "rewardLotId",
      "ledgerEntryId",
      "amountMinor",
      "loyaltyAccountRef",
    ],
    minimizationRule:
      "Ledger/credit rows use keyed subject hashes on erasure; no referrer sees who was referred; ops read aggregates k≥10 and reviewer views carry no contact data.",
    retentionProposed:
      "Ledger/credit rows 7 years and qualification checks 24 months (PROPOSED); erasure anonymises retained ledger rows to h:<sha256>; loyalty inactivity purge period NEEDS_HUMAN (S12 M10, §7).",
    retentionTrigger: "Not approved; proposed ledger 7 years / qualification 24 months.",
    retentionNote: "No approved period; erasure anonymises but retained ledger rows remain.",
    clinicRoles: [],
    roleNote: "Growth-processor item: no Clinic staff role has standing access; marketplace ops read aggregates under their own role gates.",
    audit: {
      required: true,
      requirement:
        "Append-only ledgers and DB constraints, reward approval maker-checker, audit rows; events carry no person payload.",
      observedEvidence: ["append-only reward/credit ledgers", "reward maker-checker audit"],
    },
    controllers: ["KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M10`, "Docs/GROWTH.md (marketplace)"],
  }),
  defineDataUseItem({
    id: "M11",
    dataCategory: "Corporate programmes and HR lists; provider-sponsored promotions (projection only)",
    purpose: "Employer-funded benefits, B2B leads and provider-funded patient discounts",
    purposes: ["CORPORATE_BENEFITS"],
    proposedLawfulBasis:
      "Corporate/provider contract and frozen terms — proposed, not approved; contract/legal/tax decisions NEEDS_HUMAN",
    lawfulBasisNote:
      "Corporate terms are frozen while ACTIVE and require two-person approval + contract reference; programme flags are launch-locked (S12 M11).",
    consentNote:
      "No patient consent gate recorded: contract-based employer/provider programmes; employee leave route exists; HR lists are hashed and windowed.",
    minimizationFields: ["corporateProgramRef", "employerRef", "memberHash", "matchWindow", "counts", "ledgerRef"],
    minimizationRule:
      "HR lists are hashed and windowed; employer receives aggregate counts only via ops; no patient-credit join (keyed patientRef hash); promotion projection only.",
    retentionProposed:
      "Corporate HR list hashes deleted after match window (default 30 days, counsel to confirm); ended-account ledger 7 years NEEDS_HUMAN; promotion projection retention UNKNOWN (S12 M11, §7).",
    retentionTrigger: "Not approved; proposed HR hash match window default 30 days.",
    retentionNote: "Default match window is a coded default, not a counsel-approved period.",
    clinicRoles: [],
    roleNote: "Growth-processor item: no Clinic staff role has standing access; corporate/provider programmes are operated in Kiorly.",
    audit: {
      required: true,
      requirement: "Two-person approval, frozen terms, append-only ledger and erasure/corporate leave audit.",
      observedEvidence: ["corporate programme two-person approval audit", "growth_erase_corporate"],
    },
    controllers: ["KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M11`, "Docs/GROWTH.md (marketplace)"],
  }),
  defineDataUseItem({
    id: "M12",
    dataCategory:
      "Commission claims, statements and terms acceptance (CommissionClaim, CommissionRun/statement, Clinic connect consent termsVersion/feeSnapshot)",
    purpose: "Commission billing, collection, settlement, partner statement and agreement evidence",
    purposes: ["COMMISSION_BILLING"],
    proposedLawfulBasis: "Marketplace connect terms and contract — proposed, not approved",
    lawfulBasisNote:
      "Connect terms 2026-11 + feeAcknowledged + feeSnapshot are stored and audited; since D-AQ (25 Dec 2026) every NEW commission decision also writes an immutable evidence record (agreement id, version, integrity hash, consent reference, acceptance time) and older records are not backfilled; legal allocation NEEDS_HUMAN.",
    consentNote:
      "Not consent-based: connect terms, fee acknowledgement and commission policy version govern; no patient withdrawal applies.",
    minimizationFields: [
      "claimId",
      "commissionRunId",
      "clinicOrgRef",
      "termsVersion",
      "feeBasisMinor",
      "basisPolicyVersion",
      "rateSnapshot",
      "origin",
      "chargeStatus",
    ],
    minimizationRule:
      "Claims/statements carry ids, amounts, origin, policy/rate/terms version snapshots; partner statements are own-org only; reception never sees them.",
    retentionProposed:
      "UNKNOWN/MISSING published period for charges/claims; commission decisions append-only; agreement version link to each charge is a gap (S12 M12, G7).",
    retentionTrigger: "Not set (no approved period).",
    retentionNote: "No approved retention period for commission evidence or statements.",
    clinicRoles: [R.GROUP_ADMIN, R.CLINIC_ADMIN, R.BRANCH_MANAGER, R.FINANCE_OFFICER],
    roleNote:
      "Proposed Clinic finance/admin roles for own-organisation commission data; reception and clinical roles are not granted access.",
    audit: {
      required: true,
      requirement:
        "commission.export and partner statement read/export audited; Clinic KIORLY_COMMISSION_EXPORT; append-only decisions and statements.",
      observedEvidence: ["commission.export", "KIORLY_COMMISSION_EXPORT"],
    },
    controllers: ["CLINIC", "KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M12`, "apps/api/src/kiorly/commission-charge.service.ts", "apps/api/src/kiorly/kiorly-connect.service.ts"],
  }),
  defineDataUseItem({
    id: "M13",
    dataCategory: "Growth recommendations and AI summaries (proposal payload/evidence, AI summary)",
    purpose: "Ops recommendations (budget reallocation/pause etc.) and optional AI-assisted explanation",
    purposes: ["ANALYTICS", "AI_PROCESSING"],
    proposedLawfulBasis:
      "Legitimate interest in aggregate-only operations analytics — proposed, not approved",
    lawfulBasisNote:
      "Aggregate-only k≥10 payload/evidence/summary; closed kind vocabulary; real model mode gated; mock model default (S12 M13).",
    consentNote:
      "No patient consent gate recorded because stored payloads/evidence/summaries are aggregate-only; no identifiers or audience keys reach a model.",
    minimizationFields: ["proposalId", "kind", "aggregatePayload", "evidence", "summary", "decision"],
    minimizationRule:
      "assertAggregateOnly k≥10 on payload/evidence/summary; closed kind vocabulary; identifiers/audience keys never reach a model.",
    retentionProposed:
      "Proposals/evidence are immutable and nothing is deleted; retention period UNKNOWN (S12 M13, §7).",
    retentionTrigger: "Not set (no approved period).",
    retentionNote: "Immutable proposals/evidence have no purge and no approved retention period.",
    clinicRoles: [],
    roleNote: "Growth-processor item: no Clinic staff role has standing access; marketplace ops reviewers only.",
    audit: {
      required: true,
      requirement:
        "Evidence is immutable; decisions are recorded; reject requires a reason; aggregate-only guard is tested.",
      observedEvidence: ["recommendation decision audit", "assertAggregateOnly tests"],
    },
    controllers: ["KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M13`, "apps/api/src/growth/recommendations"],
  }),
  defineDataUseItem({
    id: "M14",
    dataCategory:
      "Fraud signals, cases and identity lookup (GrowthFraudSignal, FraudCase/Signal/DecisionLog, referral check rows, visit times)",
    purpose: "Fraud/abuse scoring and review",
    purposes: ["FRAUD_PREVENTION"],
    proposedLawfulBasis:
      "Legitimate interest / legal obligation for fraud prevention — proposed, not approved (legal basis NEEDS_HUMAN)",
    lawfulBasisNote:
      "Hashes and keyed refs; rules shadow by default; identity lookup requires the dpo role and a written reason; legal basis/retention NEEDS_HUMAN (S12 M14).",
    consentNote:
      "Not consent-based: fraud/abuse review rests on a legal basis that is still NEEDS_HUMAN; identity lookup is role- and reason-gated.",
    minimizationFields: [
      "signalId",
      "caseId",
      "subjectHash",
      "ruleKey",
      "score",
      "decisionLog",
      "identityLookupRef",
    ],
    minimizationRule:
      "Hashes/keyed refs by default; identity lookup only for dpo role with written reason; two-person rule on money reversal.",
    retentionProposed:
      "GrowthFraudSignal purged 13 months (PROPOSED); FraudCase append-only and NOT deleted on erasure; FraudDecisionLog append-only; retention/legal basis NEEDS_HUMAN (S12 M14, §7).",
    retentionTrigger: "Not approved; proposed signal age 13 months.",
    retentionNote: "Fraud cases survive subject erasure and have no approved retention period.",
    clinicRoles: [],
    roleNote: "Growth-processor item: no Clinic staff role has standing access; marketplace ops/dpo roles only.",
    audit: {
      required: true,
      requirement:
        "Append-only FraudDecisionLog, identity lookup audit row and two-person rule on money reversal.",
      observedEvidence: ["FraudDecisionLog append-only trigger", "dpo identity lookup audit"],
    },
    controllers: ["KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M14`, "Docs/GROWTH.md (marketplace)"],
  }),
  defineDataUseItem({
    id: "M15",
    dataCategory:
      "Cross-product continuity and adoption aggregates (CrossProductContinuity/EntryPoint, GrowthContinuityHint, adoption-signal snapshot, provider analytics)",
    purpose: "Link a Clinic visit to a later pharmacy/lab/nurse order for measurement; standalone adoption aggregates",
    purposes: ["CROSS_PRODUCT_CONTINUITY"],
    proposedLawfulBasis:
      "Patient CROSS_PRODUCT_CONTINUITY consent plus visit-summary share — proposed, not approved",
    lawfulBasisNote:
      "Consent history/withdrawal and keyed 32-hex fact refs; consumer reads type + ids only; adoption aggregates carry no patient/staff identifiers (S12 M15).",
    consentRules: [
      {
        purpose: "CROSS_PRODUCT_CONTINUITY",
        consentKind: "CROSS_PRODUCT_CONTINUITY",
        note: "CROSS_PRODUCT_CONTINUITY consent plus visit-summary share (M5); hints are keyed and expire.",
      },
    ],
    consentNote:
      "Requires CROSS_PRODUCT_CONTINUITY consent and a visit-summary share; withdrawal/erasure applies; no patient/staff identifiers in adoption aggregates.",
    minimizationFields: [
      "continuityRef",
      "entryPointRef",
      "visitSummaryConsentRef",
      "hintRef",
      "aggregateSignals",
    ],
    minimizationRule:
      "Keyed 32-hex fact refs; consumer reads type + ids only; aggregates carry no patient/staff identifiers; market-admin scope for Clinic/Nurse admin signals.",
    retentionProposed:
      "Hints purged after 30 days; entry points hard-purged 60 days after expiry; continuity append-only and erased with subject; adoption snapshot retention UNKNOWN (S12 M15, §7).",
    retentionTrigger: "Not approved; coded hint 30 days / entry point 60 days after expiry.",
    retentionNote: "Some coded purges exist in the marketplace, but no counsel-approved retention schedule is recorded.",
    clinicRoles: [],
    roleNote: "Growth-processor item: no Clinic staff role has standing access; consumer reads type + ids only.",
    audit: {
      required: true,
      requirement:
        "Append-only triggers/CHECKs, cross-product no-clinical-data guard, consent history/withdrawal and erasure audit.",
      observedEvidence: ["CrossProductContinuity append-only trigger", "cross-product-no-clinical-data guard"],
    },
    controllers: ["KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M15`, "Docs/GROWTH.md (marketplace)"],
  }),
  defineDataUseItem({
    id: "M16",
    dataCategory:
      "Exports and downloaded copies: Clinic reports/accountant/FHIR/tenant export, commission statements/CSV, growth analytics export, corporate report export, disconnect obligations CSV",
    purpose:
      "Reporting, accounting, statutory/patient access, commission statements and disconnect checklist",
    purposes: ["EXPORT_AND_REPORTING", "DATA_SUBJECT_REQUEST"],
    proposedLawfulBasis:
      "Role/RBAC and subscription access; legal obligation for statutory exports and patient access rights — proposed, not approved",
    lawfulBasisNote:
      "Exports rest on role/RBAC + subscription + tenant scope today; D-51 pins report-export role/field/audit controls; no export-purpose consent check exists (S22 §3.10).",
    consentNote:
      "No read-time consent gate exists on exports today: access rests on role/RBAC, subscription and tenant scope; exported copies cannot be revoked or remotely wiped.",
    minimizationFields: [
      "exportType",
      "format",
      "tenantId",
      "actorId",
      "role",
      "rowCount",
      "period",
      "rowsRedacted",
      "generatedAt",
    ],
    minimizationRule:
      "D-51 export-control matrix: only declared fields per export type; patient identifiers are dropped unless the viewer is owner or holds a patient-record role; only xlsx/pdf allowed for RP-02.",
    retentionProposed:
      "Exported copies cannot be revoked or remotely wiped; 72 h bearer tokens; artifacts may remain on disk; no approved retention period for exported artifacts (S12 M16, S12-EXP).",
    retentionTrigger: "Not set (no approved period); downloaded copies are outside recall.",
    retentionNote: "Limits apply at issuance only; role change/session revoke does not retract a downloaded copy.",
    clinicRoles: [
      R.GROUP_ADMIN,
      R.GROUP_SUPERVISOR,
      R.BRANCH_MANAGER,
      R.CLINIC_ADMIN,
      R.FINANCE_OFFICER,
      R.PHYSICIAN,
      R.HR_OFFICER,
    ],
    roleNote:
      "Proposed Clinic export roles for reports/accounting/statutory/patient-access exports (reports nav roles incl. owner/admin/finance; narrower per D-51 export surface). NURSE, RECEPTIONIST, CALL_CENTER, CLINIC_ASSISTANT, SALES_REP and PLATFORM_SUPER_ADMIN are not granted standing export access.",
    audit: {
      required: true,
      requirement:
        "Every export writes an audit event with actor/role/scope/row count; D-51 added reports.export_downloaded to RP-02; accountant/FHIR/tenant/commission exports carry their own audit actions.",
      observedEvidence: ["reports.export_downloaded", "tenant.export.ready", "FHIR_EXPORT", "commission.export"],
    },
    controllers: ["CLINIC", "KIORLY_MARKETPLACE"],
    sourceRefs: [`${S12} M16`, "S22_EXPORTED_COPY_LIMITS", "apps/api/src/reports/export-control-matrix.ts", "Docs/CM09_RETENTION_LEGAL_HOLD.md"],
  }),
];

/** Frozen register: id → row. Lookup of an unknown id returns null (default deny in `decideDataUse`). */
export const DATA_USE_MATRIX: Readonly<Record<DataUseItemId, DataUseItem>> = Object.freeze(
  Object.fromEntries(ROWS.map((row) => [row.id, row])) as Record<DataUseItemId, DataUseItem>,
);

export function getDataUseItem(id: string): DataUseItem | null {
  return (DATA_USE_MATRIX as Readonly<Record<string, DataUseItem | undefined>>)[id] ?? null;
}

export function isDataUsePurpose(value: string): value is DataUsePurpose {
  return (DATA_USE_PURPOSES as readonly string[]).includes(value);
}

export type ApprovalEvidence = {
  readonly itemId: DataUseItemId;
  readonly approver: ExternalApprover;
  readonly decision: "APPROVED" | "REJECTED";
  /** Reference to the signed, dated approval record (e.g. DPO sign-off register row). Required for APPROVED. */
  readonly reference: string;
  /** ISO-8601 date/time the owner signed. Required for APPROVED. */
  readonly decidedAt: string;
};

export type ApprovalRegister = readonly ApprovalEvidence[];

/**
 * The production register of recorded external approvals. Intentionally EMPTY: no DPO, legal or
 * product-owner approval of the M1–M16 matrix is recorded in code or docs at this revision, so nothing
 * is fabricated and REAL_DATA activation stays blocked. Recording an approval is a reviewed code change
 * that appends a signed, dated entry here (never an environment variable, request field or default).
 */
export const RECORDED_EXTERNAL_APPROVAL_EVIDENCE: ApprovalRegister = Object.freeze([]);

function validApprovalEvidence(entry: ApprovalEvidence): boolean {
  if (!entry || entry.decision !== "APPROVED") return false;
  if (typeof entry.reference !== "string" || entry.reference.trim().length < 3) return false;
  if (typeof entry.decidedAt !== "string" || Number.isNaN(Date.parse(entry.decidedAt))) return false;
  if (!(EXTERNAL_APPROVERS as readonly string[]).includes(entry.approver)) return false;
  return (DATA_USE_MATRIX_ITEM_IDS as readonly string[]).includes(entry.itemId);
}

/** Which of DPO / LEGAL / PRODUCT_OWNER are still missing a valid APPROVED entry for this item. */
export function missingExternalApprovers(
  itemId: string,
  evidence: ApprovalRegister = RECORDED_EXTERNAL_APPROVAL_EVIDENCE,
): ExternalApprover[] {
  const row = getDataUseItem(itemId);
  if (!row) return [...EXTERNAL_APPROVERS];
  const approved = new Set<ExternalApprover>();
  for (const entry of evidence ?? []) {
    if (entry && entry.itemId === row.id && validApprovalEvidence(entry)) approved.add(entry.approver);
  }
  return EXTERNAL_APPROVERS.filter((owner) => !approved.has(owner));
}

/** Real-data activation is allowed for an item only when all three external approvals have signed evidence. */
export function isRealDataActivationAllowed(
  itemId: string,
  evidence: ApprovalRegister = RECORDED_EXTERNAL_APPROVAL_EVIDENCE,
): boolean {
  return missingExternalApprovers(itemId, evidence).length === 0;
}

export type DataUsePrincipal = Pick<JwtUser, "role" | "additionalRoles" | "isTenantOwner">;

export type DataUseRequest = {
  readonly itemId: string;
  readonly purpose: string;
  readonly dataMode: string;
  readonly principal?: DataUsePrincipal | null;
  /** Consent kinds recorded/granted for this patient/subject in the caller's scope. Absent = none granted. */
  readonly consentsGranted?: readonly string[];
  /** Signed approval register. Production callers omit it so the empty RECORDED_EXTERNAL_APPROVAL_EVIDENCE applies. */
  readonly approvalEvidence?: ApprovalRegister;
};

export type DataUseDenialCode =
  | "UNKNOWN_ITEM"
  | "PURPOSE_NOT_ALLOWED"
  | "UNKNOWN_DATA_MODE"
  | "ROLE_NOT_ALLOWED"
  | "EXTERNAL_APPROVAL_PENDING"
  | "CONSENT_REQUIRED";

export type DataUseAllowed = {
  readonly allowed: true;
  readonly itemId: DataUseItemId;
  readonly purpose: DataUsePurpose;
  readonly dataMode: DataUseMode;
  readonly audit: AuditRequirement;
  readonly minimizationFields: readonly string[];
  readonly retention: RetentionPolicy;
  readonly matrixVersion: typeof DATA_USE_MATRIX_VERSION;
};

export type DataUseDenied = {
  readonly allowed: false;
  readonly code: DataUseDenialCode;
  readonly reason: string;
  readonly itemId: string;
  readonly purpose?: string;
  readonly missingApprovers?: readonly ExternalApprover[];
  readonly missingConsents?: readonly string[];
};

export type DataUseDecision = DataUseAllowed | DataUseDenied;

function denyDataUse(
  code: DataUseDenialCode,
  reason: string,
  itemId: string,
  extra: Pick<DataUseDenied, "purpose" | "missingApprovers" | "missingConsents"> = {},
): DataUseDenied {
  return { allowed: false, code, reason, itemId, ...extra };
}

/**
 * Pure, fail-closed data-use resolver. See the file header for the check order. Any absent/unknown input
 * denies; a denial never grants and never falls through to an allow.
 */
export function decideDataUse(request: DataUseRequest): DataUseDecision {
  const row = request ? getDataUseItem(request.itemId) : null;
  if (!row) {
    return denyDataUse("UNKNOWN_ITEM", `Unknown data-use item "${request?.itemId ?? ""}" (default deny).`, String(request?.itemId ?? ""));
  }
  const purpose = request.purpose;
  if (!isDataUsePurpose(purpose) || !row.purposes.includes(purpose)) {
    return denyDataUse(
      "PURPOSE_NOT_ALLOWED",
      `Purpose "${purpose}" is not on the allowlist for ${row.id} (purpose limitation).`,
      row.id,
      { purpose: String(purpose ?? "") },
    );
  }
  const dataMode = request.dataMode;
  if (dataMode !== "SYNTHETIC" && dataMode !== "REAL_DATA") {
    return denyDataUse(
      "UNKNOWN_DATA_MODE",
      `Data mode "${String(dataMode)}" is not SYNTHETIC or REAL_DATA (default deny).`,
      row.id,
      { purpose },
    );
  }
  const principal = request.principal;
  if (!principal || typeof principal !== "object") {
    return denyDataUse("ROLE_NOT_ALLOWED", `No authenticated principal for ${row.id}.`, row.id, { purpose });
  }
  const heldRoles = effectiveRoles(principal);
  if (heldRoles.includes(R.PLATFORM_SUPER_ADMIN) || heldRoles.includes(R.SALES_REP)) {
    return denyDataUse(
      "ROLE_NOT_ALLOWED",
      `Platform-only role held by the principal; ${row.id} never grants Clinic data-use access to it.`,
      row.id,
      { purpose },
    );
  }
  if (row.roleClassification.clinicRoles.length === 0 || !hasAnyRoleInSet(principal, new Set(row.roleClassification.clinicRoles))) {
    return denyDataUse(
      "ROLE_NOT_ALLOWED",
      `Role(s) ${heldRoles.join(",") || "(none)"} are not classified for ${row.id}.`,
      row.id,
      { purpose },
    );
  }
  if (dataMode === "REAL_DATA") {
    const missingApprovers = missingExternalApprovers(row.id, request.approvalEvidence ?? RECORDED_EXTERNAL_APPROVAL_EVIDENCE);
    if (missingApprovers.length > 0) {
      return denyDataUse(
        "EXTERNAL_APPROVAL_PENDING",
        `REAL_DATA activation of ${row.id} is blocked until DPO, LEGAL and PRODUCT_OWNER approvals are recorded; missing: ${missingApprovers.join(", ")}.`,
        row.id,
        { purpose, missingApprovers },
      );
    }
  }
  const missingConsents = [
    ...new Set(
      row.consent.rules
        .filter((rule) => rule.purpose === purpose)
        .map((rule) => rule.consentKind)
        .filter((kind) => !(request.consentsGranted ?? []).includes(kind)),
    ),
  ];
  if (missingConsents.length > 0) {
    return denyDataUse(
      "CONSENT_REQUIRED",
      `${row.id} purpose ${purpose} requires consent: ${missingConsents.join(", ")}.`,
      row.id,
      { purpose, missingConsents },
    );
  }
  return {
    allowed: true,
    itemId: row.id,
    purpose,
    dataMode,
    audit: row.audit,
    minimizationFields: row.minimization.fields,
    retention: row.retention,
    matrixVersion: DATA_USE_MATRIX_VERSION,
  };
}

/** Throwing wrapper for a data path. Denials are 403 with a stable `code` (and `errorCode` alias). */
export function assertDataUseAllowed(request: DataUseRequest): DataUseAllowed {
  const decision = decideDataUse(request);
  if (!decision.allowed) {
    throw new ForbiddenException({
      code: decision.code,
      errorCode: decision.code,
      message: `Data-use denied (${decision.code}): ${decision.reason}`,
      itemId: decision.itemId,
      ...(decision.purpose !== undefined ? { purpose: decision.purpose } : {}),
      ...(decision.missingApprovers ? { missingApprovers: decision.missingApprovers } : {}),
      ...(decision.missingConsents ? { missingConsents: decision.missingConsents } : {}),
    });
  }
  return decision;
}

export type ApprovedRetentionPeriod = {
  readonly months: number;
  /** Signer/reference of the counsel/DPO approval. A blank or missing signer is ignored (retain). */
  readonly approvedBy: string;
  /** ISO date the period was approved. Invalid or missing dates are ignored (retain). */
  readonly approvedAt: string;
};

export type ApprovedRetentionRegister = Readonly<Partial<Record<DataUseItemId, ApprovedRetentionPeriod>>>;

export type RetentionDecision = {
  readonly itemId: string;
  readonly action: "RETAIN" | "ELIGIBLE_FOR_DISPOSAL";
  readonly reason:
    | "UNKNOWN_ITEM"
    | "NO_APPROVED_PERIOD"
    | "LEGAL_HOLD"
    | "INVALID_INPUT"
    | "WITHIN_PERIOD"
    | "PERIOD_ELAPSED";
  readonly approvedMonths: number | null;
};

const MEAN_MONTH_DAYS = 30.4375;

/**
 * Pure retention decision. With no approved period (the default for every row, and always when the
 * register argument is omitted) every record is RETAIN. A proposed/coded period on the row is never
 * enforced. Even an approved period yields only ELIGIBLE_FOR_DISPOSAL — never a deletion here — and a
 * legal hold always wins.
 */
export function decideRetention(
  itemId: string,
  input: {
    readonly ageDays: number;
    readonly legalHold?: boolean;
    readonly approvedPeriods?: ApprovedRetentionRegister;
  },
): RetentionDecision {
  const row = getDataUseItem(itemId);
  if (!row) return { itemId, action: "RETAIN", reason: "UNKNOWN_ITEM", approvedMonths: null };
  if (!input || typeof input.ageDays !== "number" || !Number.isFinite(input.ageDays) || input.ageDays < 0) {
    return { itemId: row.id, action: "RETAIN", reason: "INVALID_INPUT", approvedMonths: null };
  }
  const period = input.approvedPeriods?.[row.id];
  const validPeriod =
    period &&
    Number.isInteger(period.months) &&
    period.months > 0 &&
    typeof period.approvedBy === "string" &&
    period.approvedBy.trim().length > 0 &&
    typeof period.approvedAt === "string" &&
    !Number.isNaN(Date.parse(period.approvedAt))
      ? period
      : null;
  if (!validPeriod) {
    return { itemId: row.id, action: "RETAIN", reason: "NO_APPROVED_PERIOD", approvedMonths: null };
  }
  if (input.legalHold === true) {
    return { itemId: row.id, action: "RETAIN", reason: "LEGAL_HOLD", approvedMonths: validPeriod.months };
  }
  if (input.ageDays < validPeriod.months * MEAN_MONTH_DAYS) {
    return { itemId: row.id, action: "RETAIN", reason: "WITHIN_PERIOD", approvedMonths: validPeriod.months };
  }
  return { itemId: row.id, action: "ELIGIBLE_FOR_DISPOSAL", reason: "PERIOD_ELAPSED", approvedMonths: validPeriod.months };
}

/**
 * Minimisation: project a record onto the item's declared field allowlist. Unknown items and non-object
 * inputs return `{}`; fields outside the allowlist are dropped (never copied). The input is not mutated.
 */
export function minimizeData<T extends Record<string, unknown>>(itemId: string, record: T | null | undefined): Partial<T> {
  const row = getDataUseItem(itemId);
  if (!row || !record || typeof record !== "object" || Array.isArray(record)) return {};
  const allowed = new Set(row.minimization.fields);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (allowed.has(key)) out[key] = value;
  }
  return out as Partial<T>;
}
