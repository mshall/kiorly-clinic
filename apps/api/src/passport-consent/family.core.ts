/**
 * P17: family workspace rules. Each person is a separate record. The relationship type alone gives nothing: permissions are explicit, verified and time-limited.
 * Reuses canActFor from @kiorly/patient-identity for the book, view and pay scopes so the two stay consistent.
 */
import { canActFor, isMinorForCountry, type DelegationScope, type RelationshipType } from "@kiorly/patient-identity";
import { FAMILY_PERMISSIONS, VIEW_SCOPES, type FamilyPermission, type ViewScope } from "./passport-consent.constants";

export const GUARDIAN_TYPES: readonly string[] = ["PARENT", "LEGAL_GUARDIAN"];
export type DelegationStatus = "PENDING_VERIFICATION" | "ACTIVE" | "SUSPENDED" | "REVERIFY_REQUIRED" | "REVOKED" | "WITHDRAWN";
export interface DelegationRow {
  id: string;
  tenantId: string;
  holderAccountRef: string;
  subjectPatientId: string;
  relationship: string;
  temporary: boolean;
  permissions: string[];
  viewScopes: string[];
  authorityVerifiedAt: Date | null;
  status: DelegationStatus;
  validFrom: Date;
  expiresAt: Date | null;
  reverifiedAt: Date | null;
}
export const FAMILY_ACTIONS = ["BOOK_APPOINTMENT", "PAY_INVOICE", "VIEW_PAYMENTS", "VIEW_EXPENSES", "VIEW_DOCUMENTS", "VIEW_FOLLOW_UP", "VIEW_CONTACTS", "VIEW_CALENDAR", "UPLOAD_DOCUMENT", "SHARE_RECORD", "MANAGE_SUBJECT"] as const;
export type FamilyAction = (typeof FAMILY_ACTIONS)[number];
type Need = { perm: FamilyPermission; scope?: ViewScope; scopeOrPay?: boolean; libScope?: DelegationScope };
const NEEDS: Record<FamilyAction, Need> = {
  BOOK_APPOINTMENT: { perm: "BOOK", libScope: "BOOK_APPOINTMENTS" },
  PAY_INVOICE: { perm: "PAY", libScope: "PAY" },
  VIEW_PAYMENTS: { perm: "VIEW", scope: "PAYMENTS", scopeOrPay: true },
  VIEW_EXPENSES: { perm: "VIEW", scope: "EXPENSES", libScope: "VIEW_RECORDS" },
  VIEW_DOCUMENTS: { perm: "VIEW", scope: "DOCUMENTS", libScope: "VIEW_RECORDS" },
  VIEW_FOLLOW_UP: { perm: "VIEW", scope: "FOLLOW_UP", libScope: "VIEW_RECORDS" },
  VIEW_CONTACTS: { perm: "VIEW", scope: "CONTACTS" },
  VIEW_CALENDAR: { perm: "VIEW", scope: "CALENDAR" },
  UPLOAD_DOCUMENT: { perm: "UPLOAD" },
  SHARE_RECORD: { perm: "SHARE" },
  MANAGE_SUBJECT: { perm: "MANAGE" },
};
export type FamilyDeny = "NO_DELEGATION" | "NOT_VERIFIED" | "NOT_ACTIVE" | "NOT_STARTED" | "EXPIRED" | "REVERIFY_REQUIRED" | "PERMISSION_NOT_GRANTED" | "SCOPE_NOT_GRANTED" | "WRONG_SUBJECT" | "HOLDER_MISMATCH" | "UNKNOWN_ACTION";
export type FamilyDecision = { allow: true; payerOnly: boolean } | { allow: false; reason: FamilyDeny };

/** A payer sees what is payable and nothing else: no appointments, documents, results, contacts or calendar. */
export const isPayerOnly = (permissions: readonly string[]): boolean => permissions.length > 0 && permissions.every((p) => p === "PAY");

