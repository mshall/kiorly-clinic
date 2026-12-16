import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PlanKey, SubscriptionStatus } from "@prisma/client";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { FreeForeverLimitException, FreeForeverService } from "./free-forever.service";
import { FREE_FOREVER_LIMITS } from "./free-forever.plan";

type Row = Record<string, unknown>;

function fakes(opts: { flagOn: boolean; enrolment?: Row | null; patients?: number; appts?: number; basePlanMods?: Record<string, unknown>; storageBytesUsed?: bigint }) {
  const enrolments: Row[] = opts.enrolment ? [{ tenantId: "t1", ...opts.enrolment }] : [];
  const intents: Row[] = [];
  const apptWheres: unknown[] = [];
  let deletes = 0;
  const prisma = {
    freeForeverEnrolment: {
      findUnique: async () => enrolments[0] ?? null,
      create: async ({ data }: { data: Row }) => (enrolments[0] = { id: "e1", ...data }),
      update: async ({ data }: { data: Row }) => (enrolments[0] = { ...enrolments[0], ...data }),
      updateMany: async ({ data }: { data: Row }) => {
        enrolments[0] = { ...enrolments[0], ...data };
        return { count: 1 };
      },
    },
    freeForeverUpgradeIntent: {
      findFirst: async () => intents.find((i) => i.status === "OPEN") ?? null,
      create: async ({ data }: { data: Row }) => {
        const r = { id: `i${intents.length + 1}`, ...data };
        intents.push(r);
        return r;
      },
      update: async ({ data }: { data: Row }) => Object.assign(intents[0]!, data),
    },
    patient: { count: async () => opts.patients ?? 0, deleteMany: async () => void deletes++ },
    appointment: { count: async (args: { where?: unknown }) => { apptWheres.push(args?.where); return opts.appts ?? 0; } },
    clinic: {
      count: async () => 1,
      findFirst: async (args: { select?: Record<string, unknown> }) => (args?.select?.id ? { id: "c1" } : { timezone: "Africa/Cairo" }),
    },
    tenant: { findFirst: async () => ({ market: { defaultTimezone: "Africa/Cairo" }, storageBytesUsed: opts.storageBytesUsed ?? 0n }) },
    user: { count: async () => 0 },
    subscription: {
      findUnique: async () => ({
        status: SubscriptionStatus.ACTIVE,
        planId: "p",
        trialPlanId: null,
        trialPlan: null,
        plan: { key: PlanKey.PRO },
        clinicianSeats: 5,
        liteReadOnlyGraceUntil: null,
        previousPlanId: null,
      }),
    },
    planEntitlement: { findMany: async () => Object.entries({ mod_clinical: true, mod_hr: true, mod_expenses: true, mod_messaging: true, max_clinicians: 5, ...(opts.basePlanMods ?? {}) }).map(([key, valueJson]) => ({ key, valueJson })) },
    tenantEntitlementOverride: { findMany: async () => [] },
    employee: { findMany: async () => [] },
  };
  const flags = { isEnabled: async () => opts.flagOn, evaluate: async () => ({ effective: false }) };
  const ent = new EntitlementsService(prisma as never);
  const svc = new FreeForeverService(prisma as never, flags as never, ent);
  svc.onModuleInit();
  const owner = { userId: "u1", tenantId: "t1", role: "CLINIC_ADMIN", isTenantOwner: true } as never;
  return { svc, ent, prisma, enrolments, intents, apptWheres, owner, deletes: () => deletes };
}

describe("flag OFF = no behaviour change", () => {
  it("an enrolled organisation keeps its paid entitlements and is never limited while the flag is OFF", async () => {
    const f = fakes({ flagOn: false, enrolment: { status: "ACTIVE" }, patients: 10_000 });
    const r = await f.ent.resolve("t1");
    assert.equal(r.overlay, undefined);
    assert.equal(r.entitlements.mod_hr, true);
    assert.equal(r.entitlements.max_clinicians, 5);
    await f.svc.assertCanCreate("t1", "patients");
    await f.svc.assertCanCreate("t1", "monthly_appointments", { at: new Date() });
  });
  it("flag ON but not enrolled: nothing changes either", async () => {
    const f = fakes({ flagOn: true, enrolment: null, patients: 10_000 });
    const r = await f.ent.resolve("t1");
    assert.equal(r.overlay, undefined);
    assert.equal(r.entitlements.mod_hr, true);
    await f.svc.assertCanCreate("t1", "patients");
  });
});

