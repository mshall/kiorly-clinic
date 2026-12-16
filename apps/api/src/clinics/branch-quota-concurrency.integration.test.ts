import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BillingInterval, PlanKey, SubscriptionStatus } from "@prisma/client";
import { ensurePlanCatalog } from "../../prisma/plan-catalog-seed";
import { ensurePlanEntitlements } from "../../prisma/plans.seed";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { ClinicsService } from "./clinics.service";

/** S01: the max_branches quota is enforced atomically by a tenant advisory lock inside ClinicsService.create. */
const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;
const entitlements = new EntitlementsService(ps);
const clinics = new ClinicsService(ps, entitlements);

describe("S01 branch quota concurrency (real DB)", () => {
  let tenantId: string;

  before(async () => {
    await prisma.$connect();
    await ensurePlanCatalog(prisma);
    await ensurePlanEntitlements(prisma);
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const plan = await prisma.plan.findUniqueOrThrow({ where: { key: PlanKey.LITE } });
    const tenant = await prisma.tenant.create({
      data: { name: `S01 branch quota ${Date.now()}`, deploymentCell: "frankfurt", marketId: market.id },
    });
    tenantId = tenant.id;
    await prisma.subscription.create({
      data: {
        tenantId,
        planId: plan.id,
        status: SubscriptionStatus.ACTIVE,
        interval: BillingInterval.MONTHLY,
        clinicianSeats: 1,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
      },
    });
  });

  after(async () => {
    await prisma.clinic.deleteMany({ where: { tenantId } });
    await prisma.subscription.deleteMany({ where: { tenantId } });
    await prisma.tenant.deleteMany({ where: { id: tenantId } });
    await prisma.$disconnect();
  });

  it("three concurrent clinic creates on max_branches=1 yield exactly one clinic", async () => {
    const base = { nameEn: "Branch", nameAr: "فرع", city: "Town" } as never;
    const results = await Promise.allSettled([clinics.create(tenantId, base), clinics.create(tenantId, base), clinics.create(tenantId, base)]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1, "exactly one branch created");
    assert.equal(await prisma.clinic.count({ where: { tenantId } }), 1);
  });
});
