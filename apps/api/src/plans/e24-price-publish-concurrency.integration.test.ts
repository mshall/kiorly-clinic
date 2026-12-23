/**
 * E24 Pricing (Phase 0 estimate-engine test pass): publishing a plan price under concurrency, real Postgres, real PlansService, own market and cohort so no
 * seeded price is touched. Properties: parallel publications for one price segment leave exactly ONE active row with a unique, gapless version; an
 * earlier version is closed, never deleted (history kept); the maker-checker rule refuses self-approval and a missing record.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BillingInterval, PlanKey, Prisma, PriceUnit } from "@prisma/client";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { PlansService } from "./plans.service";
import { approvalFromSignedBody } from "./price-approval";
import { PriceIndexationService } from "./price-indexation.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const plans = new PlansService(svc, new PriceIndexationService(svc, new OutboxEventService(svc)));
const stamp = Date.now();

describe("E24 price publication under concurrency", () => {
  let planId = "", marketId = "";
  const body = (amount: string) => ({ marketId, currency: "EGP", interval: BillingInterval.MONTHLY, unit: PriceUnit.PER_TENANT, amount, cohortKey: `e24-${stamp}` }) as never;
  const actor = { userId: null, source: "CLINIC_PLATFORM" as const, ref: "e24-test" };
  before(async () => {
    await prisma.$connect();
    planId = (await prisma.plan.findUniqueOrThrow({ where: { key: PlanKey.PRO } })).id;
    marketId = (await prisma.market.create({ data: { code: `E24${String(stamp).slice(-6)}`, nameEn: "E24 market", hostCell: "frankfurt", defaultCurrency: "EGP", defaultLocale: "en", defaultTimezone: "Africa/Cairo", weekendDays: [5, 6], enabledLanguages: ["en"], defaultPhoneRegion: "EG" } as never })).id;
  });
  after(async () => {
    await prisma.planPrice.deleteMany({ where: { marketId } }).catch(() => undefined);
    await prisma.market.delete({ where: { id: marketId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("an earlier version is closed when a new one is published; nothing is deleted", async () => {
    const v1 = await plans.createPlanPriceAs(actor, planId, body("100.00"));
    const v2 = await plans.createPlanPriceAs(actor, planId, body("110.00"));
    assert.equal(v2.priceVersion, v1.priceVersion + 1);
    const rows = await prisma.planPrice.findMany({ where: { marketId, cohortKey: `e24-${stamp}` }, orderBy: { priceVersion: "asc" } });
    assert.equal(rows.length, 2);
    assert.ok(rows[0]!.validTo, "v1 closed");
  });

  it("6 parallel publications leave exactly one active row and unique versions", async () => {
    // Dedicated cohort — do not share the serial v1/v2 cohort (avoids counting its open window).
    const cohortKey = `e24-par-${stamp}`;
    const parBody = (amount: string) =>
      ({ marketId, currency: "EGP", interval: BillingInterval.MONTHLY, unit: PriceUnit.PER_TENANT, amount, cohortKey }) as never;
    const res = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => plans.createPlanPriceAs(actor, planId, parBody(`${200 + i}.00`))));
    const rows = await prisma.planPrice.findMany({ where: { marketId, cohortKey }, orderBy: { priceVersion: "asc" } });
    const now = new Date(Date.now() + 1000);
    const active = rows.filter((r) => r.validFrom <= now && (!r.validTo || r.validTo > now));
    const versions = rows.map((r) => r.priceVersion);
    assert.equal(new Set(versions).size, versions.length, `duplicate versions: ${versions.join(",")} (${res.filter((r) => r.status === "rejected").length} rejected)`);
    assert.equal(active.length, 1, `${active.length} active rows after parallel publish`);
  });

  it("a publication that waits on the segment lock is stamped after the holder that overtook it (deterministic reorder of the CI flake)", async () => {
    // Root cause of the one-off CI failure "2 active rows after parallel publish": a default validFrom was taken BEFORE the advisory lock. A call that read the clock
    // first but got the lock second carried an EARLIER validFrom than the row it had to supersede, so that row looked "not yet active" to it and was never closed.
    // Reproduce the reorder without timing luck: hold the segment lock in our own transaction, start A (it stamps its clock and blocks), then insert the overtaking
    // publication B (later validFrom) under the lock and release it.
    const cohortKey = `e24-reorder-${stamp}`;
    const segLock = `plan-price:${planId}:${marketId}:${BillingInterval.MONTHLY}:${PriceUnit.PER_TENANT}:${cohortKey}`;
    const bodyA = { marketId, currency: "EGP", interval: BillingInterval.MONTHLY, unit: PriceUnit.PER_TENANT, amount: "300.00", cohortKey } as never;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let held!: () => void;
    const holding = new Promise<void>((r) => (held = r));
    const holder = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${segLock}))`;
      held();
      await gate;
      await new Promise((r) => setTimeout(r, 25)); // B's row is stamped clearly later than A's clock read
      await tx.planPrice.create({ data: { planId, marketId, currency: "EGP", interval: BillingInterval.MONTHLY, unit: PriceUnit.PER_TENANT, amount: new Prisma.Decimal("299.00"), includedClinicians: 1, cohortKey, priceVersion: 1, validFrom: new Date() } });
    });
    await holding;
    const aDone = plans.createPlanPriceAs(actor, planId, bodyA);
    // wait until A is really blocked on the lock (a not-granted advisory lock in pg_locks), so its clock was read before B is written
    for (let i = 0; i < 200; i++) {
      const w = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted`;
      if (Number(w[0]!.n) > 0) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    release();
    await holder;
    const a = await aDone;
    const rows = await prisma.planPrice.findMany({ where: { marketId, cohortKey }, orderBy: { priceVersion: "asc" } });
    const now = new Date(Date.now() + 1000);
    const active = rows.filter((r) => r.validFrom <= now && (!r.validTo || r.validTo > now));
    assert.equal(active.length, 1, `${active.length} active rows: A must supersede the overtaking row`);
    assert.deepEqual(rows.map((r) => r.priceVersion), [1, 2], "versions are gapless and unique");
    assert.ok("id" in a && active[0]!.id === a.id, "the late publication is the active row");
  });

  it("maker-checker: the proposer cannot approve; a missing or malformed record is refused", () => {
    assert.throws(() => approvalFromSignedBody({ proposalId: "p1", proposedBy: "alice" }, "kiorly-admin:alice"), /proposed a price cannot approve/);
    assert.throws(() => approvalFromSignedBody(undefined, "kiorly-admin:bob"), /approved proposal/);
    assert.throws(() => approvalFromSignedBody({ proposalId: "p 1", proposedBy: "alice" }, "kiorly-admin:bob"));
    assert.deepEqual(approvalFromSignedBody({ proposalId: "p1", proposedBy: "alice" }, "kiorly-admin:bob"), { proposalId: "p1", proposedBy: "alice" });
  });
});
