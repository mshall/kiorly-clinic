/** Append-only writer for PeriodTransition. The caller MUST hold the period:<ledgerId> advisory lock. */
import type { Prisma } from "@prisma/client";
import { buildTransitionAuditRow, GENESIS, type PeriodTransitionRow, type TransitionAuditInput } from "./accounting-period-audit";

export type TransitionStoreDb = Pick<Prisma.TransactionClient, "periodTransition" | "$executeRaw">;

export async function appendPeriodTransition(
  db: Pick<Prisma.TransactionClient, "periodTransition">,
  input: TransitionAuditInput & { id?: string },
): Promise<PeriodTransitionRow> {
  const last = await db.periodTransition.findFirst({
    where: { tenantId: input.tenantId, ledgerId: input.ledgerId },
    orderBy: { seq: "desc" },
    select: { seq: true, hash: true },
  });
  const row = buildTransitionAuditRow(last?.hash ?? GENESIS, last?.seq ?? 0, input);
  await db.periodTransition.create({
    data: {
      id: row.id,
      tenantId: row.tenantId,
      ledgerId: row.ledgerId,
      periodId: row.periodId,
      kind: row.kind,
      event: row.event,
      fromState: row.fromState,
      toState: row.toState,
      decision: row.decision,
      code: row.code,
      actorId: row.actorId,
      actorRole: row.actorRole,
      reason: row.reason,
      idempotencyKey: row.idempotencyKey,
      requestFingerprint: row.requestFingerprint,
      version: row.version,
      seq: row.seq,
      readinessRunId: row.readinessRunId ?? null,
      approvalId: row.approvalId ?? null,
      requestId: row.requestId ?? null,
      writeSite: row.writeSite ?? null,
      mode: row.mode ?? null,
      hashPrev: row.hashPrev,
      hash: row.hash,
      at: row.at,
      createdAt: row.at,
    },
  });
  return row;
}

/** The single per-ledger advisory lock key (design 4.3): period:<ledgerId>. Clinic's ledgerId is the clinic id. */
export const periodLedgerLockKey = (ledgerId: string) => `period:${ledgerId}`;
export async function lockPeriodLedger(tx: Pick<Prisma.TransactionClient, "$executeRaw">, ledgerId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${periodLedgerLockKey(ledgerId)}))`;
}
