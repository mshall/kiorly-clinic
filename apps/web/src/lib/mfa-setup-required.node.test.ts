import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { graceRemaining, isMfaSetupRequiredBody, normalizeTotpInput, safeReturnPath } from "./mfa-setup-required";

describe("isMfaSetupRequiredBody", () => {
  it("matches only the MFA_SETUP_REQUIRED API answer", () => {
    assert.equal(isMfaSetupRequiredBody({ message: "x", errorCode: "MFA_SETUP_REQUIRED", graceExpired: true }), true);
    assert.equal(isMfaSetupRequiredBody({ message: { errorCode: "MFA_SETUP_REQUIRED" } }), true);
    assert.equal(isMfaSetupRequiredBody({ errorCode: "MFA_REQUIRED" }), false, "login second-factor code is a different error");
    assert.equal(isMfaSetupRequiredBody({ message: "Unauthorized" }), false);
    assert.equal(isMfaSetupRequiredBody("MFA_SETUP_REQUIRED"), false);
    assert.equal(isMfaSetupRequiredBody(null), false);
    assert.equal(isMfaSetupRequiredBody(undefined), false);
  });
});

describe("safeReturnPath", () => {
  it("keeps in-app paths and rejects open redirects, loops and login", () => {
    assert.equal(safeReturnPath("/patients?x=1"), "/patients?x=1");
    assert.equal(safeReturnPath("/"), "/");
    for (const bad of ["//evil.test", "https://evil.test", "/\\evil", "javascript:alert(1)", "", undefined, null, 5, "patients"]) {
      assert.equal(safeReturnPath(bad), "/", String(bad));
    }
    assert.equal(safeReturnPath("/mfa-setup"), "/");
    assert.equal(safeReturnPath("/mfa-setup?x=1"), "/");
    assert.equal(safeReturnPath("/login"), "/");
  });
});

describe("graceRemaining", () => {
  const now = Date.parse("2026-12-19T00:00:00Z");
  it("computes days/hours/minutes and expiry", () => {
    const r = graceRemaining("2026-12-21T03:30:00Z", now)!;
    assert.deepEqual([r.expired, r.days, r.hours, r.minutes], [false, 2, 3, 30]);
    const e = graceRemaining("2026-12-18T00:00:00Z", now)!;
    assert.equal(e.expired, true);
    assert.equal(e.totalMs, 0);
    assert.equal(graceRemaining("2026-12-19T00:00:00Z", now)!.expired, true, "boundary is expired (matches API >=)");
  });
  it("returns null without a usable end", () => {
    assert.equal(graceRemaining(null, now), null);
    assert.equal(graceRemaining(undefined, now), null);
    assert.equal(graceRemaining("garbage", now), null);
  });
});

describe("normalizeTotpInput", () => {
  it("keeps up to six digits", () => {
    assert.equal(normalizeTotpInput("12a3 4567"), "123456");
    assert.equal(normalizeTotpInput("٠١٢"), "");
  });
});
