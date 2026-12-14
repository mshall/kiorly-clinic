import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { approve, invalidateOnMaterialEdit, requiresChecker, type ApprovalRequest, type ThresholdPolicy } from "./maker-checker.core";

describe("P1.18 maker-checker", () => {
  const policy: ThresholdPolicy = {
    currency: "EGP",
    requireCheckerAtMinor: { REFUND: 50_000, WRITE_OFF: 10_000, EXCEPTIONAL_DISCOUNT: 20_000 },
  };

  it("threshold gating", () => {
    assert.equal(requiresChecker(policy, "REFUND", 49_999, "EGP"), false);
    assert.equal(requiresChecker(policy, "REFUND", 50_000, "EGP"), true);
    assert.equal(requiresChecker(policy, "REFUND", 1, "AED"), true);
  });

  it("forbids self-approval", () => {
    const req: ApprovalRequest = {
      id: "r1",
      action: "REFUND",
      amountMinor: 60_000,
      currency: "EGP",
      branchId: "b1",
      makerUserId: "u1",
      payloadHash: "h1",
      status: "PENDING",
    };
    assert.throws(() => approve(req, "u1"), (e: Error & { code?: string }) => e.code === "SELF_APPROVAL_FORBIDDEN");
    const ok = approve(req, "u2");
    assert.equal(ok.status, "APPROVED");
    assert.equal(ok.checkerUserId, "u2");
  });

  it("material edit invalidates approval", () => {
    let req: ApprovalRequest = {
      id: "r2",
      action: "REFUND",
      amountMinor: 60_000,
      currency: "EGP",
      branchId: "b1",
      makerUserId: "u1",
      payloadHash: "h1",
      status: "APPROVED",
      checkerUserId: "u2",
    };
    req = invalidateOnMaterialEdit(req, "h2");
    assert.equal(req.status, "INVALIDATED");
    assert.equal(req.checkerUserId, undefined);
  });
});
