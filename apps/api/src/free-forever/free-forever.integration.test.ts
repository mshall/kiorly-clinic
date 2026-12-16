import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { PlanKey } from "@prisma/client";
import { ensurePlanCatalog } from "../../prisma/plan-catalog-seed";
import { ensurePlanEntitlements } from "../../prisma/plans.seed";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { FreeForeverLimitException, FreeForeverService } from "./free-forever.service";
import { FREE_FOREVER_LIMITS } from "./free-forever.plan";

/** Real DB: tables, overlay, never-delete downgrade, intent-only upgrade. Flag evaluation is stubbed (the flag registry has its own tests). */
const prisma = createPrismaClient();
const ent = new EntitlementsService(prisma as unknown as PrismaService);
let flagOn = true;
const flags = { isEnabled: async () => flagOn, evaluate: async () => ({ effective: false }) };
const svc = new FreeForeverService(prisma as unknown as PrismaService, flags as never, ent);

describe("Free Forever (integration)", () => {
  let tenantId: string;
  let owner: never;
  let prevSub: { planId: string; status: never; clinicianSeats: number } | null = null;

  before(async () => {
    await prisma.$connect();
    await ensurePlanCatalog(prisma);
    await ensurePlanEntitlements(prisma);
    const tenant = await prisma.tenant.findFirstOrThrow({ orderBy: { createdAt: "asc" } });
    tenantId = tenant.id;
    owner = { userId: "ff-test", tenantId, role: "CLINIC_ADMIN", isTenantOwner: true } as never;
    const pro = await prisma.plan.findUniqueOrThrow({ where: { key: PlanKey.PRO } });
    const sub = await prisma.subscription.findUnique({ where: { tenantId } });
    if (sub) prevSub = { planId: sub.planId, status: sub.status as never, clinicianSeats: sub.clinicianSeats };
    await prisma.subscription.update({ where: { tenantId }, data: { planId: pro.id, status: "ACTIVE", trialPlanId: null, clinicianSeats: 5 } });
    await prisma.freeForeverEnrolment.deleteMany({ where: { tenantId } });
    await prisma.freeForeverUpgradeIntent.deleteMany({ where: { tenantId } });
    svc.onModuleInit();
  });

  after(async () => {
    await prisma.freeForeverEnrolment.deleteMany({ where: { tenantId } });
    await prisma.freeForeverUpgradeIntent.deleteMany({ where: { tenantId } });
    if (prevSub) await prisma.subscription.update({ where: { tenantId }, data: prevSub }).catch(() => undefined);
    ent.setOverlay(null);
    await prisma.$disconnect();
  });

  it("not enrolled: paid entitlements unchanged", async () => {
    const r = await ent.resolve(tenantId);
    assert.equal(r.overlay, undefined);
    assert.equal(r.entitlements.mod_hr, true);
  });

  it("enrol: nothing deleted, overlay applies, paid modules become read-only", async () => {
    const before = await prisma.patient.count({ where: { tenantId } });
    const r = await svc.enrol(owner);
    assert.equal(r.alreadyEnrolled, false);
    assert.equal(await prisma.patient.count({ where: { tenantId } }), before, "no patient is deleted");
    const resolved = await ent.resolve(tenantId);
    assert.equal(resolved.overlay, "FREE_FOREVER");
    assert.equal(resolved.entitlements.mod_hr, false);
    assert.equal(resolved.entitlements.max_clinicians, FREE_FOREVER_LIMITS.clinicians);
    assert.ok(resolved.liteGrace?.readOnlyKeys.includes("mod_hr"));
  });

  it("flag OFF: overlay disappears and nothing is limited", async () => {
    flagOn = false;
    try {
      const resolved = await ent.resolve(tenantId);
      assert.equal(resolved.overlay, undefined);
      assert.equal(resolved.entitlements.mod_hr, true);
      await svc.assertCanCreate(tenantId, "patients");
    } finally {
      flagOn = true;
    }
  });

  it("limit is enforced from real counts", async () => {
    const used = await prisma.patient.count({ where: { tenantId, deletedAt: null } });
    if (used >= FREE_FOREVER_LIMITS.patients) {
      await assert.rejects(() => svc.assertCanCreate(tenantId, "patients"), FreeForeverLimitException);
    } else {
      await svc.assertCanCreate(tenantId, "patients");
      await assert.rejects(() => svc.assertCanCreate(tenantId, "patients", { adding: FREE_FOREVER_LIMITS.patients - used + 1 }), FreeForeverLimitException);
    }
  });

  it("the 250 MB storage cap is byte-exact and concurrent uploads cannot both take the last byte (S02)", async () => {
    const row = await prisma.freeForeverEnrolment.findUnique({ where: { tenantId } });
    if (!row || row.status !== "ACTIVE") await svc.enrol(owner);
    const prev = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { storageBytesUsed: true } });
    const cap = BigInt(FREE_FOREVER_LIMITS.storage_mb) * 1024n * 1024n;
    try {
      await prisma.tenant.update({ where: { id: tenantId }, data: { storageBytesUsed: cap - 1n } });
      const run = () =>
        prisma.$transaction(async (tx) => {
          await svc.assertCanStoreBytes(tenantId, 1, { tx });
          await tx.tenant.update({ where: { id: tenantId }, data: { storageBytesUsed: { increment: 1n } } });
        });
      const results = await Promise.allSettled([run(), run(), run()]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1, "exactly one concurrent upload takes the last byte");
      const after = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { storageBytesUsed: true } });
      assert.equal(after.storageBytesUsed, cap);
      await assert.rejects(() => svc.assertCanStoreBytes(tenantId, 1), FreeForeverLimitException);
    } finally {
      await prisma.tenant.update({ where: { id: tenantId }, data: { storageBytesUsed: prev.storageBytesUsed } });
    }
  });

  it("upgrade intent persists with no money fields and a single OPEN row", async () => {
    await svc.createUpgradeIntent(owner, PlanKey.PRO);
    await svc.createUpgradeIntent(owner, PlanKey.CLINIC);
    const rows = await prisma.freeForeverUpgradeIntent.findMany({ where: { tenantId, status: "OPEN" } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.targetPlan, PlanKey.CLINIC);
    assert.equal(rows[0]!.paymentStep, "BLOCKED_BY_PAYMENT_GATE");
  });

  it("graduate ends the enrolment and keeps the row", async () => {
    await svc.graduate(tenantId);
    const row = await prisma.freeForeverEnrolment.findUniqueOrThrow({ where: { tenantId } });
    assert.equal(row.status, "ENDED");
    assert.equal((await ent.resolve(tenantId)).overlay, undefined);
  });
});
