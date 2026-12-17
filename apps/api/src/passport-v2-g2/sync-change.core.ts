/**
 * V2 section 06. Selective synchronization change center.
 * A change is proposed with a base revision, compared field by field, sent only to recipients the patient selected, and each recipient gets its own
 * disposition. Consent is rechecked before every delivery and every retry. Concurrent changes are resolved against the base revision (a mismatch
 * becomes a conflict, never an overwrite). The origin chain prevents echo loops. Clinical assertions need professional review before they are accepted.
 */
export type FieldClass = "PHONE" | "EMAIL" | "IDENTITY_NAME" | "ADDRESS" | "INSURANCE" | "ALLERGY" | "OTHER_CLINICAL";
export type ReviewKind = "REVERIFY_CONTACT" | "IDENTITY_REVIEW" | "PATIENT_CONFIRM" | "PROFESSIONAL_REVIEW";
export const REVIEW_FOR: Record<FieldClass, ReviewKind> = { PHONE: "REVERIFY_CONTACT", EMAIL: "REVERIFY_CONTACT", IDENTITY_NAME: "IDENTITY_REVIEW", ADDRESS: "PATIENT_CONFIRM", INSURANCE: "PATIENT_CONFIRM", ALLERGY: "PROFESSIONAL_REVIEW", OTHER_CLINICAL: "PROFESSIONAL_REVIEW" };
/** Who may satisfy each review. A patient cannot approve their own clinical assertion. */
export const REVIEWER_ROLE: Record<ReviewKind, "SYSTEM" | "STAFF_IDENTITY" | "PATIENT" | "CLINICIAN"> = { REVERIFY_CONTACT: "SYSTEM", IDENTITY_REVIEW: "STAFF_IDENTITY", PATIENT_CONFIRM: "PATIENT", PROFESSIONAL_REVIEW: "CLINICIAN" };

export type Disposition = "PENDING" | "DELIVERED" | "OFFLINE_QUEUED" | "REJECTED" | "CONFLICT" | "SKIPPED_NOT_SELECTED" | "SKIPPED_LOOP" | "SKIPPED_ALREADY_CURRENT" | "HELD_PENDING_REVIEW" | "CONSENT_BLOCKED";
export type ChangeStatus = "PROPOSED" | "AWAITING_REVIEW" | "REVIEWED" | "DISPATCHED" | "CLOSED" | "REJECTED_BY_REVIEW";
export interface Change {
  id: string; subject: string; field: string; fieldClass: FieldClass; oldValue: string | null; newValue: string; baseRevision: number; sourceOfTruth: string; proposedBy: string;
  authorizedRecipients: string[]; review: { kind: ReviewKind; needed: boolean; done: boolean; by?: string; byRole?: string; at?: number }; status: ChangeStatus;
  originChain: string[]; deliveries: Record<string, Delivery>; history: { at: number; event: string; detail?: string }[];
}
export interface Delivery { recipient: string; disposition: Disposition; reason?: string; attempts: number; deliveredRevision?: number; lastAttemptAt?: number }
export interface Recipient { id: string; revision: number; value: string | null; online: boolean }
export type DeliverResult = { status: "OK"; newRevision: number } | { status: "OFFLINE" } | { status: "REJECT"; reason: string } | { status: "CONFLICT"; currentRevision: number };
export interface Ports {
  now(): number;
  /** Live consent recheck for this subject, field and recipient. Called before every delivery and every retry. */
  consentAllows(subject: string, field: string, recipient: string): boolean;
  recipient(id: string): Recipient | undefined;
  deliver(recipient: string, c: { subject: string; field: string; newValue: string; baseRevision: number; changeId: string; originChain: string[] }): DeliverResult;
}
export interface FieldDiff { field: string; before: string | null; after: string; changed: boolean }
export const compareFields = (before: Record<string, string | null>, after: Record<string, string>): FieldDiff[] => Object.keys(after).map((f) => ({ field: f, before: before[f] ?? null, after: after[f], changed: (before[f] ?? null) !== after[f] }));

