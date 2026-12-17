/**
 * Depth Master 08 (role dashboards, owner and finance): billed, collected, outstanding and refunded are four different numbers and are never mixed.
 * Routed by `GET /dashboards/money-position` (DashboardController -> DashboardService.moneyPosition): the figures come from the ledger rows
 * (RevenueEntry) that every payment, split payment and refund already posts. `clinicIds` lets a branch-scoped viewer aggregate only the
 * clinics assigned to them (an empty list is fail-closed: no rows, zeros).
 *   billed      = collected + outstanding (every charge raised in the range, refunds excluded)
 *   collected   = money actually received (POSTED, positive, not a rejected transfer)
 *   outstanding = still owed (RECEIVABLE)
 *   refunded    = money given back (POSTED, negative)
 * Estimated opportunity (scheduled but unattended value) is NOT part of this view; it is shown separately and never added to revenue.
 */
import { Prisma, RevenueStatus, TransferVerificationStatus } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";

export interface MoneyPosition { currency: string; billed: number; collected: number; outstanding: number; refunded: number; netCollected: number; balanced: boolean; entryCount: number }
export interface MoneyRow { status: RevenueStatus; netAmount: number; rejectedTransfer?: boolean }

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Pure arithmetic over ledger rows, so the same rule is used by the database read model and by tests. */
export function positionOf(rows: readonly MoneyRow[], currency: string): MoneyPosition {
  let collected = 0, outstanding = 0, refunded = 0;
  for (const r of rows) {
    if (r.rejectedTransfer) continue;
    if (r.status === RevenueStatus.POSTED && r.netAmount >= 0) collected += r.netAmount;
    else if (r.status === RevenueStatus.POSTED) refunded += -r.netAmount;
    else if (r.status === RevenueStatus.RECEIVABLE && r.netAmount > 0) outstanding += r.netAmount;
  }
  const billed = collected + outstanding;
  return { currency, billed: r2(billed), collected: r2(collected), outstanding: r2(outstanding), refunded: r2(refunded), netCollected: r2(collected - refunded), balanced: Math.abs(billed - collected - outstanding) < 0.005, entryCount: rows.length };
}

export async function moneyPosition(
  prisma: PrismaService,
  tenantId: string,
  range: { from: Date; to: Date },
  opts: { clinicId?: string; clinicIds?: readonly string[]; currency?: string } = {},
): Promise<MoneyPosition> {
  const rows = await prisma.revenueEntry.findMany({
    where: {
      tenantId,
      postedAt: { gte: range.from, lt: range.to },
      status: { in: [RevenueStatus.POSTED, RevenueStatus.RECEIVABLE] },
      ...(opts.clinicId ? { clinicId: opts.clinicId } : opts.clinicIds !== undefined ? { clinicId: { in: [...opts.clinicIds] } } : {}),
      // One MoneyPosition is one currency: never add EGP rows to AED rows under a single label.
      ...(opts.currency ? { currency: opts.currency } : {}),
    },
    select: { status: true, netAmount: true, transferVerificationStatus: true },
  });
  return positionOf(rows.map((r) => ({ status: r.status, netAmount: Number(r.netAmount as Prisma.Decimal), rejectedTransfer: r.transferVerificationStatus === TransferVerificationStatus.REJECTED })), opts.currency ?? "EGP");
}
