import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nurseDemoPasswordResetAllowed } from "../../prisma/demo/nurse-demo-password-reset";

describe("I9: nurse-demo password reset is opt-in and never on the designated TEST/demo environment", () => {
  it("default (unset, false, anything but exactly true) never resets", () => {
    for (const v of [undefined, "", "false", "1", "TRUE", "yes", " true"]) assert.equal(nurseDemoPasswordResetAllowed({ PRISMA_SEED_ENSURE_DEMO_PASSWORDS: v }), false);
    assert.equal(nurseDemoPasswordResetAllowed({}), false);
  });
  it("explicit true on a local or non-demo environment resets", () => {
    assert.equal(nurseDemoPasswordResetAllowed({ PRISMA_SEED_ENSURE_DEMO_PASSWORDS: "true" }), true);
    assert.equal(nurseDemoPasswordResetAllowed({ PRISMA_SEED_ENSURE_DEMO_PASSWORDS: "true", KIORLY_ENV: "staging" }), true);
  });
  it("a demo marker refuses even with the flag true (designated TEST stays isolated)", () => {
    for (const k of ["KIORLY_ENV", "ENV_TAG", "SEED_TARGET_ENV"]) assert.equal(nurseDemoPasswordResetAllowed({ PRISMA_SEED_ENSURE_DEMO_PASSWORDS: "true", [k]: "Clinic-Demo-Test" }), false);
  });
});
