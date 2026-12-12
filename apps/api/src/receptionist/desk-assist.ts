import { documentIntelligence as di, zeroTouchRegistration as zt } from "@kiorex/engines";

/**
 * V5.1 desk assist (Parts 8, 9, 19): decision support for reception staff, built on the shared receptionist engines.
 * Nothing here writes: check-in and registration PLANS tell staff what to do and why; the existing front-desk and patient flows perform the action. No merge is ever performed,
 * no marketplace account is required, no document is posted or sent to any authority, and no tax or fiscal action exists in this module.
 */
export const deskAssistEnabled = (env: Record<string, string | undefined> = process.env): boolean => env.RECEPTIONIST_ASSIST_ENABLED === "true";

type DbStatus = "SCHEDULED" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
export interface ApptRow { id: string; patientId: string; tenantId: string; clinicId: string; startsAt: Date; status: DbStatus; queueTicketNumber: number | null }

const STATE: Record<DbStatus, zt.Appointment["state"]> = { SCHEDULED: "BOOKED", CONFIRMED: "BOOKED", CHECKED_IN: "CHECKED_IN", COMPLETED: "COMPLETED", CANCELLED: "CANCELLED", NO_SHOW: "NO_SHOW" };
export const toEngineAppointments = (rows: ApptRow[]): zt.Appointment[] => rows.map((r) => ({
  appointmentRef: r.id, patientRef: r.patientId, orgRef: r.tenantId, branchRef: r.clinicId, startsAt: r.startsAt.toISOString(), state: STATE[r.status],
  queue: r.queueTicketNumber != null ? `Q${r.queueTicketNumber}` : undefined,
}));

export function planCheckIn(i: { presentedPatientId: string; rows: ApptRow[]; tenantId: string; clinicId: string; now: Date; intakeFieldsMissing?: string[] }): zt.CheckInResult {
  return zt.checkIn({
    presentedPatientRef: i.presentedPatientId, candidates: toEngineAppointments(i.rows), orgRef: i.tenantId, branchRef: i.clinicId, nowIso: i.now.toISOString(),
    intakeFieldsMissing: i.intakeFieldsMissing ?? [], queueFor: () => "WAITING",
  });
}

export interface LocalPatient { id: string; phone: string; nationalId: string | null }
export interface RegistrationInput {
  today: string; channel: zt.Evidence["channel"]; phone?: string; nationalId?: string; nationalIdSeenByStaff?: boolean; contactOtpVerified?: boolean;
  subjectIsMinorOrIncapable?: boolean; guardian?: zt.Evidence["guardian"]; consent: zt.Consent; provided: string[];
}
const digits = (s: string | undefined | null) => (s ?? "").replace(/\D+/g, "");
/** Phones are compared on their last ten digits so +20 100 123 4567 and 0100 123 4567 are the same number. */
const tail10 = (s: string | undefined | null) => digits(s).slice(-10);

/** Local candidates only: the Clinic's own patients that share the presented phone or national id. Identity above that is the identity engine's job (never guessed here). */
export function planRegistrationFor(input: RegistrationInput, local: LocalPatient[]): zt.RegistrationPlan {
  const phone = tail10(input.phone), nid = digits(input.nationalId);
  const candidates: zt.Candidate[] = [];
  for (const p of local) {
    if (nid && digits(p.nationalId) === nid) candidates.push({ canonicalRef: p.id, localRecordRef: p.id, basis: "VERIFIED_NATIONAL_ID", assurance: input.nationalIdSeenByStaff ? "DOCUMENT_VERIFIED" : "NONE" });
    else if (phone && tail10(p.phone) === phone) candidates.push({ canonicalRef: p.id, localRecordRef: p.id, basis: "PHONE", assurance: input.contactOtpVerified ? "CONTACT_VERIFIED" : "NONE" });
  }
  const presentedBasis: zt.MatchBasis[] = [];
  if (nid && input.nationalIdSeenByStaff) presentedBasis.push("VERIFIED_NATIONAL_ID");
  if (phone) presentedBasis.push("PHONE");
  return zt.planRegistration({
    today: input.today,
    evidence: { channel: input.channel, presentedBasis, contactOtpVerified: !!input.contactOtpVerified, guardian: input.guardian, subjectIsMinorOrIncapable: !!input.subjectIsMinorOrIncapable },
    candidates, consent: input.consent,
    required: [{ name: "fullName", requiredFor: "ALL" }, { name: "dob", requiredFor: "ALL" }, { name: "phone", requiredFor: "BOOKING" }],
    known: [], provided: input.provided, localDuplicates: candidates.length > 1 ? candidates.map((c) => c.canonicalRef) : undefined, context: ["BOOKING"],
  });
}

/** Document intake ports. Without a configured scanner every document is UNKNOWN (never treated as clean) and without an extractor nothing is read: both route to a person. */
export const unconfiguredPorts = (orgRef: string, now: () => string): di.Ports => ({
  isTenantStore: (o) => o === orgRef,
  malwareScan: async () => "UNKNOWN",
  extract: async () => ({ kind: "UNKNOWN" as di.DocKind, kindConfidence: 0, fields: [] }),
  findDuplicate: async () => null,
  matchRecord: async () => ({ matchedRef: null, ambiguous: false }),
  now,
});
export const processDocument = (received: di.Received, ports: di.Ports) => di.process(received, ports);

export type DocReceived = di.Received;
export type DocPorts = di.Ports;
export type DocFieldClass = di.FieldClass;
