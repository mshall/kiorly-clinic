import type { PrismaClient } from "@prisma/client";

/**
 * W568: `ensure` must be re-runnable. The journey lifecycle (S16T) ends with the fixture subscription on PRO or CANCELLED, and the old `ensure` only created a
 * subscription when none existed, so a second journey run failed at its first check ("must start ACTIVE on LITE"). Now an existing fixture subscription is put back to
 * ACTIVE on the priced LITE row with one seat and a fresh 30-day period. It only ever touches the fixture tenant's own subscription row (the caller passes that tenant id).
 */
export async function ensureFixtureSubscription(
  prisma: Pick<PrismaClient, "subscription">,
  tenantId: string,
  litePlanId: string,
  litePriceId: string,
): Promise<"created" | "reset" | "unchanged"> {
  const now = new Date();
  const data = {
    planId: litePlanId, planPriceId: litePriceId, status: "ACTIVE" as const, interval: "MONTHLY" as const, clinicianSeats: 1,
    currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 30 * 86_400_000),
  };
  const reset = { ...data, cancelAtPeriodEnd: false, scheduledPlanId: null, scheduledPlanPriceId: null };
  const existing = await prisma.subscription.findUnique({ where: { tenantId } });
  if (!existing) { await prisma.subscription.create({ data: { tenantId, ...data } }); return "created"; }
  if (existing.planId === litePlanId && existing.planPriceId === litePriceId && existing.status === "ACTIVE" && existing.clinicianSeats === 1 && existing.interval === "MONTHLY" && !existing.cancelAtPeriodEnd && !existing.scheduledPlanId) return "unchanged";
  await prisma.subscription.update({ where: { tenantId }, data: reset });
  return "reset";
}
