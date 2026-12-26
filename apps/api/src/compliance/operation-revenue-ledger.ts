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
  /** W489 (FG-08 step 2): the staff member who corrected the contract, recorded in the amendment history. */
  actorUserId?: string | null,
): Promise<void> {
  const where = { tenantId, operationId, status: RevenueStatus.POSTED, category: "OPERATION" };
  await withRevenueAmendmentHistory(tx, { tenantId, where, kind: "CONTRACT_SYNC", actorUserId: actorUserId ?? null, writeSite: "revenue.contract_sync", systemJob: "operation-contract-sync" }, () => tx.revenueEntry.updateMany({ where, data }));
}