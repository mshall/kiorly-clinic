import { randomUUID } from "node:crypto";
import { Prisma, RecordShareScope } from "@prisma/client";
import { assertNoPii } from "@kiorly/patient-identity";
import { OUTBOX_EVENT, OUTBOX_STATUS, OUTBOX_TARGET_MARKETPLACE } from "../messaging/outbox-event.types";

/**
 * G-P0-02: every consent change in the Clinic is published to Kiorly as `PatientConsentGranted` / `PatientConsentRevoked`
 * (contracts 1.21.0, aggregateType PatientConsent) on the transactional outbox, in the SAME transaction that changes the consent row.
 *
 * - Published on a state change only (not granted -> granted, granted -> not granted). A repeated grant or repeated revoke is not a change.
 * - Payload: opaque ids and closed codes only (patientId, consentId = the consent row id, purposeCode, scopeCode on a grant). assertNoPii guards it.
 * - Not a flag: consent withdrawal is a safety control (ADR-025). The Kiorly route acknowledges unknown types, so publication is neutral for
 *   consumers that do not act on it yet.
 * - `PatientConsentUpdated` is a Kiorly-produced event (marketing consent, x-producer kiorex); the Clinic never emits it.
 *
 * purposeCode values: RECORD_SHARE_<scope> for record-share scopes (so a revocation names the scope, the Revoked schema has no scopeCode),
 * the PatientConsent purpose (DATA_PROCESSING, AI_PROCESSING, MARKETPLACE_SHARING), and MESSAGING_<purpose> for messaging consents.
 */
export type ConsentChange = {
  tenantId: string;
  patientId: string;
  consentId: string;
  purposeCode: string;
  scopeCode: string;
  wasGranted: boolean;
  granted: boolean;
  correlationId?: string;
};

type OutboxTx = Pick<Prisma.TransactionClient, "outboxEvent">;

export const RECORD_SHARE_PURPOSE_PREFIX = "RECORD_SHARE_";
export const CONSENT_SCOPE_ALL = "ALL";

export function recordSharePurposeCode(scope: RecordShareScope | string): string {
  return `${RECORD_SHARE_PURPOSE_PREFIX}${scope}`;
}

export function messagingPurposeCode(purpose: string): string {
  return `MESSAGING_${purpose}`;
}

/** The outbox `data` for a consent change, or null when nothing changed. Exported for the contract test. */
export function consentEventData(c: ConsentChange): { type: string; data: Record<string, unknown> } | null {
  if (c.granted === c.wasGranted) return null;
  const correlationId = c.correlationId ?? randomUUID();
  const base = { patientId: c.patientId, consentId: c.consentId, purposeCode: c.purposeCode.slice(0, 64) };
  const data: Record<string, unknown> = c.granted
    ? { ...base, scopeCode: c.scopeCode.slice(0, 64), eventVersion: 1, tenantId: c.tenantId, correlationId }
    : { ...base, eventVersion: 1, tenantId: c.tenantId, correlationId };
  assertNoPii(data);
  return { type: c.granted ? OUTBOX_EVENT.PATIENT_CONSENT_GRANTED : OUTBOX_EVENT.PATIENT_CONSENT_REVOKED, data };
}

/** Enqueue the consent event inside the caller's transaction. Returns the outbox id, or null when the state did not change. */
export async function publishConsentChange(tx: OutboxTx, c: ConsentChange): Promise<string | null> {
  const ev = consentEventData(c);
  if (!ev) return null;
  const row = await tx.outboxEvent.create({
    data: {
      tenantId: c.tenantId,
      type: ev.type,
      aggregateType: "PatientConsent",
      aggregateId: c.consentId,
      payload: { ...ev.data, aggregateType: "PatientConsent", aggregateId: c.consentId } as Prisma.InputJsonValue,
      target: OUTBOX_TARGET_MARKETPLACE,
      status: OUTBOX_STATUS.PENDING,
      attempts: 0,
      nextAttemptAt: new Date(),
    },
    select: { id: true },
  });
  return row.id;
}
