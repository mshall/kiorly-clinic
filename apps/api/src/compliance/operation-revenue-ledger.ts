import { Prisma, RevenueStatus } from "@prisma/client";
import { withRevenueAmendmentHistory } from "./revenue-amendment-history";

/** Admin correction of legacy OPERATION contract row (blocked when fiscal receipts exist). */
export async function syncPostedOperationContractRevenue(
  tx: Prisma.TransactionClient,
  tenantId: string,
  operationId: string,
  data: Pick<
    Prisma.RevenueEntryUncheckedUpdateManyInput,
    "clinicId" | "description" | "grossAmount" | "netAmount" | "currency"
  >,
): Promise<void> {
  const where = { tenantId, operationId, status: RevenueStatus.POSTED, category: "OPERATION" };
  await withRevenueAmendmentHistory(tx, { tenantId, where, kind: "CONTRACT_SYNC" }, () => tx.revenueEntry.updateMany({ where, data }));
}