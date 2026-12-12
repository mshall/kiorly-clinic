/**
 * Depth Master 06.07/06.08 (contracts 1.87.0): the Clinic tells the Platform continuity queue that a result was reviewed and that a clinician
 * instructed a recall. Identifiers, closed codes and times only: no result values, no note, no patient name, no free text.
 * Both senders are behind `clinic.continuity_events` (launch-locked, default OFF). A sample patient never sends.
 */
export const CONTINUITY_EVENTS_FLAG = "clinic.continuity_events";

export const RESULT_REVIEW_OUTCOMES = ["NO_ACTION", "FOLLOW_UP_NEEDED", "PATIENT_CONTACTED", "ESCALATED"] as const;
export type ResultReviewOutcome = (typeof RESULT_REVIEW_OUTCOMES)[number];
export function isResultReviewOutcome(v: unknown): v is ResultReviewOutcome {
  return typeof v === "string" && (RESULT_REVIEW_OUTCOMES as readonly string[]).includes(v);
}

/** The reference the Platform queue uses for a lab order: `lab:<our own order id>` (Kiorly relays that id as labOrderId on every event). */
export function labReferralRef(orderId: string): string {
  return `lab:${orderId}`;
}

export function resultReviewedData(p: { orderId: string; version: number; clinicId: string; reviewedAt: Date; reviewerId: string; outcomeCode: ResultReviewOutcome }): Record<string, unknown> {
  return {
    referralRef: labReferralRef(p.orderId),
    version: p.version,
    clinicId: p.clinicId,
    reviewedAt: p.reviewedAt.toISOString(),
    reviewedBy: { id: p.reviewerId, team: "ORDERING" },
    outcomeCode: p.outcomeCode,
  };
}

/** A clinician set a follow-up on a signed visit: that is the clinician approval the Platform needs before it may remind the patient. */
export function recallApprovalRef(encounterId: string): string {
  return `CLN-FU-${encounterId}`.slice(0, 80);
}

export function recallInstructionData(p: { encounterId: string; clinicId: string; patientRef: string; dueAt: Date; issuedAt: Date }): Record<string, unknown> {
  return {
    approvalRef: recallApprovalRef(p.encounterId),
    clinicId: p.clinicId,
    patientRef: p.patientRef,
    kind: "FOLLOW_UP",
    dueAt: p.dueAt.toISOString(),
    issuedAt: p.issuedAt.toISOString(),
  };
}