describe("flag ON + enrolled", () => {
  it("overlay replaces the paid map; previously paid modules become read-only, not hidden, after a downgrade", async () => {
    const f = fakes({ flagOn: true, enrolment: { status: "ACTIVE", downgradedFromPlan: "PRO" } });
    const r = await f.ent.resolve("t1");
    assert.equal(r.overlay, "FREE_FOREVER");
    assert.equal(r.entitlements.mod_hr, false);
    assert.equal(r.entitlements.mod_messaging, false);
    assert.equal(r.entitlements.mod_clinical, true);
    assert.equal(r.entitlements.max_clinicians, FREE_FOREVER_LIMITS.clinicians);
    assert.deepEqual(r.liteGrace?.readOnlyKeys, ["mod_expenses", "mod_hr", "mod_messaging"]);
    // read of a read-only module passes, a write needs an upgrade
    await f.ent.requireEntitlement("t1", "mod_hr", { readOnlyRequest: true });
    await assert.rejects(() => f.ent.requireEntitlement("t1", "mod_hr"), { status: 402 });
  });
  it("patient creation refused at the limit with 402 and a code; below it passes", async () => {
    const f = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, patients: FREE_FOREVER_LIMITS.patients });
    await assert.rejects(
      () => f.svc.assertCanCreate("t1", "patients"),
      (e: unknown) => {
        assert.ok(e instanceof FreeForeverLimitException);
        assert.equal(e.getStatus(), 402);
        assert.equal((e.getResponse() as { code: string }).code, "FREE_FOREVER_LIMIT_REACHED");
        return true;
      },
    );
    const ok = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, patients: FREE_FOREVER_LIMITS.patients - 1 });
    await ok.svc.assertCanCreate("t1", "patients");
  });
  it("monthly appointment cap", async () => {
    const f = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, appts: FREE_FOREVER_LIMITS.monthly_appointments });
    await assert.rejects(() => f.svc.assertCanCreate("t1", "monthly_appointments"), FreeForeverLimitException);
  });
  it("monthly appointment usage uses the clinic's local month (Cairo), not UTC", async () => {
    const f = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, appts: 0 });
    await f.svc.measureUsage("t1", new Date("2026-12-31T22:30:00Z"));
    const where = f.apptWheres.at(-1) as { startsAt?: { gte?: Date; lt?: Date } };
    assert.equal(where.startsAt?.gte?.toISOString(), "2026-12-31T22:00:00.000Z");
    assert.equal(where.startsAt?.lt?.toISOString(), "2027-01-31T22:00:00.000Z");
  });
  it("a transaction quota check takes the tenant advisory lock and counts through the transaction (S01)", async () => {
    // the fake main client says 0 patients; the transaction says the limit: a refusal proves the count came from tx
    const f = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, patients: 0 });
    const locks: unknown[] = [];
    const tx = {
      $executeRaw: async (_strings: TemplateStringsArray, ...values: unknown[]) => { locks.push(values[0]); return 0; },
      patient: { count: async () => FREE_FOREVER_LIMITS.patients },
      appointment: { count: async () => 0 },
      clinic: { count: async () => 1 },
      user: { count: async () => 0 },
      tenant: { findFirst: async () => ({ storageBytesUsed: 0n }) },
    };
    await assert.rejects(() => f.svc.assertCanCreate("t1", "patients", { tx: tx as never }), FreeForeverLimitException);
    assert.equal(locks.length, 1);
    assert.equal(locks[0], "free-forever:t1");
  });
});

