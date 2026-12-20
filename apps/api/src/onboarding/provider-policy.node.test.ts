import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clinicProviderPolicy } from "./provider-policy";

describe("clinicProviderPolicy (E09 / ADR-109)", () => {
  it("standalone CLINIC keeps CR-01 path free of marketplace activation under fixture verification", () => {
    const p = clinicProviderPolicy({
      edition: "CLINIC",
      marketCode: "EG",
      kiorlyConnectStatus: "STANDALONE",
      clinicCount: 1,
      doctorVerified: true,
      agreementsSigned: false,
      subscriptionReady: true,
    });
    assert.equal(p.vertical, "CLINIC");
    assert.equal(p.operatingMode, "KIORLY_STANDALONE");
    assert.equal(p.productionVerificationRequired, true);
    assert.equal(p.straightThroughEligible, false);
    assert.equal(p.activationGates.marketplaceParticipation, false);
    assert.ok(p.credentials.some((c) => c.registry === "EMS"));
  });

  it("NURSE + connect intent uses COMBINED mode and still forces manual review", () => {
    const p = clinicProviderPolicy({
      edition: "NURSE",
      marketCode: "EG",
      kiorlyConnectStatus: "REQUESTED",
      clinicCount: 2,
      doctorVerified: true,
      agreementsSigned: true,
      subscriptionReady: true,
    });
    assert.equal(p.vertical, "NURSE");
    assert.equal(p.organizationType, "MULTI_BRANCH");
    assert.equal(p.operatingMode, "COMBINED");
    assert.equal(p.risk.forceManualReview, true);
    assert.equal(p.activationGates.marketplaceParticipation, false);
  });
});

describe("OB-23: the engine helper decides the organisation type, verticals and market", () => {
  const base = { edition: "CLINIC" as const, marketCode: "EG", kiorlyConnectStatus: null, clinicCount: 1, doctorVerified: false };
  it("a solo doctor is an independent professional: no commercial registration is asked", () => {
    const p = clinicProviderPolicy({ ...base, hasStaff: false });
    assert.equal(p.organizationType, "INDEPENDENT_PROFESSIONAL");
    assert.ok(!p.documents.some((d) => d.key === "commercial_registration" && d.required));
    const team = clinicProviderPolicy({ ...base, hasStaff: true });
    assert.equal(team.organizationType, "SINGLE_BRANCH");
    assert.ok(team.documents.some((d) => d.key === "commercial_registration" && d.required), "a clinic with staff is an entity");
  });
  it("the physiotherapy pack maps to the PHYSIO vertical; the Nurse edition to NURSE (solo = independent, agency = branch)", () => {
    assert.deepEqual(clinicProviderPolicy({ ...base, physioPack: true }).verticals, ["CLINIC", "PHYSIO"]);
    assert.equal(clinicProviderPolicy({ ...base, edition: "NURSE", nurseKind: "SOLO" }).organizationType, "INDEPENDENT_PROFESSIONAL");
    assert.equal(clinicProviderPolicy({ ...base, edition: "NURSE", nurseKind: "AGENCY" }).organizationType, "SINGLE_BRANCH");
    assert.deepEqual(clinicProviderPolicy({ ...base, edition: "NURSE", nurseKind: "SOLO" }).verticals, ["NURSE"]);
  });
  it("an unknown market fails closed", () => {
    assert.throws(() => clinicProviderPolicy({ ...base, marketCode: "ZZ" }), (e: { code?: string }) => e.code === "UNKNOWN_MARKET");
  });
  it("advice never activates: fixture verification keeps manual review and no straight-through", () => {
    const p = clinicProviderPolicy({ ...base, doctorVerified: true, kiorlyConnectStatus: "LIVE" });
    assert.equal(p.straightThroughEligible, false);
    assert.equal(p.risk.forceManualReview, true);
    assert.equal(p.activationGates.marketplaceParticipation, false);
  });
});
