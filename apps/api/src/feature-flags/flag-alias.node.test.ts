import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isKnownOrExternalFlagKey, resolveFlagAlias } from "./feature-flag-keys";

describe("kiorly.* flag aliases resolve to the stored kiorex.* keys", () => {
  it("maps the alias and leaves every other key alone", () => {
    assert.equal(resolveFlagAlias("kiorly.marketplace"), "kiorex.marketplace");
    assert.equal(resolveFlagAlias("kiorex.marketplace"), "kiorex.marketplace");
    assert.equal(resolveFlagAlias("clinic.comms_via_hub"), "clinic.comms_via_hub");
  });
  it("the alias is known wherever the stored key is", () => {
    assert.equal(isKnownOrExternalFlagKey("kiorly.comms_ingress"), true);
    assert.equal(isKnownOrExternalFlagKey("kiorly.nope"), false);
  });
});