describe("enrol, downgrade and upgrade intent", () => {
  it("enrol over the limits deletes nothing, blocks creation only, and records the downgrade source", async () => {
    const f = fakes({ flagOn: true, enrolment: null, patients: 400 });
    const r = await f.svc.enrol(f.owner);
    assert.equal(r.alreadyEnrolled, false);
    const d = r.downgrade!;
    assert.equal(d.deleteCount, 0);
    assert.deepEqual(d.creationBlocked, ["patients"]);
    assert.ok(d.readOnlyModules.includes("mod_hr"));
    assert.equal(f.enrolments[0]!.downgradedFromPlan, "PRO");
    assert.equal(f.deletes(), 0);
    // existing 400 patients stay (we only count), new creation refused
    await assert.rejects(() => f.svc.assertCanCreate("t1", "patients"), FreeForeverLimitException);
  });
  it("enrol is idempotent and only owners or admins may do it", async () => {
    const f = fakes({ flagOn: true, enrolment: { status: "ACTIVE" } });
    assert.equal((await f.svc.enrol(f.owner)).alreadyEnrolled, true);
    await assert.rejects(() => f.svc.enrol({ userId: "u2", tenantId: "t1", role: "RECEPTIONIST" } as never), { status: 403 });
  });
  it("upgrade intent records an intent only: no amount, no card, no charge; one OPEN intent per organisation", async () => {
    const f = fakes({ flagOn: true, enrolment: { status: "ACTIVE" } });
    const a = await f.svc.createUpgradeIntent(f.owner, PlanKey.PRO);
    assert.equal(a.collectsMoney, false);
    assert.equal(a.intent.paymentStep, "BLOCKED_BY_PAYMENT_GATE");
    assert.equal(a.paymentGate.open, false);
    assert.ok(!("amount" in a.intent) && !("price" in a.intent));
    await f.svc.createUpgradeIntent(f.owner, PlanKey.CLINIC);
    assert.equal(f.intents.length, 1);
    assert.equal(f.intents[0]!.targetPlan, PlanKey.CLINIC);
  });
  it("upgrade intent is refused for an organisation that is not on Free Forever, and for plans off the ladder", async () => {
    const f = fakes({ flagOn: true, enrolment: null });
    await assert.rejects(() => f.svc.createUpgradeIntent(f.owner, PlanKey.PRO), { status: 403 });
    const g = fakes({ flagOn: true, enrolment: { status: "ACTIVE" } });
    await assert.rejects(() => g.svc.createUpgradeIntent(g.owner, PlanKey.NURSE_PRO), { status: 403 });
  });
  it("graduate ends the enrolment and keeps the row", async () => {
    const f = fakes({ flagOn: true, enrolment: { status: "ACTIVE" } });
    await f.svc.graduate("t1");
    assert.equal(f.enrolments[0]!.status, "ENDED");
    assert.equal(await f.svc.isActive("t1"), false);
  });
});

describe("S02 Free Forever storage measurement", () => {
  it("reports storage_mb from the tenant byte gauge and rounds up, so one byte over is over", async () => {
    const exact = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, storageBytesUsed: BigInt(250 * 1024 * 1024) });
    const e = await exact.svc.measureUsage("t1");
    assert.equal(e.storage_mb, 250);
    const over = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, storageBytesUsed: BigInt(250 * 1024 * 1024 + 1) });
    const o = await over.svc.measureUsage("t1");
    assert.equal(o.storage_mb, 251);
  });

  it("no longer reports storage_mb as unmeasured", async () => {
    const f = fakes({ flagOn: true, enrolment: { status: "ACTIVE" } });
    const st = await f.svc.status(f.owner);
    assert.deepEqual(st.unmeasured, []);
    assert.equal(st.resources.find((r) => r.resource === "storage_mb")?.used, 0);
  });
});

describe("S02 Free Forever storage cap (byte exact)", () => {
  const MB = 1024 * 1024;
  it("allows exactly 250 MB and refuses one byte beyond", async () => {
    const below = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, storageBytesUsed: BigInt(250 * MB - 1), basePlanMods: { storage_mb: 250 } });
    await below.svc.assertCanStoreBytes("t1", 1);
    await assert.rejects(() => below.svc.assertCanStoreBytes("t1", 2), FreeForeverLimitException);
  });
  it("refuses any byte once the cap is reached", async () => {
    const at = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, storageBytesUsed: BigInt(250 * MB), basePlanMods: { storage_mb: 250 } });
    await assert.rejects(() => at.svc.assertCanStoreBytes("t1", 1), FreeForeverLimitException);
  });
  it("flag off or not enrolled does not enforce; an enrolled tenant gets the 250 MB overlay limit", async () => {
    const off = fakes({ flagOn: false, enrolment: { status: "ACTIVE" }, storageBytesUsed: BigInt(999 * MB), basePlanMods: { storage_mb: 250 } });
    await off.svc.assertCanStoreBytes("t1", 10);
    const notEnrolled = fakes({ flagOn: true, enrolment: null, storageBytesUsed: BigInt(999 * MB) });
    await notEnrolled.svc.assertCanStoreBytes("t1", 10);
    const enrolled = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, storageBytesUsed: BigInt(999 * MB) });
    await assert.rejects(() => enrolled.svc.assertCanStoreBytes("t1", 10), FreeForeverLimitException);
  });
  it("a tx call takes the tenant quota lock and reads usage through that tx", async () => {
    const f = fakes({ flagOn: true, enrolment: { status: "ACTIVE" }, storageBytesUsed: 0n, basePlanMods: { storage_mb: 250 } });
    const locks: unknown[] = [];
    const tx = {
      $executeRaw: async (_strings: TemplateStringsArray, ...values: unknown[]) => { locks.push(values[0]); return 0; },
      tenant: { findFirst: async () => ({ storageBytesUsed: BigInt(250 * MB) }) },
    };
    await assert.rejects(() => f.svc.assertCanStoreBytes("t1", 1, { tx: tx as never }), FreeForeverLimitException);
    assert.equal(locks[0], "free-forever:t1");
  });
});