export function validatePermissions(permissions: string[], viewScopes: string[]): string[] {
  const p: string[] = [];
  if (!permissions.length) p.push("at least one explicit permission is required");
  if (permissions.some((x) => !(FAMILY_PERMISSIONS as readonly string[]).includes(x))) p.push("unknown permission");
  if (viewScopes.some((x) => !(VIEW_SCOPES as readonly string[]).includes(x))) p.push("unknown view scope");
  if (permissions.includes("VIEW") && !viewScopes.length) p.push("VIEW needs at least one view scope (documents, expenses, payments, follow-up, contacts, calendar)");
  if (!permissions.includes("VIEW") && viewScopes.length) p.push("view scopes need the VIEW permission");
  return p;
}

export interface SubjectFacts { dob: string | null; country: string; subjectPatientId: string }
export function evaluateDelegation(d: DelegationRow | null, holderAccountRef: string, action: FamilyAction, now: Date, subject: SubjectFacts): FamilyDecision {
  const need = NEEDS[action];
  if (!need) return { allow: false, reason: "UNKNOWN_ACTION" };
  if (!d) return { allow: false, reason: "NO_DELEGATION" };
  if (d.subjectPatientId !== subject.subjectPatientId) return { allow: false, reason: "WRONG_SUBJECT" };
  if (d.holderAccountRef !== holderAccountRef) return { allow: false, reason: "HOLDER_MISMATCH" };
  if (d.status === "REVERIFY_REQUIRED") return { allow: false, reason: "REVERIFY_REQUIRED" };
  if (d.status !== "ACTIVE") return { allow: false, reason: d.status === "PENDING_VERIFICATION" ? "NOT_VERIFIED" : "NOT_ACTIVE" };
  if (!d.authorityVerifiedAt) return { allow: false, reason: "NOT_VERIFIED" };
  if (d.validFrom.getTime() > now.getTime()) return { allow: false, reason: "NOT_STARTED" };
  if (d.expiresAt && d.expiresAt.getTime() <= now.getTime()) return { allow: false, reason: "EXPIRED" };
  // guardian authority exists only while the subject is a minor, unless the now-adult subject re-verified it themselves (age transition)
  if (GUARDIAN_TYPES.includes(d.relationship) && isMinorForCountry(subject.dob, now.toISOString(), subject.country) === false && !d.reverifiedAt) return { allow: false, reason: "REVERIFY_REQUIRED" };
  const payerOnly = isPayerOnly(d.permissions);
  const hasPerm = d.permissions.includes(need.perm);
  if (need.scopeOrPay && d.permissions.includes("PAY") && !hasPerm) return { allow: true, payerOnly };
  if (!hasPerm) return { allow: false, reason: "PERMISSION_NOT_GRANTED" };
  if (need.scope && !d.viewScopes.includes(need.scope)) return { allow: false, reason: "SCOPE_NOT_GRANTED" };
  if (need.libScope) {
    const r = canActFor({ type: d.relationship as RelationshipType, patientId: d.subjectPatientId, relatedPersonId: d.holderAccountRef, grants: [{ scope: need.libScope, ...(d.expiresAt ? { expiresAt: d.expiresAt.toISOString() } : {}) }], startsAt: d.validFrom.toISOString(), ...(d.expiresAt ? { endsAt: d.expiresAt.toISOString() } : {}) }, need.libScope, now.toISOString());
    if (!r.allowed) return { allow: false, reason: r.code === "SCOPE_EXPIRED" || r.code === "ENDED" ? "EXPIRED" : "PERMISSION_NOT_GRANTED" };
  }
  return { allow: true, payerOnly };
}

/** Context rule for every family-scoped request: the subject the client says it is acting for must equal the subject the server has on the session. A stale tab gets a refresh instruction, never a silent switch. */
export function checkContext(session: { activeSubjectPatientId: string | null } | null, requestedSubject: string | null): { ok: true } | { ok: false; reason: "NO_CONTEXT" | "CONTEXT_MISMATCH"; current: string | null } {
  if (!session) return { ok: false, reason: "NO_CONTEXT", current: null };
  if ((session.activeSubjectPatientId ?? null) !== (requestedSubject ?? null)) return { ok: false, reason: "CONTEXT_MISMATCH", current: session.activeSubjectPatientId };
  return { ok: true };
}
