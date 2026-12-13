import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyTransition,
  destinationMayAccessGoingForward,
  destinationSeesResult,
  revokeConsent,
  type Referral,
} from "./referral-loop.core";

const base = (): Referral => ({
  id: "r1",
  state: "requested",
  requesterId: "a",
  destinationId: "b",
  consentVersion: "1",
  consentActive: true,
});

describe("closed-loop referral", () => {
  it("walks requested to followed_up (short path)", () => {
    let r = base();
    for (const to of ["accepted", "scheduled", "completed", "reviewed", "followed_up"] as const) {
      r = applyTransition(r, to);
    }
    assert.equal(r.state, "followed_up");
    assert.equal(destinationSeesResult(r), true);
  });

  it("V6-011 long path: sent → received → report_available → follow-up", () => {
    let r = base();
    for (const to of [
      "sent",
      "received",
      "accepted",
      "scheduled",
      "in_progress",
      "report_available",
      "reviewed",
      "follow_up_required",
      "follow_up_scheduled",
      "followed_up",
    ] as const) {
      r = applyTransition(r, to);
    }
    assert.equal(r.state, "followed_up");
  });

  it("V6-012 revoke stops future access and illegal progress", () => {
    let r = applyTransition(base(), "accepted");
    r = revokeConsent(r);
    assert.equal(r.state, "consent_withdrawn");
    assert.equal(r.consentActive, false);
    assert.equal(destinationSeesResult(r), false);
    assert.equal(destinationMayAccessGoingForward(r), false);
    assert.throws(() => applyTransition(r, "scheduled"), /CONSENT_REVOKED|ILLEGAL_TRANSITION/);
    r = applyTransition(r, "cancelled");
    assert.equal(r.state, "cancelled");
  });
});
