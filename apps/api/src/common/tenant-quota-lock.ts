import type { Prisma } from "@prisma/client";

/**
 * Serialises the plan-quota count-then-insert decisions for one tenant: Free Forever patients and
 * monthly appointments, and the plan's clinician, branch and assistant-seat limits. Every caller
 * takes this same transaction-scoped advisory lock and counts through the same transaction, so
 * two concurrent creates cannot both pass the last seat or branch.
 */
export async function lockTenantQuota(tx: Prisma.TransactionClient, tenantId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`free-forever:${tenantId}`}))`;
}
