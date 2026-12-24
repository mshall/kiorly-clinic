import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CollectionError, InMemoryCollectionRepo, PayError, SyntheticMockPsp, applyPayStatus, applyDueDates, buildSchedule, collectInstalment, planState, reconcile,
  type InstalmentPlan, type MerchantResolver, type PlanChannel,
} from "./index";

/** SIMULATED synthetic merchants only. No real merchant, payer or money appears anywhere in these tests. */
const resolveMerchant: MerchantResolver = (plan, route) => (route.merchantModel === "STANDALONE" ? `loadtest-${plan.sellerRef}` : "loadtest-marketplace-sim");
const noFlags = () => false;

function setup(channel: PlanChannel, count = 3, total = 90_001) {
  const pay = new SyntheticMockPsp();
  const repo = new InMemoryCollectionRepo();
  const plan0 = buildSchedule({ planId: `plan-${channel.toLowerCase()}`, channel, country: "EG", payerRef: "patient-synth-1", sellerRef: "provider-synth-1", totalMinor: total, currency: "EGP", count, firstDueDate: "2027-01-10" });
  return { pay, repo, plan0, deps: { repo, pay, resolveMerchant, isFlagOn: noFlags } };
}

for (const channel of ["STANDALONE", "MARKETPLACE"] as const) {
  describe(`synthetic end to end, ${channel} channel, mock PSP and SIMULATED merchant`, () => {
    it("full plan: collect each due instalment, owner confirms, reconcile completes the plan, totals match exactly", async () => {
      const { pay, repo, plan0, deps } = setup(channel);
      let plans = new Map([[plan0.planId, applyDueDates(plan0, "2027-03-15", 90)]]);
      for (const seq of [1, 2, 3]) {
        const r = await collectInstalment(plans.get(plan0.planId)!, seq, deps);
        assert.equal(r.record.merchantModel, channel);
        assert.equal(r.record.merchantRef, channel === "STANDALONE" ? "loadtest-provider-synth-1" : "loadtest-marketplace-sim");
        assert.equal(r.record.mode, "SYNTHETIC");
        plans.set(plan0.planId, r.plan);
        pay.simulateCapture(r.record.payId!);
      }
      const rec = await reconcile(plans, repo, pay);
      const done = rec.plans.get(plan0.planId)!;
      assert.equal(planState(done), "COMPLETED");
      assert.deepEqual(rec.report.findings, []);
      assert.equal(pay.capturedMinor(), plan0.totalMinor);
      assert.equal(rec.report.byMerchantModel[channel]!.succeededMinor, plan0.totalMinor);
      assert.equal(pay.paymentCount(), 3);
    });

    it("same call twice and 20 concurrent calls create exactly one payment", async () => {
      const { pay, plan0, deps } = setup(channel);
      const due = applyDueDates(plan0, "2027-01-10");
      const results = await Promise.allSettled(Array.from({ length: 20 }, () => collectInstalment(due, 1, deps)));
      assert.equal(pay.paymentCount(), 1);
      const ok = results.filter((r) => r.status === "fulfilled");
      assert.ok(ok.length >= 1);
      for (const r of results) if (r.status === "rejected") assert.ok(r.reason instanceof CollectionError && r.reason.code === "COLLECTION_IN_FLIGHT");
    });

    it("owner outage keeps the record REQUESTED under one key; the retry replays and still makes one payment", async () => {
      const { pay, repo, plan0, deps } = setup(channel);
      const due = applyDueDates(plan0, "2027-01-10");
      pay.setOutage(true);
      const a = await collectInstalment(due, 1, deps);
      assert.equal(a.record.status, "REQUESTED");
      assert.equal(a.record.payId, null);
      pay.setOutage(false);
      const b = await collectInstalment(a.plan, 1, deps);
      assert.equal(b.record.key, a.record.key);
      assert.equal(b.record.status, "PENDING");
      assert.equal(pay.paymentCount(), 1);
      assert.equal(repo.all().length, 1);
    });

    it("failed attempt then retry uses a new epoch key; a collected instalment cannot be collected again", async () => {
      const { pay, repo, plan0, deps } = setup(channel);
      let plan = applyDueDates(plan0, "2027-01-10");
      const a = await collectInstalment(plan, 1, deps);
      pay.simulateFailure(a.record.payId!);
      const rec1 = await reconcile(new Map([[plan.planId, a.plan]]), repo, pay);
      plan = rec1.plans.get(plan.planId)!;
      assert.equal(plan.instalments[0]!.state, "FAILED");
      const b = await collectInstalment(plan, 1, deps);
      assert.equal(b.record.epoch, 1);
      assert.notEqual(b.record.key, a.record.key);
      pay.simulateCapture(b.record.payId!);
      const rec2 = await reconcile(new Map([[plan.planId, b.plan]]), repo, pay);
      plan = rec2.plans.get(plan.planId)!;
      assert.equal(plan.instalments[0]!.state, "COLLECTED");
      await assert.rejects(() => collectInstalment(plan, 1, deps), (e: unknown) => e instanceof CollectionError && e.code === "ALREADY_COLLECTED");
    });

    it("unknown owner status fails closed: no new attempt until a fact arrives; duplicate and late callbacks change nothing", async () => {
      const { pay, repo, plan0, deps } = setup(channel);
      const a = await collectInstalment(applyDueDates(plan0, "2027-01-10"), 1, deps);
      pay.simulateUnknown(a.record.payId!);
      const r1 = await reconcile(new Map([[a.plan.planId, a.plan]]), repo, pay);
      const unknownPlan = r1.plans.get(a.plan.planId)!;
      assert.equal(unknownPlan.instalments[0]!.state, "COLLECTION_UNKNOWN");
      await assert.rejects(() => collectInstalment(unknownPlan, 1, deps), (e: unknown) => e instanceof CollectionError && e.code === "COLLECTION_IN_FLIGHT");
      assert.equal(pay.paymentCount(), 1);
      pay.simulateCapture(a.record.payId!);
      pay.simulateCapture(a.record.payId!);
      pay.simulateFailure(a.record.payId!);
      const r2 = await reconcile(r1.plans, repo, pay);
      assert.equal(r2.plans.get(a.plan.planId)!.instalments[0]!.state, "COLLECTED");
      const r3 = await reconcile(r2.plans, repo, pay);
      assert.equal(r3.report.applied, 0);
      assert.equal(pay.capturedMinor(), a.record.amountMinor);
    });

    it("an instalment that is not yet due cannot be collected, and a seller without an enabled merchant gets SELLER_NOT_ENABLED_FOR_PAY", async () => {
      const { plan0, deps } = setup(channel);
      await assert.rejects(() => collectInstalment(plan0, 1, deps), (e: unknown) => e instanceof CollectionError && e.code === "INSTALMENT_NOT_COLLECTABLE");
      await assert.rejects(() => collectInstalment(applyDueDates(plan0, "2027-01-10"), 1, { ...deps, resolveMerchant: () => null }), (e: unknown) => e instanceof CollectionError && e.code === "SELLER_NOT_ENABLED_FOR_PAY");
    });

    it("an owner amount that differs from the record is a finding, never a collected instalment", async () => {
      const { pay, repo, plan0, deps } = setup(channel);
      const a = await collectInstalment(applyDueDates(plan0, "2027-01-10"), 1, deps);
      const res = applyPayStatus(a.plan, a.record, "SUCCEEDED", repo, a.record.amountMinor + 1);
      assert.equal(res.plan.instalments[0]!.state, "COLLECTION_UNKNOWN");
      assert.equal(pay.capturedMinor(), 0);
    });
  });
}

