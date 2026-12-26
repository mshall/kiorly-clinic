import { Prisma, RevenueStatus } from "@prisma/client";
import { withRevenueAmendmentHistory } from "./revenue-amendment-history";
import { assertPostingAllowed } from "../platform/adapters/accounting-period/accounting-period-guard";

/** Detach revenue from encounter after void; keeps rows for audit (never delete receipted revenue). */
export async function detachRevenueFromEncounter(
  tx: Prisma.TransactionClient,
  tenantId: string,
  encounterId: string,
  actor?: { userId?: string | null; role?: string | null },
): Promise<void> {
  const rows = await tx.revenueEntry.findMany({ where: { tenantId, encounterId }, select: { id: true, clinicId: true, postedAt: true } });
  for (const row of rows) {
    await assertPostingAllowed(tx, {
      tenantId,
      ledgerId: row.clinicId,
      occurredAt: row.postedAt,
      intent: "AMEND",
      writeSite: "revenue.detach",
      actorUserId: actor?.userId ?? null,
      ...(actor?.role !== undefined ? { actorRole: actor.role } : {}),
      systemJob: "revenue-detach",
      entryRef: row.id,
    });
  }
  await tx.revenueEntry.updateMany({
    where: { tenantId, encounterId },
    data: { encounterId: null },
  });
}

/** W432 (G01 S15 gap 2): why a revenue entry was voided. */
export const REVENUE_VOID_REASON_CODES = [
  "ENCOUNTER_DELETED",
  "OPERATION_CANCELLED",
  "OPERATION_DELETED",
  "OPERATION_DISCHARGE_RECONCILED",
  "VISIT_FEE_ADJUSTED",
  "UNSPECIFIED",
] as const;
export type RevenueVoidReasonCode = (typeof REVENUE_VOID_REASON_CODES)[number];
export type RevenueVoidAudit = { actorUserId?: string | null; reasonCode?: RevenueVoidReasonCode };

/**
 * Void posted/receivable revenue rows (FD-02: no fiscal unwind). A void zeroes the entry, so the amount that was removed, who removed it and why are
 * written to `RevenueVoidRecord` in the SAME transaction (W432): both commit or neither does. Existing callers keep working: with no `audit` the
 * record still keeps the amount, with no actor and reason UNSPECIFIED.
 */
export async function voidPostedRevenues(
  tx: Prisma.TransactionClient,
  tenantId: string,
  where: Prisma.RevenueEntryWhereInput,
  audit: RevenueVoidAudit = {},
): Promise<void> {
  const rows = await tx.revenueEntry.findMany({
    where: { tenantId, status: { in: [RevenueStatus.POSTED, RevenueStatus.RECEIVABLE] }, ...where },
  });

  for (const row of rows) {
    const amount = Number(row.netAmount);
    if (amount <= 0 && row.status !== RevenueStatus.RECEIVABLE) continue;

    await tx.revenueVoidRecord.create({
      data: {
        tenantId,
        clinicId: row.clinicId,
        revenueEntryId: row.id,
        voidedAmount: row.netAmount,
        currency: row.currency,
        revenuePostedAt: row.postedAt,
        voidedByUserId: audit.actorUserId ?? null,
        reasonCode: audit.reasonCode ?? "UNSPECIFIED",
      },
    });
    // D-FIN-PERIOD-CLOSE-1 U2: closed-period guard before zeroing a posted revenue row.
    await assertPostingAllowed(tx, {
      tenantId,
      ledgerId: row.clinicId,
      occurredAt: row.postedAt,
      intent: "AMEND",
      writeSite: "revenue.void",
      actorUserId: audit.actorUserId ?? null,
      systemJob: "revenue-void",
      entryRef: row.id,
      amountMinor: Math.round(amount * 100),
    });
    await tx.revenueEntry.update({
      where: { id: row.id },
      data: { status: RevenueStatus.VOID, grossAmount: 0, netAmount: 0 },
    });
  }
}

/** @deprecated alias — description prefix ignored (FD-02). */
export async function voidPostedRevenuesWithFiscalReturns(
  tx: Prisma.TransactionClient,
  tenantId: string,
  where: Prisma.RevenueEntryWhereInput,
  _descriptionPrefix?: string,
  audit?: RevenueVoidAudit,
): Promise<void> {
  return voidPostedRevenues(tx, tenantId, where, audit);
}

export type AdjustRevenueNetParams = {
  description?: string;
};

/** Lower a collected revenue amount (FD-02: revenue ledger only). */
export async function reducePostedRevenueNet(
  tx: Prisma.TransactionClient,
  tenantId: string,
  revenueEntryId: string,
  newNetAmount: number,
  _requeue?: unknown,
  _descriptionPrefix?: string,
): Promise<void> {
  if (newNetAmount < 0) return;

  const row = await tx.revenueEntry.findFirst({
    where: { id: revenueEntryId, tenantId, status: RevenueStatus.POSTED },
  });
  if (!row) return;

  const oldAmount = Number(row.netAmount);
  if (oldAmount <= 0 || Math.abs(oldAmount - newNetAmount) <= 0.001) return;

  await withRevenueAmendmentHistory(tx, { tenantId, where: { id: row.id }, kind: "REDUCE_NET" }, () =>
    tx.revenueEntry.update({
      where: { id: row.id },
      data: {
        grossAmount: new Prisma.Decimal(String(newNetAmount)),
        netAmount: new Prisma.Decimal(String(newNetAmount)),
      },
    }),
  );
}

/** @deprecated alias — requeue payload ignored (FD-02). */
export async function reducePostedRevenueNetWithFiscal(
  tx: Prisma.TransactionClient,
  tenantId: string,
  revenueEntryId: string,
  newNetAmount: number,
  _requeue?: unknown,
  _descriptionPrefix?: string,
): Promise<void> {
  return reducePostedRevenueNet(tx, tenantId, revenueEntryId, newNetAmount);
}