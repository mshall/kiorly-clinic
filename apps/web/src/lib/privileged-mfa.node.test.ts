import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PRIVILEGED_MFA_ROLES, userNeedsPrivilegedMfaBanner } from "./privileged-mfa";

describe("PrivilegedMfaBanner visibility", () => {
  it("shows for privileged roles / tenant owners only when the server reports mfaEnabled=false", () => {
    for (const role of PRIVILEGED_MFA_ROLES) {
      assert.equal(userNeedsPrivilegedMfaBanner({ role, mfaEnabled: false }), true, role);
    }
    assert.equal(userNeedsPrivilegedMfaBanner({ role: "nurse", mfaEnabled: false }), false);
    assert.equal(userNeedsPrivilegedMfaBanner({ role: "nurse", isTenantOwner: true, mfaEnabled: false }), true);
    assert.equal(userNeedsPrivilegedMfaBanner({ role: "nurse", additionalRoles: ["clinic_admin"], mfaEnabled: false }), true);
    assert.equal(userNeedsPrivilegedMfaBanner({ role: "group_admin", mfaEnabled: true }), false, "MFA-enabled admins never see it");
    assert.equal(userNeedsPrivilegedMfaBanner({ role: "group_admin" }), false, "unknown mfa state hides the banner");
    assert.equal(userNeedsPrivilegedMfaBanner({ role: "group_admin", mfaEnabled: true, isTenantOwner: true }), false);
    assert.equal(userNeedsPrivilegedMfaBanner(null), false);
    assert.equal(userNeedsPrivilegedMfaBanner(undefined), false);
  });

  it("privileged role list mirrors the API roles", () => {
    assert.deepEqual(
      [...PRIVILEGED_MFA_ROLES].sort(),
      ["branch_manager", "clinic_admin", "finance_officer", "group_admin", "group_supervisor", "platform_super_admin"],
    );
  });
});