describe("channel-specific behaviour across the two channels", () => {
  it("the mock PSP refuses any merchant that is not SIMULATED, so a real merchant cannot reach it", async () => {
    const { plan0, deps } = setup("STANDALONE");
    await assert.rejects(() => collectInstalment(applyDueDates(plan0, "2027-01-10"), 1, { ...deps, resolveMerchant: () => "acme-real-clinic" }), (e: unknown) => e instanceof PayError && e.code === "NOT_SYNTHETIC_MERCHANT");
  });
  it("a plan that mixes merchant models without a recorded switch is reported by reconciliation", async () => {
    const a = setup("STANDALONE");
    const plan: InstalmentPlan = applyDueDates(a.plan0, "2027-01-10");
    const first = await collectInstalment(plan, 1, a.deps);
    a.pay.simulateFailure(first.record.payId!);
    const rec = await reconcile(new Map([[plan.planId, first.plan]]), a.repo, a.pay);
    const asMarketplace: InstalmentPlan = { ...rec.plans.get(plan.planId)!, channel: "MARKETPLACE" };
    const second = await collectInstalment(asMarketplace, 1, a.deps);
    assert.equal(second.record.merchantModel, "MARKETPLACE");
    const r2 = await reconcile(new Map([[plan.planId, second.plan]]), a.repo, a.pay);
    assert.ok(r2.report.findings.some((f) => f.kind === "MIXED_MERCHANT_MODEL"));
  });
});
