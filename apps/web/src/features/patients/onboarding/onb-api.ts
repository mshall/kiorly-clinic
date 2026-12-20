import { apiGet, apiPost, apiPut } from "@/lib/http";

export const FLAG_WHATSAPP_ONBOARDING = "patients.whatsapp_onboarding";
export const FLAG_ONBOARDING_ANALYTICS = "patients.onboarding_analytics";

export type InviteChannel = "WHATSAPP" | "SMS" | "EMAIL";
export type InviteStatus = "QUEUED" | "SENT" | "DELIVERED" | "FAILED" | "OPENED" | "COMPLETED" | "EXPIRED";

export type InviteDto = {
  id: string; clinicId: string; channel: InviteChannel; status: InviteStatus; locale: string; appointmentId: string | null; contact: string;
  channelsTried: string[]; failureCode: string | null; reminderCount: number; expiresAt: string; createdAt: string;
  sentAt: string | null; deliveredAt: string | null; openedAt: string | null; completedAt: string | null;
};

export type CreateInviteInput = { appointmentId?: string; patientId?: string; phone?: string; email?: string; clinicId?: string; channel: InviteChannel; locale: "ar" | "en"; expiresInHours: number };

export const createInvite = (b: CreateInviteInput) => apiPost<InviteDto & { skipped: Array<{ channel: string; reason: string }> }>("/api/v1/patients/registration/invites", b);
export const listInvites = (q: { appointmentId?: string; clinicId?: string } = {}) => {
  const p = new URLSearchParams();
  if (q.appointmentId) p.set("appointmentId", q.appointmentId);
  if (q.clinicId) p.set("clinicId", q.clinicId);
  const s = p.toString();
  return apiGet<{ items: InviteDto[] }>(`/api/v1/patients/registration/invites${s ? `?${s}` : ""}`);
};

export type InviteTemplate = { kind: "invite" | "reminder" | "completed"; channel: InviteChannel; bodyEn: string; bodyAr: string; subjectEn: string | null; subjectAr: string | null };
export const listInviteTemplates = () => apiGet<{ wordingStatus: string; placeholders: string[]; items: InviteTemplate[] }>("/api/v1/patients/registration/invite-templates");
export const putInviteTemplate = (b: Omit<InviteTemplate, "subjectEn" | "subjectAr"> & { subjectEn?: string; subjectAr?: string }) => apiPut<{ items: InviteTemplate[] }>("/api/v1/patients/registration/invite-templates", b);

// ---- analytics
export type Analytics = {
  range: { from: string; to: string; timezone: string };
  clinicId: string | null;
  totals: { started: number; completed: number; createdPatients: number; reusedExisting: number; abandoned: number; failed: number };
  registrations: number;
  byChannel: Array<{ channel: string; started: number; completed: number; created: number; abandoned: number; failed: number; completionRate: number | null }>;
  byBranch: Array<{ clinicId: string | null; name: string | null; created: number; completed: number }>;
  completionRate: number | null;
  abandonmentRate: number | null;
  duration: { count: number; avgMs: number | null; p50Ms: number | null; p95Ms: number | null };
  duplicateDetection: { evaluated: number; flagged: number; rate: number | null; confirmed: number; confirmedRate: number | null };
  correction: { evaluated: number; corrected: number; rate: number | null };
  qr: { started: number; completed: number; completionRate: number | null };
  whatsapp: { invitesCreated: number; sent: number; delivered: number; opened: number; completed: number; expired: number; failed: number; conversionRate: number | null };
  origin: { kiorly: number; standalone: number; unknown: number };
  import: { created: number; skippedDuplicates: number; failed: number; successRate: number | null };
};
export const getAnalytics = (q: { from?: string; to?: string; clinicId?: string }) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v) p.set(k, v);
  const s = p.toString();
  return apiGet<Analytics>(`/api/v1/patients/onboarding/analytics${s ? `?${s}` : ""}`);
};

export type WizardEvent = { channel: "MANUAL" | "ID_SCAN" | "VOICE"; stage: "STARTED" | "COMPLETED" | "ABANDONED" | "FAILED"; clinicId?: string; durationMs?: number; matchOutcome?: string; corrected?: boolean; duplicateConfirmed?: boolean; created?: boolean };
export const postWizardEvent = (e: WizardEvent) => apiPost<{ recorded: boolean }>("/api/v1/patients/onboarding/events", e);

// ---- relationships
export type DelegationScope = "BOOK_APPOINTMENTS" | "VIEW_RECORDS" | "GIVE_CONSENT" | "PAY" | "COLLECT_PRESCRIPTION" | "RECEIVE_RESULTS" | "RECEIVE_DELIVERY" | "CONTACT_IN_EMERGENCY";
export type RelationshipRole = "PARENT" | "LEGAL_GUARDIAN" | "CAREGIVER" | "SPOUSE" | "CHILD" | "REPRESENTATIVE" | "EMERGENCY_CONTACT" | "PRESCRIPTION_COLLECTOR";
export const DELEGATION_SCOPES: DelegationScope[] = ["BOOK_APPOINTMENTS", "VIEW_RECORDS", "GIVE_CONSENT", "PAY", "COLLECT_PRESCRIPTION", "RECEIVE_RESULTS", "RECEIVE_DELIVERY", "CONTACT_IN_EMERGENCY"];
export const UI_ROLES: RelationshipRole[] = ["LEGAL_GUARDIAN", "PARENT", "CAREGIVER", "EMERGENCY_CONTACT", "PRESCRIPTION_COLLECTOR"];

export type RelationshipItem = {
  id: string; direction: "ACTS_FOR_THIS_PATIENT" | "THIS_PATIENT_ACTS_FOR";
  person: { id: string; mrn: string; nameEn: string; nameAr: string | null };
  roles: RelationshipRole[]; grants: Array<{ scope: DelegationScope; expiresAt?: string }>;
  status: "ACTIVE" | "REVOKED" | "ENDED" | "NOT_STARTED"; startsAt: string | null; endsAt: string | null; revokedAt: string | null;
};
export type RelationshipsDto = { patientId: string; isMinor: boolean | null; dependentTransition: { due: boolean; transitionDate: string; daysUntil: number } | null; guardianReviewDue: boolean; items: RelationshipItem[] };
export const getRelationships = (patientId: string) => apiGet<RelationshipsDto>(`/api/v1/patients/${patientId}/relationships`);
export const addRelationship = (patientId: string, b: { relatedPatientId: string; roles: RelationshipRole[]; grants: Array<{ scope: DelegationScope; expiresAt?: string }>; endsAt?: string }) => apiPost<RelationshipItem>(`/api/v1/patients/${patientId}/relationships`, b);
export const revokeRelationship = (patientId: string, linkId: string) => apiPost<{ revoked: boolean }>(`/api/v1/patients/${patientId}/relationships/${linkId}/revoke`, {});
