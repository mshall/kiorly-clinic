import { Prisma, RecordShareScope } from "@prisma/client";
import { OUTBOX_EVENT, OUTBOX_STATUS, OUTBOX_TARGET_MARKETPLACE } from "../messaging/outbox-event.types";
import { isActiveShareGrant, isRecordShareScope, isRecordShareScopeWired } from "../marketplace/record-share.types";
import { CONSENT_SCOPE_ALL, messagingPurposeCode, publishConsentChange, recordSharePurposeCode } from "./consent-events.service";

/**
 * G-P0-02: revocation takes effect immediately for downstream sharing.
 *
 * Outbox events that carry a patient's records to Kiorly (and on to Lab, Radiology or Pharmacy) are governed by a record-share scope.
 * Two guards, both always on (consent withdrawal is a safety control, never a flag, ADR-025):
 *   1. at revocation, in the same transaction, every queued (PENDING or FAILED) governed event for that patient and scope is set CANCELLED;
 *   2. at dispatch, a governed event whose patient no longer has an active grant for the scope is set CANCELLED and not sent
 *      (covers an event enqueued concurrently with the revocation).
 * Withdrawals (PrescriptionCancelled, LabOrderCancelled, RadiologyReferralCancelled, *Superseded, RECORD_SHARE_REVOKED) are NOT governed:
 * they must still reach the other product. CANCELLED is terminal: the dispatcher never picks it up and a manual retry refuses it.
 *
 * D-47 default-deny: a governing scope that is not wired (SHARE_WITH_OTHER_CLINICS) never dispatches, an event that claims a
 * record-share scope in its payload (`scope`) must be governed by that same wired scope, and an event type with no consent
 * mapping may not claim a record-share scope at all. Non-record-share marketplace events are unchanged.
 */
export const SHARE_SCOPE_EVENT_TYPES: Record<RecordShareScope, readonly string[]> = {
  [RecordShareScope.VISIT_SUMMARY]: [OUTBOX_EVENT.VISIT_SUMMARY_SHARED, OUTBOX_EVENT.CARE_PLAN_SUGGESTED],
  [RecordShareScope.PRESCRIPTIONS]: [OUTBOX_EVENT.PRESCRIPTION_SHARED, OUTBOX_EVENT.PRESCRIPTION_ISSUED],
  [RecordShareScope.LAB_RESULTS]: [OUTBOX_EVENT.LAB_ORDER_PLACED, OUTBOX_EVENT.LAB_ORDER_ISSUED],
  [RecordShareScope.RADIOLOGY_REFERRALS]: [OUTBOX_EVENT.RADIOLOGY_REFERRAL_ISSUED],
  [RecordShareScope.SHARE_WITH_OTHER_CLINICS]: [],
};

/** The raw `payload.scope` claim, or null when the payload makes none. */
function rawScopeClaim(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const value = (payload as Record<string, unknown>).scope;
  return typeof value === "string" ? value : null;
}

/**
 * The record-share scope an event payload claims (`payload.scope`), or null when it claims none / something else.
 * VISIT_SUMMARY_SHARED and PRESCRIPTION_SHARED carry it; the v2 hand-offs carry a consent token instead (governed by type).
 */
export function claimedRecordShareScope(payload: unknown): string | null {
  const claimed = rawScopeClaim(payload);
  return claimed !== null && isRecordShareScope(claimed) ? claimed : null;
}

/**
 * Scope/purpose dimension of the dispatch guard (D-47):
 *  - no governing scope: allowed only when the payload does not claim a record-share scope (other marketplace events unaffected);
 *  - governing scope not wired: denied (no enforceable grant flow exists);
 *  - governing scope wired: a missing claim is fine (the type carries the scope), a present claim must equal the governing scope.
 */
export function shareScopeClaimAllows(governingScope: RecordShareScope | null, payload: unknown): boolean {
  const claimed = claimedRecordShareScope(payload);
  if (!governingScope) return claimed === null;
  if (!isRecordShareScopeWired(governingScope)) return false;
  const raw = rawScopeClaim(payload);
  return raw === null || raw === governingScope;
}

const TYPE_TO_SCOPE = new Map<string, RecordShareScope>(
  (Object.entries(SHARE_SCOPE_EVENT_TYPES) as [RecordShareScope, readonly string[]][]).flatMap(([scope, types]) => types.map((t) => [t, scope] as const)),
);

export const CONSENT_REVOKED_CANCEL_REASON = "CONSENT_REVOKED";

export function governingScopeOf(type: string): RecordShareScope | null {
  return TYPE_TO_SCOPE.get(type) ?? null;
}

/** The Clinic patient id an event is about: `patientId` (KX-11 shares) or `patientRef` (v2 hand-offs, the Clinic patient id). */
export function sharedPatientIdOf(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  const id = typeof p.patientId === "string" ? p.patientId : typeof p.patientRef === "string" ? p.patientRef : null;
  return id && id.trim() ? id : null;
}

type Tx = Pick<Prisma.TransactionClient, "outboxEvent">;

