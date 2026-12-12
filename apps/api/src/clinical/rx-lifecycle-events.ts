import type { Prisma } from "@prisma/client";
import { OUTBOX_EVENT } from "../messaging/outbox-event-types";

/**
 * ERX P2-6 (contracts 1.16.0): PrescriptionCancelled and PrescriptionSuperseded.
 *
 * Payloads carry identifiers, a closed reason code, optional digests and times only. The doctor's free-text reason, drug names and patient names
 * never travel (the contract schemas forbid them). The events are written to the transactional outbox INSIDE the transaction that changes the
 * snapshot, so a state change and its event commit or roll back together.
 *
 * An event is only written for a prescription that LEFT the Clinic (a PrescriptionIssued hand-off for that version, or a PRESCRIPTION_SHARED copy
 * for the visit): the patient never agreed to anything else being told to Kiorly or a pharmacy. Sample patients never leave.
 */

export const RX_CANCEL_REASON_CODES = ["ISSUED_IN_ERROR", "CLINICAL_CHANGE", "PATIENT_REQUEST", "SAFETY", "OTHER"] as const;
export type RxCancelReasonCode = (typeof RX_CANCEL_REASON_CODES)[number];
export type RxSupersedeReasonCode = "AMENDED" | "CORRECTED" | "OTHER";

export function isRxCancelReasonCode(v: unknown): v is RxCancelReasonCode {
  return typeof v === "string" && (RX_CANCEL_REASON_CODES as readonly string[]).includes(v);
}

/** Same id PrescriptionIssued uses: v1 keeps the encounter id (backward compatible), later versions are `<encounterId>:v<N>`. */
export function rxPrescriptionId(encounterId: string, version: number): string {
  return version === 1 ? encounterId : `${encounterId}:v${version}`;
}

export function prescriptionCancelledData(p: {
  encounterId: string;
  version: number;
  clinicId: string;
  patientRef: string;
  digestSha256?: string | null;
  reasonCode: RxCancelReasonCode;
  cancelledAt: Date;
  cancelledById: string;
}): Record<string, unknown> {
  return {
    prescriptionId: rxPrescriptionId(p.encounterId, p.version),
    encounterId: p.encounterId,
    clinicId: p.clinicId,
    patientRef: p.patientRef,
    version: p.version,
    ...(p.digestSha256 && /^[a-f0-9]{64}$/.test(p.digestSha256) ? { digestSha256: p.digestSha256 } : {}),
    reasonCode: p.reasonCode,
    cancelledAt: p.cancelledAt.toISOString(),
    cancelledBy: { id: p.cancelledById },
  };
}

export function prescriptionSupersededData(p: {
  encounterId: string;
  version: number;
  clinicId: string;
  patientRef: string;
  digestSha256?: string | null;
  reasonCode: RxSupersedeReasonCode;
  supersededAt: Date;
}): Record<string, unknown> {
  return {
    prescriptionId: rxPrescriptionId(p.encounterId, p.version),
    supersededBy: rxPrescriptionId(p.encounterId, p.version + 1),
    encounterId: p.encounterId,
    clinicId: p.clinicId,
    patientRef: p.patientRef,
    version: p.version,
    supersededByVersion: p.version + 1,
    ...(p.digestSha256 && /^[a-f0-9]{64}$/.test(p.digestSha256) ? { digestSha256: p.digestSha256 } : {}),
    reasonCode: p.reasonCode,
    supersededAt: p.supersededAt.toISOString(),
  };
}

type Tx = Pick<Prisma.TransactionClient, "outboxEvent">;

/** Did a PrescriptionIssued hand-off for this exact version, or a PRESCRIPTION_SHARED copy of this visit, ever leave the Clinic? */
export async function rxLeftTheClinic(tx: Tx, tenantId: string, encounterId: string, prescriptionId: string): Promise<boolean> {
  const row = await tx.outboxEvent.findFirst({
    where: {
      tenantId,
      OR: [
        { type: OUTBOX_EVENT.PRESCRIPTION_ISSUED, aggregateType: "Prescription", aggregateId: prescriptionId },
        { type: OUTBOX_EVENT.PRESCRIPTION_SHARED, aggregateType: "Encounter", aggregateId: encounterId },
      ],
    },
    select: { id: true },
  });
  return !!row;
}

/**
 * Write one lifecycle event to the outbox on `tx`. Idempotent: one event per (type, prescriptionId); a repeat returns null and writes nothing.
 * Returns the outbox id when written.
 */
export async function enqueueRxLifecycleEvent(
  tx: Tx,
  input: { tenantId: string; encounterId: string; patientIsSample: boolean; kind: "CANCELLED" | "SUPERSEDED"; prescriptionId: string; data: Record<string, unknown> },
): Promise<string | null> {
  if (input.patientIsSample) return null;
  if (!(await rxLeftTheClinic(tx, input.tenantId, input.encounterId, input.prescriptionId))) return null;
  const type = input.kind === "CANCELLED" ? OUTBOX_EVENT.PRESCRIPTION_CANCELLED : OUTBOX_EVENT.PRESCRIPTION_SUPERSEDED;
  const dup = await tx.outboxEvent.findFirst({ where: { tenantId: input.tenantId, type, aggregateType: "Prescription", aggregateId: input.prescriptionId }, select: { id: true } });
  if (dup) return null;
  const row = await tx.outboxEvent.create({
    data: {
      tenantId: input.tenantId,
      type,
      aggregateType: "Prescription",
      aggregateId: input.prescriptionId,
      payload: { ...input.data, aggregateType: "Prescription", aggregateId: input.prescriptionId } as Prisma.InputJsonValue,
      target: "KIOREX",
      status: "PENDING",
      attempts: 0,
      nextAttemptAt: new Date(),
    },
    select: { id: true },
  });
  return row.id;
}