let seq = 0;
export class ChangeCenter {
  conflictQueue: { changeId: string; recipient: string; at: number }[] = [];
  constructor(private readonly p: Ports) {}

  propose(i: { subject: string; field: string; fieldClass: FieldClass; oldValue: string | null; newValue: string; baseRevision: number; sourceOfTruth: string; proposedBy: string; selectedRecipients: string[]; patientAuthorizedRecipients: string[]; originChain?: string[] }): Change {
    const kind = REVIEW_FOR[i.fieldClass];
    // Authorization is explicit and per recipient: a recipient that was selected but not authorized by the patient is dropped and recorded, not delivered.
    const authorized = i.selectedRecipients.filter((r) => i.patientAuthorizedRecipients.includes(r));
    const c: Change = {
      id: `chg${++seq}`, subject: i.subject, field: i.field, fieldClass: i.fieldClass, oldValue: i.oldValue, newValue: i.newValue, baseRevision: i.baseRevision, sourceOfTruth: i.sourceOfTruth, proposedBy: i.proposedBy,
      authorizedRecipients: authorized, review: { kind, needed: true, done: false }, status: "AWAITING_REVIEW", originChain: [...(i.originChain ?? []), i.sourceOfTruth], deliveries: {}, history: [{ at: this.p.now(), event: "PROPOSED", detail: `${i.field} r${i.baseRevision}` }],
    };
    for (const r of i.selectedRecipients) c.deliveries[r] = { recipient: r, disposition: authorized.includes(r) ? "HELD_PENDING_REVIEW" : "SKIPPED_NOT_SELECTED", reason: authorized.includes(r) ? undefined : "NOT_AUTHORIZED_BY_PATIENT", attempts: 0 };
    return c;
  }

  /** Review by the role the field class requires. A mismatched role is refused and recorded. */
  review(c: Change, by: string, role: "SYSTEM" | "STAFF_IDENTITY" | "PATIENT" | "CLINICIAN", approve: boolean): Change {
    if (c.status !== "AWAITING_REVIEW") return c;
    if (REVIEWER_ROLE[c.review.kind] !== role) { c.history.push({ at: this.p.now(), event: "REVIEW_REFUSED_ROLE", detail: `${role} cannot satisfy ${c.review.kind}` }); return c; }
    if (by === c.proposedBy && (role === "CLINICIAN" || role === "STAFF_IDENTITY")) { c.history.push({ at: this.p.now(), event: "REVIEW_REFUSED_SELF" }); return c; }
    c.review = { ...c.review, done: true, by, byRole: role, at: this.p.now() };
    c.status = approve ? "REVIEWED" : "REJECTED_BY_REVIEW";
    c.history.push({ at: this.p.now(), event: approve ? "REVIEW_APPROVED" : "REVIEW_REJECTED", detail: c.review.kind });
    if (!approve) for (const d of Object.values(c.deliveries)) if (d.disposition === "HELD_PENDING_REVIEW") { d.disposition = "REJECTED"; d.reason = "REVIEW_REJECTED"; }
    return c;
  }

  /** Delivers to every authorized recipient and reports each outcome separately. One recipient failing never changes another's disposition. */
  dispatch(c: Change): Change {
    if (c.status !== "REVIEWED") throw new Error("NOT_REVIEWED");
    for (const d of Object.values(c.deliveries)) if (d.disposition === "HELD_PENDING_REVIEW") this.attempt(c, d);
    c.status = "DISPATCHED";
    this.maybeClose(c);
    return c;
  }
  /** Retry re-evaluates consent from scratch: a grant revoked after the first attempt blocks the retry. */
  retry(c: Change, recipient: string): Change {
    const d = c.deliveries[recipient];
    if (!d || !["OFFLINE_QUEUED", "CONSENT_BLOCKED"].includes(d.disposition)) return c;
    this.attempt(c, d); this.maybeClose(c);
    return c;
  }
  /** Conflict resolution: the operator rebases onto the recipient's current revision and re-delivers; the old attempt stays in history. */
  resolveConflict(c: Change, recipient: string, keep: "INCOMING" | "RECIPIENT", by: string): Change {
    const d = c.deliveries[recipient];
    if (!d || d.disposition !== "CONFLICT") return c;
    this.conflictQueue = this.conflictQueue.filter((q) => !(q.changeId === c.id && q.recipient === recipient));
    c.history.push({ at: this.p.now(), event: `CONFLICT_RESOLVED_${keep}`, detail: `${recipient} by ${by}` });
    if (keep === "RECIPIENT") { d.disposition = "REJECTED"; d.reason = "KEPT_RECIPIENT_VALUE"; this.maybeClose(c); return c; }
    const cur = this.p.recipient(recipient); if (cur) c.baseRevision = cur.revision;
    d.disposition = "HELD_PENDING_REVIEW"; this.attempt(c, d); this.maybeClose(c);
    return c;
  }

