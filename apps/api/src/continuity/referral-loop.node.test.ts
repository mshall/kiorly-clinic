import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyTransition, destinationSeesResult, revokeConsent, type Referral } from "./referral-loop.core";

const base = (): Referral => ({
  id: "r1",
  state: "requested",
  requesterId: "a",
  destinationId: "b",
  consentVersion: "1",
  consentActive: true,
});

describe("closed-loop referral", () => {
  it("walks requested to followed_up", () => {
    let r = base();
    for (const to of ["accepted", "scheduled", "completed", "reviewed", "followed_up"] as const) {
      r = applyTransition(r, to);
    }
    assert.equal(r.state, "followed_up");
    assert.equal(destinationSeesResult(r), true);
  });
  it("revoke stops future access and illegal progress", () => {
    let r = applyTransition(base(), "accepted");
    r = revokeConsent(r);
    assert.equal(destinationSeesResult(r), false);
    assert.throws(() => applyTransition(r, "scheduled"), /CONSENT_REVOKED/);
    r = applyTransition(r, "cancelled");
    assert.equal(r.state, "cancelled");
  });
});
