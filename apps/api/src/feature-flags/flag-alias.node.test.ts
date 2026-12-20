import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isKnownOrExternalFlagKey, resolveFlagAlias } from "./feature-flag-keys";

describe("contract flag key boundary", () => {
  it("maps the Kiorly spelling of the two contract-catalogue keys to the registry key and leaves every other key alone", () => {
    assert.equal(resolveFlagAlias("clinic.kiorly_listing"), "clinic.kiorex_listing");
    assert.equal(resolveFlagAlias("nurse.individual_kiorly_listing"), "nurse.individual_kiorex_listing");
    assert.equal(resolveFlagAlias("kiorly.marketplace"), "kiorly.marketplace");
    assert.equal(resolveFlagAlias("clinic.comms_via_hub"), "clinic.comms_via_hub");
  });
  it("the Kiorly spelling is known wherever the registry key is", () => {
    assert.equal(isKnownOrExternalFlagKey("clinic.kiorly_listing"), true);
    assert.equal(isKnownOrExternalFlagKey("kiorly.comms_ingress"), true);
    assert.equal(isKnownOrExternalFlagKey("kiorly.nope"), false);
  });
});