  private attempt(c: Change, d: Delivery): void {
    const now = this.p.now();
    d.attempts++; d.lastAttemptAt = now;
    if (!this.p.consentAllows(c.subject, c.field, d.recipient)) { d.disposition = "CONSENT_BLOCKED"; d.reason = "CONSENT_REVOKED_OR_MISSING"; c.history.push({ at: now, event: "CONSENT_BLOCKED", detail: d.recipient }); return; }
    if (c.originChain.includes(d.recipient)) { d.disposition = "SKIPPED_LOOP"; d.reason = "ORIGIN_CHAIN"; c.history.push({ at: now, event: "LOOP_PREVENTED", detail: d.recipient }); return; }
    const rec = this.p.recipient(d.recipient);
    if (rec && rec.value === c.newValue) { d.disposition = "SKIPPED_ALREADY_CURRENT"; c.history.push({ at: now, event: "ALREADY_CURRENT", detail: d.recipient }); return; }
    const res = this.p.deliver(d.recipient, { subject: c.subject, field: c.field, newValue: c.newValue, baseRevision: c.baseRevision, changeId: c.id, originChain: [...c.originChain] });
    switch (res.status) {
      case "OK": d.disposition = "DELIVERED"; d.deliveredRevision = res.newRevision; d.reason = undefined; c.originChain.push(d.recipient); break;
      case "OFFLINE": d.disposition = "OFFLINE_QUEUED"; d.reason = "RECIPIENT_OFFLINE"; break;
      case "REJECT": d.disposition = "REJECTED"; d.reason = res.reason; break;
      case "CONFLICT": d.disposition = "CONFLICT"; d.reason = `BASE_${c.baseRevision}_CURRENT_${res.currentRevision}`; if (!this.conflictQueue.some((q) => q.changeId === c.id && q.recipient === d.recipient)) this.conflictQueue.push({ changeId: c.id, recipient: d.recipient, at: now }); break;
    }
    c.history.push({ at: now, event: `DELIVERY_${d.disposition}`, detail: d.recipient });
  }
  private maybeClose(c: Change): void {
    const open = Object.values(c.deliveries).some((d) => ["PENDING", "OFFLINE_QUEUED", "CONFLICT", "HELD_PENDING_REVIEW", "CONSENT_BLOCKED"].includes(d.disposition));
    if (!open && c.status === "DISPATCHED") { c.status = "CLOSED"; c.history.push({ at: this.p.now(), event: "CLOSED" }); }
  }
  /** Per-recipient report, never an aggregate "success". */
  report(c: Change): { recipient: string; disposition: Disposition; reason?: string; attempts: number }[] {
    return Object.values(c.deliveries).map((d) => ({ recipient: d.recipient, disposition: d.disposition, reason: d.reason, attempts: d.attempts }));
  }
}

/** Documents are versioned, never overwritten: a new version appends and supersedes, earlier versions stay readable. */
export interface DocVersion { version: number; contentHash: string; supersedes: number | null; at: number; by: string }
export function addVersion(history: readonly DocVersion[], contentHash: string, at: number, by: string): DocVersion[] {
  const last = history[history.length - 1];
  if (last && last.contentHash === contentHash) return [...history]; // identical content is not a new version
  return [...history, { version: (last?.version ?? 0) + 1, contentHash, supersedes: last?.version ?? null, at, by }];
}
