import { Prisma } from "@prisma/client";

/**
 * W432 (G01 S15 gap 8, ledger row S15-R056): posted revenue rows are amended in place (reduce, rebalance, collect, contract sync). The row keeps only
 * its latest values, so nothing says what it held before. This wrapper changes nothing about the amendment: it reads the rows the amendment will
 * touch, lets the caller's own write run unchanged, reads the rows again and appends one history row per entry whose money fields changed, all inside
 * the caller's transaction (both commit or neither does). It only reads `RevenueEntry`; the caller still does the one in-place write.
 */
export const REVENUE_AMENDMENT_KINDS = ["REDUCE_NET", "BALANCE_REVISED", "BALANCE_COLLECTED", "CONTRACT_SYNC"] as const;
export type RevenueAmendmentKind = (typeof REVENUE_AMENDMENT_KINDS)[number];

export type RevenueMoneySnapshot = {
  status: string;
  grossAmount: string;
  taxAmount: string;
  netAmount: string;
  currency: string;
  category: string;
  collectionMode: string | null;
};

type Row = { status: string; grossAmount: Prisma.Decimal; taxAmount: Prisma.Decimal; netAmount: Prisma.Decimal; currency: string; category: string; collectionMode: string | null };

export function snapshotOf(r: Row): RevenueMoneySnapshot {
  return { status: r.status, grossAmount: r.grossAmount.toFixed(2), taxAmount: r.taxAmount.toFixed(2), netAmount: r.netAmount.toFixed(2), currency: r.currency, category: r.category, collectionMode: r.collectionMode ?? null };
}

export function snapshotsDiffer(a: RevenueMoneySnapshot, b: RevenueMoneySnapshot): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

const MAX_ROWS = 500;

export async function withRevenueAmendmentHistory<T>(
  tx: Prisma.TransactionClient,
  ctx: { tenantId: string; where: Prisma.RevenueEntryWhereInput; kind: RevenueAmendmentKind; reasonCode?: string; actorUserId?: string | null },
  apply: () => Promise<T>,
): Promise<T> {
  const before = await tx.revenueEntry.findMany({ where: { ...ctx.where, tenantId: ctx.tenantId }, take: MAX_ROWS });
  const result = await apply();
  if (before.length === 0) return result;
  const after = await tx.revenueEntry.findMany({ where: { id: { in: before.map((b) => b.id) }, tenantId: ctx.tenantId } });
  const afterById = new Map(after.map((a) => [a.id, a]));
  for (const b of before) {
    const a = afterById.get(b.id);
    if (!a) continue;
    const from = snapshotOf(b);
    const to = snapshotOf(a);
    if (!snapshotsDiffer(from, to)) continue;
    await tx.revenueAmendmentHistory.create({
      data: {
        tenantId: ctx.tenantId,
        clinicId: b.clinicId,
        revenueEntryId: b.id,
        kind: ctx.kind,
        beforeJson: from as unknown as Prisma.InputJsonValue,
        afterJson: to as unknown as Prisma.InputJsonValue,
        actorUserId: ctx.actorUserId ?? null,
        reasonCode: ctx.reasonCode ?? ctx.kind,
        revenuePostedAt: b.postedAt,
      },
    });
  }
  return result;
}
