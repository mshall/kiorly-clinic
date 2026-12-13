import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canAccessReferral,
  canTransition,
  REFERRAL_STATES,
  revokeReferralConsent,
  transitionReferral,
  type Referral,
} from "./closed-loop-referral.core";

const seed = (): Referral => ({ id: "r1", tenantId: "t-a", state: "REQUESTED", consentActive: true });

describe("closed-loop referral", () => {
  it("walks requested through to cancelled along the legal path", () => {
    let r = seed();
    for (const to of ["ACKNOWLEDGED", "ACCEPTED", "SCHEDULED", "IN_PROGRESS", "CANCELLED"] as const) {
      assert.equal(canTransition(r.state, to), true);
      r = transitionReferral(r, to, true);
    }
    assert.equal(r.state, "CANCELLED");
    assert.equal(canTransition("CANCELLED", "REQUESTED"), false);
    assert.equal(canTransition("COMPLETED", "CANCELLED"), false);
    assert.deepEqual(REFERRAL_STATES[0], "REQUESTED");
    assert.deepEqual(REFERRAL_STATES.at(-1), "CANCELLED");
  });

  it("illegal hops and a disabled flag refuse mutation", () => {
    assert.throws(() => transitionReferral(seed(), "COMPLETED", true), (e: Error & { code?: string }) => e.code === "ILLEGAL_REFERRAL_TRANSITION");
    assert.throws(() => transitionReferral(seed(), "ACKNOWLEDGED", false), (e: Error & { code?: string }) => e.code === "FEATURE_DISABLED");
  });

  it("consent revoke stops access for every actor, including the originating tenant", () => {
    const live = seed();
    assert.equal(canAccessReferral("t-a", live), true);
    assert.equal(canAccessReferral("t-b", live), false);
    const revoked = revokeReferralConsent(live);
    assert.equal(revoked.consentActive, false);
    assert.equal(canAccessReferral("t-a", revoked), false);
    assert.equal(canAccessReferral("t-b", revoked), false);
  });
});
