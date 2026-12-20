/**
 * Mode A / B / C fixture smoke for the shared E09 composition (Clinic adapter).
 * Does not call government registries; FIXTURE never straight-through activates.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clinicProviderPolicy } from "./provider-policy";

describe("provider onboarding modes (E09 fixture smoke)", () => {
  it("Mode A — KIORLY_STANDALONE SaaS: CR-01 path free of marketplace activation", () => {
    const p = clinicProviderPolicy({
      edition: "CLINIC",
      marketCode: "EG",
      kiorlyConnectStatus: "STANDALONE",
      clinicCount: 1,
      doctorVerified: true,
      agreementsSigned: false,
      subscriptionReady: true,
    });
    assert.equal(p.operatingMode, "KIORLY_STANDALONE");
    assert.equal(p.activationGates.marketplaceParticipation, false);
    assert.equal(p.straightThroughEligible, false);
  });

  it("Mode B/C — connect intent uses COMBINED and still forces manual review under FIXTURE", () => {
    const p = clinicProviderPolicy({
      edition: "CLINIC",
      marketCode: "EG",
      kiorlyConnectStatus: "REQUESTED",
      clinicCount: 1,
      doctorVerified: true,
      agreementsSigned: true,
      subscriptionReady: true,
    });
    assert.equal(p.operatingMode, "COMBINED");
    assert.equal(p.risk.forceManualReview, true);
    assert.equal(p.activationGates.marketplaceParticipation, false);
    assert.equal(p.productionVerificationRequired, true);
  });
});
