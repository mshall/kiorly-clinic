import assert from "node:assert/strict";
import { test } from "node:test";
import { isSelfReferral, normalizeReferrerCode, resolveReferralRewardMonths } from "./referral-rewards.core";

test("cumulative highest tier at 5 activations yields 6 months", () => {
  const r = resolveReferralRewardMonths({ qualifiedActivatedReferrals: 5 });
  assert.equal(r.freeMonths, 6);
  assert.equal(r.partnerEligible, false);
});

test("more than 10 activations is partner-eligible", () => {
  const r = resolveReferralRewardMonths({ qualifiedActivatedReferrals: 11 });
  assert.equal(r.freeMonths, 12);
  assert.equal(r.partnerEligible, true);
});

test("self-referral detection", () => {
  assert.equal(isSelfReferral("Al-Noor Clinic", "al noor clinic"), true);
  assert.equal(isSelfReferral("Al-Noor Clinic", "Other Clinic"), false);
});

test("normalizeReferrerCode trims and uppercases; empty rejected by callers", () => {
  assert.equal(normalizeReferrerCode("  amb-ab12  "), "AMB-AB12");
  assert.equal(normalizeReferrerCode("   "), "");
  assert.equal(normalizeReferrerCode(""), "");
});