/** Guard 1: cancel queued governed events for one patient and scope. Returns how many were cancelled. */
export async function cancelQueuedSharesOnRevoke(tx: Tx, tenantId: string, patientId: string, scope: RecordShareScope): Promise<number> {
  const types = SHARE_SCOPE_EVENT_TYPES[scope];
  const byPatient: Prisma.OutboxEventWhereInput[] = [
    { payload: { path: ["patientId"], equals: patientId } },
    { payload: { path: ["patientRef"], equals: patientId } },
  ];
  // D-47: an event that claims this record-share scope in its payload is governed by it even when its type is not (yet) mapped
  // to the scope, so revocation cancels it too. Unwired scopes have no mapped types, but a stray claim is still caught here.
  const where: Prisma.OutboxEventWhereInput[] = [
    { AND: [{ payload: { path: ["scope"], equals: scope } }, { OR: byPatient }] },
    ...(types.length ? [{ type: { in: [...types] }, OR: byPatient }] : []),
  ];
  const res = await tx.outboxEvent.updateMany({
    where: {
      tenantId,
      target: OUTBOX_TARGET_MARKETPLACE,
      status: { in: [OUTBOX_STATUS.PENDING, OUTBOX_STATUS.FAILED] },
      OR: where,
    },
    data: { status: OUTBOX_STATUS.CANCELLED },
  });
  return res.count;
}

type ShareReader = { patientRecordShareConsent: Pick<Prisma.TransactionClient["patientRecordShareConsent"], "findUnique"> };

/** Guard 2: true when the event may be sent (not governed, or the patient still has an active, same-tenant grant for its scope). */
export async function shareStillConsented(db: ShareReader, row: { tenantId: string; type: string; target: string; payload: unknown }): Promise<boolean> {
  if (row.target !== OUTBOX_TARGET_MARKETPLACE) return true;
  const scope = governingScopeOf(row.type);
  if (!shareScopeClaimAllows(scope, row.payload)) return false;
  if (!scope) return true;
  const patientId = sharedPatientIdOf(row.payload);
  if (!patientId) return false; // a governed share without a patient cannot be checked: fail closed
  const grant = await db.patientRecordShareConsent.findUnique({ where: { patientId_scope: { patientId, scope } } });
  return Boolean(grant && grant.tenantId === row.tenantId && isActiveShareGrant(grant));
}

type RemovalTx = Pick<Prisma.TransactionClient, "outboxEvent" | "patientRecordShareConsent" | "patientConsent" | "messagingConsent">;

/**
 * G-P0-02: a patient who leaves the record (soft delete, bulk delete, or the merged-away side of a merge) keeps no active consent. In the caller's
 * transaction every active record-share grant, granted PatientConsent purpose and granted MessagingConsent row is withdrawn exactly as its own
 * write path would (record share: revokedAt, legacy RECORD_SHARE_REVOKED, queued shares CANCELLED), and PatientConsentRevoked is published per
 * consent. Already-withdrawn rows are untouched (no event). Messaging defaults without a row were never published as granted, so nothing is sent
 * for them. Returns how many consents were withdrawn.
 */
export async function withdrawConsentsOnPatientRemoval(tx: RemovalTx, tenantId: string, patientId: string, source: string): Promise<number> {
  const now = new Date();
  let n = 0;
  for (const g of await tx.patientRecordShareConsent.findMany({ where: { tenantId, patientId } })) {
    // Stored state, not the authorization decision: a legacy grant on an unwired scope (which authorises nothing) must still be
    // withdrawn and cleared when the patient leaves the record, like any other stored grant.
    if (!g.granted || g.revokedAt) continue;
    await tx.patientRecordShareConsent.update({ where: { id: g.id }, data: { granted: false, revokedAt: now, source } });
    await tx.outboxEvent.create({ data: { tenantId, type: OUTBOX_EVENT.RECORD_SHARE_REVOKED, aggregateType: "Patient", aggregateId: patientId, payload: { patientId, scope: g.scope, action: "DELETE_REQUESTED", aggregateType: "Patient", aggregateId: patientId }, target: OUTBOX_TARGET_MARKETPLACE, status: OUTBOX_STATUS.PENDING, attempts: 0, nextAttemptAt: now } });
    await cancelQueuedSharesOnRevoke(tx, tenantId, patientId, g.scope);
    await publishConsentChange(tx, { tenantId, patientId, consentId: g.id, purposeCode: recordSharePurposeCode(g.scope), scopeCode: g.scope, wasGranted: true, granted: false });
    n++;
  }
  for (const c of await tx.patientConsent.findMany({ where: { tenantId, patientId, granted: true } })) {
    await tx.patientConsent.update({ where: { id: c.id }, data: { granted: false, source, capturedAt: now } });
    await publishConsentChange(tx, { tenantId, patientId, consentId: c.id, purposeCode: c.purpose, scopeCode: CONSENT_SCOPE_ALL, wasGranted: true, granted: false });
    n++;
  }
  for (const m of await tx.messagingConsent.findMany({ where: { tenantId, patientId, granted: true } })) {
    await tx.messagingConsent.update({ where: { id: m.id }, data: { granted: false, source } });
    await publishConsentChange(tx, { tenantId, patientId, consentId: m.id, purposeCode: messagingPurposeCode(m.purpose), scopeCode: m.channel, wasGranted: true, granted: false });
    n++;
  }
  return n;
}
