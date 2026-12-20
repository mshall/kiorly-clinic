import { apiGet, apiPatch, apiPost } from "@/lib/http";

export type OnboardingStepKey =
  | "clinic_profile"
  | "clinic_logo"
  | "working_hours"
  | "appointment_types"
  | "doctor_availability"
  | "invite_receptionist"
  | "whatsapp_reminders"
  | "import_patients"
  | "first_appointment"
  | "first_check_in"
  | "kiorly_profile"
  | "doctor_verification"
  | "connect_kiorly"
  | "growth_links"
  | "nurse_verification"
  | "nurse_zones"
  | "nurse_services"
  | "nurse_prices"
  | "nurse_availability"
  | "nurse_safety_contact";

export type OnboardingStatus = "pending" | "done" | "skipped";

export type OnboardingEntityDto = { id: string; nameEn: string; nameAr: string; status: OnboardingStatus; href: string };

export type OnboardingStepDto = {
  key: OnboardingStepKey;
  order: number;
  required: boolean;
  /** Always false: completion is computed on the server from real data. */
  manual: boolean;
  scope: "org" | "clinic";
  status: OnboardingStatus;
  completedAt: string | null;
  href: string;
  whoCan: string[];
  canPerform: boolean;
  /** false = not included in the current plan (shown as an upgrade, excluded from progress). */
  available: boolean;
  entities: OnboardingEntityDto[] | null;
  doneCount: number;
  totalCount: number;
};

export type OnboardingProgressDto = {
  steps: OnboardingStepDto[];
  completedAt: string | null;
  activatedAt: string | null;
  activationJustAchieved: boolean;
  celebrateActivation: boolean;
  primaryClinicId: string | null;
  edition: "CLINIC" | "NURSE";
  progressPercent: number;
  overallPercent: number;
  doneUnits: number;
  totalUnits: number;
  allDone: boolean;
  nextKey: OnboardingStepKey | null;
  nextHref: string | null;
  dismissedAt: string | null;
  entityCount: number;
  /** E09 / ADR-109 policy advice from the shared provider-onboarding engine (informative; CR-01 stays authoritative). */
  providerPolicy?: {
    policyVersion: string;
    countryCode: string;
    vertical: string;
    operatingMode: string;
    organizationType: string;
    documents: Array<{ key: string; kind: string; required: boolean }>;
    credentials: Array<{ key: string; kind: string; required: boolean; registry?: string }>;
    activationGates: Record<string, boolean>;
    risk: { tier: string; reasons: string[]; forceManualReview: boolean };
    straightThroughEligible: boolean;
    productionVerificationRequired: true;
  };
  /** Wave 3 (clinic.onboarding_engine): the organisation's onboarding record from the shared engine. Absent while OFF. */
  application?: {
    applicationId: string;
    status: string;
    tasks: Array<{ key: string; kind: "DOCUMENT" | "CREDENTIAL"; mandatory: boolean; status: string }>;
    gates: Record<string, boolean>;
    restrictedCapabilities: string[];
    platformMirror: "MOCK" | "LIVE";
    /** Kiorly's server-side decision (OB-11) as last read. */
    platform: { applicationId: string | null; gates: Array<{ gate: string; open: boolean; blockedBy?: string[]; evaluatedAt: string }>; syncedAt: string | null; error: string | null };
  };
};

export function fetchOnboardingProgress() {
  return apiGet<OnboardingProgressDto>("/api/v1/onboarding");
}

/** Only optional steps can be skipped; completion is never ticked by hand. */
export function skipOnboardingStep(key: OnboardingStepKey, entityId?: string) {
  return apiPatch<OnboardingProgressDto>(`/api/v1/onboarding/steps/${key}`, { action: "skip", entityId });
}

export function dismissOnboarding() {
  return apiPost<OnboardingProgressDto>("/api/v1/onboarding/dismiss", {});
}

/** E09 document-intelligence fixture — advisory only; never verifies a clinician credential. */
export function analyseOnboardingDocument(body: {
  documentRef: string;
  mimeType: string;
  byteLength: number;
  label?: string;
}) {
  return apiPost<{
    recommendation: string;
    quality: string;
    classification: string;
    decisionRequired: true;
    advisory: true;
  }>("/api/v1/onboarding/document-intelligence", body);
}
