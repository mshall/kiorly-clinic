import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decideResolution, effectiveOverpaymentPolicy, parseOverpaymentPolicy, revenuePerAllocation, splitOverpayment, summarizeOverpayments } from "./overpayment-policy";

const base = { currency: "EGP", paymentId: "p1", nowMs: 1_800_000_000_000, owner: "u1" };

describe("V5 FIN-05 overpayment policy wiring (pure)", () => {
  it("flag OFF or unknown stored value always behaves as REJECT", () => {
    assert.equal(effectiveOverpaymentPolicy(false, "CREDIT_ON_ACCOUNT"), "REJECT");
    assert.equal(effectiveOverpaymentPolicy(true, "CREDIT_ON_ACCOUNT"), "CREDIT_ON_ACCOUNT");
    assert.equal(effectiveOverpaymentPolicy(true, "garbage"), "REJECT");
    assert.equal(effectiveOverpaymentPolicy(true, null), "REJECT");
    assert.equal(parseOverpaymentPolicy(" refund_pending "), "REFUND_PENDING");
    assert.equal(parseOverpaymentPolicy("PREVENT"), null);
  });

  it("600 received vs 500 outstanding: reject, credit and refund-pending outcomes", () => {
    const rej = splitOverpayment({ ...base, outstanding: 500, received: 600, policy: "REJECT" });
    assert.deepEqual(rej, { ok: false, code: "OVERPAYMENT_PREVENTED", excessAmount: 100 });
    const credit = splitOverpayment({ ...base, outstanding: 500, received: 600, policy: "CREDIT_ON_ACCOUNT" });
    assert.ok(credit.ok && credit.excess);
    if (credit.ok && credit.excess) {
      assert.deepEqual([credit.appliedAmount, credit.excessAmount], [500, 100]);
      assert.ok(credit.plan.journal.some((l) => l.account === "UNAPPLIED_CREDIT_LIABILITY" && l.minor === 10000));
      assert.equal(credit.plan.exception, undefined);
    }
    const refund = splitOverpayment({ ...base, outstanding: 500, received: 600, policy: "REFUND_PENDING" });
    assert.ok(refund.ok && refund.excess && refund.plan.exception?.requiresApproval === true);
  });

  it("exact and partial payments are never an overpayment under any policy", () => {
    for (const policy of ["REJECT", "CREDIT_ON_ACCOUNT", "REFUND_PENDING"] as const) {
      assert.deepEqual(splitOverpayment({ ...base, outstanding: 500, received: 500, policy }), { ok: true, excess: false, appliedAmount: 500, excessAmount: 0 });
      assert.equal(splitOverpayment({ ...base, outstanding: 500, received: 120.5, policy }).ok, true);
    }
  });

  it("cents are exact (no float drift) and unsupported currency is an explicit refusal", () => {
    const r = splitOverpayment({ ...base, outstanding: 0.1, received: 0.3, policy: "CREDIT_ON_ACCOUNT" });
    assert.ok(r.ok && r.excess && r.excessAmount === 0.2 && r.appliedAmount === 0.1);
    const sar = splitOverpayment({ ...base, currency: "SAR", outstanding: 10, received: 20, policy: "CREDIT_ON_ACCOUNT" });
    assert.deepEqual(sar, { ok: false, code: "OVERPAYMENT_CURRENCY_UNSUPPORTED", excessAmount: 10 });
    assert.equal(splitOverpayment({ ...base, currency: "AED", outstanding: 10, received: 20, policy: "CREDIT_ON_ACCOUNT" }).ok, true);
  });

  it("revenue is posted for the applied part only, walking allocations in order", () => {
    assert.deepEqual(revenuePerAllocation([400, 200], 500), [400, 100]);
    assert.deepEqual(revenuePerAllocation([100, 50], 100), [100, 0]);
    assert.deepEqual(revenuePerAllocation([600], 500), [500]);
    assert.deepEqual(revenuePerAllocation([0.1, 0.2], 0.3), [0.1, 0.2]);
  });

  it("resolution rules: approver role, distinct approver, replay, conflicting replay", () => {
    const open = { status: "OPEN", resolution: null, resolvedBy: null, owner: "u1" };
    assert.deepEqual(decideResolution({ row: open, action: "REFUND", approvedBy: "u2", approverCanApprove: false }), { ok: false, code: "APPROVER_NOT_AUTHORISED" });
    assert.deepEqual(decideResolution({ row: open, action: "REFUND", approvedBy: "u1", approverCanApprove: true }), { ok: false, code: "DISTINCT_APPROVER_REQUIRED" });
    assert.deepEqual(decideResolution({ row: open, action: "REFUND", approvedBy: "u2", approverCanApprove: true }), { ok: true, replay: false });
    assert.deepEqual(decideResolution({ row: open, action: "NOPE" as "REFUND", approvedBy: "u2", approverCanApprove: true }), { ok: false, code: "ACTION_INVALID" });
    const done = { status: "RESOLVED", resolution: "REFUND", resolvedBy: "u2", owner: "u1" };
    assert.deepEqual(decideResolution({ row: done, action: "REFUND", approvedBy: "u3", approverCanApprove: false }), { ok: true, replay: true });
    assert.deepEqual(decideResolution({ row: done, action: "APPLY", approvedBy: "u2", approverCanApprove: true }), { ok: false, code: "ALREADY_RESOLVED_DIFFERENTLY" });
  });

  it("summaries are per currency, open rows only, never summed across currencies", () => {
    const s = summarizeOverpayments([
      { currency: "EGP", policy: "CREDIT_ON_ACCOUNT", status: "OPEN", excessAmount: 100.1 },
      { currency: "EGP", policy: "CREDIT_ON_ACCOUNT", status: "OPEN", excessAmount: 0.2 },
      { currency: "EGP", policy: "REFUND_PENDING", status: "OPEN", excessAmount: 5 },
      { currency: "AED", policy: "CREDIT_ON_ACCOUNT", status: "OPEN", excessAmount: 30 },
      { currency: "EGP", policy: "CREDIT_ON_ACCOUNT", status: "RESOLVED", excessAmount: 999 },
    ]);
    assert.deepEqual(s, { EGP: { creditOnAccount: 100.3, refundPending: 5, count: 3 }, AED: { creditOnAccount: 30, refundPending: 0, count: 1 } });
  });
});
