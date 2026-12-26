import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ensureFixtureSubscription } from "../../prisma/kx-test-only-subscription";

type Row = Record<string, unknown>;
function fakePrisma(initial: Row | null) {
  let row = initial; const calls: string[] = [];
  const prisma = {
    subscription: {
      findUnique: async () => row,
      create: async ({ data }: { data: Row }) => { calls.push("create"); row = data; return data; },
      update: async ({ where, data }: { where: Row; data: Row }) => { calls.push("update"); assert.deepEqual(Object.keys(where), ["tenantId"]); row = { ...row, ...data }; return row; },
    },
  };
  return { prisma: prisma as never, calls, get row() { return row; } };
}
const good = { planId: "lite", planPriceId: "lp", status: "ACTIVE", interval: "MONTHLY", clinicianSeats: 1, cancelAtPeriodEnd: false, scheduledPlanId: null };

describe("kx-test-only fixture subscription (S16T re-run)", () => {
  it("creates it when absent", async () => {
    const f = fakePrisma(null);
    assert.equal(await ensureFixtureSubscription(f.prisma, "t1", "lite", "lp"), "created");
    assert.deepEqual(f.calls, ["create"]);
    assert.equal(f.row?.status, "ACTIVE");
  });
  it("resets a CANCELLED PRO subscription left by the lifecycle to ACTIVE on LITE with one seat", async () => {
    const f = fakePrisma({ ...good, planId: "pro", planPriceId: "pp", status: "CANCELLED", clinicianSeats: 2, cancelAtPeriodEnd: true, scheduledPlanId: "x" });
    assert.equal(await ensureFixtureSubscription(f.prisma, "t1", "lite", "lp"), "reset");
    assert.deepEqual(f.calls, ["update"]);
    assert.deepEqual([f.row?.planId, f.row?.planPriceId, f.row?.status, f.row?.clinicianSeats, f.row?.cancelAtPeriodEnd, f.row?.scheduledPlanId], ["lite", "lp", "ACTIVE", 1, false, null]);
  });
  it("is a no-op when already in the start state", async () => {
    const f = fakePrisma({ ...good });
    assert.equal(await ensureFixtureSubscription(f.prisma, "t1", "lite", "lp"), "unchanged");
    assert.deepEqual(f.calls, []);
  });
  it("resets when only the seat count drifted", async () => {
    const f = fakePrisma({ ...good, clinicianSeats: 2 });
    assert.equal(await ensureFixtureSubscription(f.prisma, "t1", "lite", "lp"), "reset");
  });
});
