import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isBillingMfaPath,
  isPrivilegedMfaExemptPath,
  isPrivilegedMfaSmokeExempt,
  mfaGraceExpired,
  normalizePrivilegedMfaMode,
  PRIVILEGED_MFA_GRACE_DAYS,
  PRIVILEGED_MFA_GRACE_DAYS_MAX,
  PRIVILEGED_MFA_GRACE_DAYS_MIN,
  privilegedMfaDisableAttemptInProduction,
  privilegedMfaEnforced,
  privilegedMfaExplicitOffInProduction,
  privilegedMfaGraceDays,
  privilegedMfaMode,
  privilegedMfaSmokeEmails,
} from "./privileged-mfa-enforcement";

const LOCAL_ENV = {
  NODE_ENV: "development",
  KIORLY_ENV: "development",
  KIORLY_DEPLOY_TARGET: "local",
  AWS_EXECUTION_ENV: undefined,
  AWS_REGION: undefined,
  PRIVILEGED_MFA_ENFORCE: undefined,
  PRIVILEGED_MFA_GRACE_DAYS: undefined,
  PRIVILEGED_MFA_SMOKE_EMAILS: undefined,
} as const;

const PROD_ENV = {
  NODE_ENV: "production",
  KIORLY_ENV: "production",
  KIORLY_DEPLOY_TARGET: "aws",
  AWS_EXECUTION_ENV: undefined,
  AWS_REGION: "eu-central-1",
  PRIVILEGED_MFA_ENFORCE: undefined,
  PRIVILEGED_MFA_GRACE_DAYS: undefined,
  PRIVILEGED_MFA_SMOKE_EMAILS: undefined,
} as const;

function withEnv(vars: Record<string, string | undefined>, fn: () => void) {
  const prev: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    prev[k] = process.env[k];
    const v = vars[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    fn();
  } finally {
    for (const k of Object.keys(vars)) {
      const v = prev[k];
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

describe("SC-04 privileged MFA enforcement mode", () => {
  it("normalizes explicit tokens case-insensitively and maps legacy booleans (pure parser)", () => {
    assert.equal(normalizePrivilegedMfaMode("on"), "on");
    assert.equal(normalizePrivilegedMfaMode(" ON "), "on");
    assert.equal(normalizePrivilegedMfaMode("true"), "on");
    assert.equal(normalizePrivilegedMfaMode("TRUE"), "on");
    assert.equal(normalizePrivilegedMfaMode("grace"), "grace");
    assert.equal(normalizePrivilegedMfaMode(" Grace "), "grace");
    assert.equal(normalizePrivilegedMfaMode("off"), "off");
    assert.equal(normalizePrivilegedMfaMode("OFF"), "off");
    assert.equal(normalizePrivilegedMfaMode("false"), "off");
    assert.equal(normalizePrivilegedMfaMode(" False "), "off");
    assert.equal(normalizePrivilegedMfaMode(""), null);
    assert.equal(normalizePrivilegedMfaMode(undefined), null);
    assert.equal(normalizePrivilegedMfaMode("enabled"), null);
  });

  it("unset defaults: production-like enforces (on); local/dev/test stays off", () => {
    withEnv({ ...LOCAL_ENV }, () => {
      assert.equal(privilegedMfaMode(), "off");
      assert.equal(privilegedMfaEnforced(), false);
    });
    withEnv({ ...LOCAL_ENV, KIORLY_ENV: "test", NODE_ENV: "test", KIORLY_DEPLOY_TARGET: undefined }, () => {
      assert.equal(privilegedMfaMode(), "off");
      assert.equal(privilegedMfaEnforced(), false);
    });
    withEnv({ ...LOCAL_ENV, NODE_ENV: "production", KIORLY_ENV: "staging", KIORLY_DEPLOY_TARGET: undefined }, () => {
      assert.equal(privilegedMfaMode(), "on");
      assert.equal(privilegedMfaEnforced(), true);
    });
    withEnv({ ...PROD_ENV }, () => {
      assert.equal(privilegedMfaMode(), "on");
      assert.equal(privilegedMfaEnforced(), true);
    });
  });

  it("explicit on / grace / off modes are honoured (case-insensitive, trimmed)", () => {
    for (const raw of ["on", "ON", " On "]) {
      withEnv({ ...PROD_ENV, PRIVILEGED_MFA_ENFORCE: raw }, () => {
        assert.equal(privilegedMfaMode(), "on", raw);
        assert.equal(privilegedMfaEnforced(), true, raw);
      });
    }
    for (const raw of ["grace", "GRACE", " Grace "]) {
      withEnv({ ...PROD_ENV, PRIVILEGED_MFA_ENFORCE: raw }, () => {
        assert.equal(privilegedMfaMode(), "grace", raw);
        assert.equal(privilegedMfaEnforced(), true, raw);
        assert.equal(privilegedMfaDisableAttemptInProduction(), false, raw);
      });
    }
    for (const raw of ["off", "OFF", " off "]) {
      withEnv({ ...PROD_ENV, PRIVILEGED_MFA_ENFORCE: raw }, () => {
        assert.equal(privilegedMfaMode(), "off", raw);
        assert.equal(privilegedMfaEnforced(), false, raw);
        assert.equal(privilegedMfaExplicitOffInProduction(), true, raw);
        assert.equal(privilegedMfaDisableAttemptInProduction(), false, raw);
      });
      withEnv({ ...LOCAL_ENV, PRIVILEGED_MFA_ENFORCE: raw }, () => {
        assert.equal(privilegedMfaMode(), "off", raw);
        assert.equal(privilegedMfaEnforced(), false, raw);
      });
    }
  });

  it("legacy `false` maps to off locally but is ignored (enforced, audited) in production-like deploys", () => {
    withEnv({ ...LOCAL_ENV, PRIVILEGED_MFA_ENFORCE: "false" }, () => {
      assert.equal(privilegedMfaMode(), "off");
      assert.equal(privilegedMfaEnforced(), false);
      assert.equal(privilegedMfaDisableAttemptInProduction(), false);
    });
    withEnv({ ...PROD_ENV, PRIVILEGED_MFA_ENFORCE: "false" }, () => {
      assert.equal(privilegedMfaMode(), "on");
      assert.equal(privilegedMfaEnforced(), true);
      assert.equal(privilegedMfaDisableAttemptInProduction(), true);
      assert.equal(privilegedMfaExplicitOffInProduction(), false);
    });
    withEnv({ ...PROD_ENV, PRIVILEGED_MFA_ENFORCE: "true" }, () => {
      assert.equal(privilegedMfaMode(), "on");
      assert.equal(privilegedMfaEnforced(), true);
      assert.equal(privilegedMfaDisableAttemptInProduction(), false);
    });
  });

  it("unknown values fail closed to the environment default (prod-like on, local off)", () => {
    withEnv({ ...PROD_ENV, PRIVILEGED_MFA_ENFORCE: "maybe" }, () => {
      assert.equal(privilegedMfaMode(), "on");
      assert.equal(privilegedMfaEnforced(), true);
      assert.equal(privilegedMfaDisableAttemptInProduction(), false);
    });
    withEnv({ ...LOCAL_ENV, PRIVILEGED_MFA_ENFORCE: "maybe" }, () => {
      assert.equal(privilegedMfaMode(), "off");
      assert.equal(privilegedMfaEnforced(), false);
    });
  });

  it("PRIVILEGED_MFA_GRACE_DAYS defaults to 7 and clamps to 1..30", () => {
    assert.equal(PRIVILEGED_MFA_GRACE_DAYS, 7);
    assert.equal(PRIVILEGED_MFA_GRACE_DAYS_MIN, 1);
    assert.equal(PRIVILEGED_MFA_GRACE_DAYS_MAX, 30);
    withEnv({ PRIVILEGED_MFA_GRACE_DAYS: undefined }, () => assert.equal(privilegedMfaGraceDays(), 7));
    withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "" }, () => assert.equal(privilegedMfaGraceDays(), 7));
    withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "3" }, () => assert.equal(privilegedMfaGraceDays(), 3));
    withEnv({ PRIVILEGED_MFA_GRACE_DAYS: " 14 " }, () => assert.equal(privilegedMfaGraceDays(), 14));
    withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "2.6" }, () => assert.equal(privilegedMfaGraceDays(), 3));
    withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "0" }, () => assert.equal(privilegedMfaGraceDays(), 1));
    withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "-5" }, () => assert.equal(privilegedMfaGraceDays(), 1));
    withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "999" }, () => assert.equal(privilegedMfaGraceDays(), 30));
    withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "abc" }, () => assert.equal(privilegedMfaGraceDays(), 7));
    withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "Infinity" }, () => assert.equal(privilegedMfaGraceDays(), 7));
  });
});

describe("SC-04 per-account grace helper", () => {
  it("grace is measured from the recorded start, with the configured day count", () => {
    const start = new Date("2026-11-01T00:00:00.000Z");
    assert.equal(mfaGraceExpired(start, new Date("2026-11-05T00:00:00.000Z")), false);
    assert.equal(mfaGraceExpired(start, new Date("2026-11-07T23:59:59.999Z")), false);
    assert.equal(mfaGraceExpired(start, new Date("2026-11-08T00:00:00.000Z")), true);
    assert.equal(mfaGraceExpired(start, new Date("2026-11-08T00:00:00.000Z"), 7), true);
    assert.equal(mfaGraceExpired(start, new Date("2026-11-03T23:59:59.999Z"), 3), false);
    assert.equal(mfaGraceExpired(start, new Date("2026-11-04T00:00:00.000Z"), 3), true);
    assert.equal(mfaGraceExpired(start, new Date("2026-11-04T00:00:00.000Z"), 2), true);
    assert.equal(isBillingMfaPath("/api/v1/billing/invoices"), true);
    assert.equal(isBillingMfaPath("/api/v1/patients"), false);
  });
});

describe("SC-04 exempt paths are narrow and cannot be aliased", () => {
  it("exempts only /auth/mfa/*, /auth/me, /auth/otp*", () => {
    for (const p of [
      "/api/v1/auth/mfa/setup",
      "/api/v1/auth/mfa/confirm",
      "/api/v1/auth/mfa/whatsapp/enable",
      "/api/v1/auth/me",
      "/api/v1/auth/me/",
      "/api/v1/auth/me/avatar",
      "/api/v1/auth/me?next=/api/v1/billing",
      "/api/v1/auth/otp/request",
      "/api/v1/auth/otp/verify",
      "/API/V1/AUTH/ME",
    ]) {
      assert.equal(isPrivilegedMfaExemptPath(p), true, p);
    }
  });

  it("does not exempt other routes, prefix traps, traversal or percent-encoded aliases", () => {
    for (const p of [
      "/api/v1/assistant/context",
      "/api/v1/billing/invoices",
      "/api/v1/auth/me-billing",
      "/api/v1/auth/me.evil",
      "/api/v1/auth/mfa-admin",
      "/api/v1/auth/mfa",
      "/api/v1/auth/mfa/../billing/invoices",
      "/api/v1/auth/mfa/%2e%2e/billing/invoices",
      "/api/v1/auth/me/../assistant/context",
      "/api/v1/auth/me/%2e%2e/assistant/context",
      "/api/v1/auth/me/%2e%2e%2fbilling/invoices",
      "/api/v1/auth/me//..//billing/invoices",
      "/api/v1/auth/me/..%2fassistant/context",
      "/api/v1/auth/me/%252e%252e/assistant/context",
      "/api/v1/auth/me/..\\billing/invoices",
      "/api/v1/auth/otp/../assistant/context",
      "/api/v1/auth/otp-admin",
      "/api/v1/auth/mfa/%252e%252e%252fbilling/invoices",
    ]) {
      assert.equal(isPrivilegedMfaExemptPath(p), false, p);
    }
  });
});

describe("SC-04 smoke account allowlist (exact email only)", () => {
  it("matches complete addresses case-insensitively; ignores domains/wildcards/malformed entries", () => {
    withEnv({ PRIVILEGED_MFA_SMOKE_EMAILS: " smoke@demo.test , Smoke2@Demo.Test , @demo.test , *@demo.test , demo.test , " }, () => {
      assert.deepEqual(privilegedMfaSmokeEmails(), ["smoke@demo.test", "smoke2@demo.test"]);
      assert.equal(isPrivilegedMfaSmokeExempt("smoke@demo.test"), true);
      assert.equal(isPrivilegedMfaSmokeExempt(" SMOKE@DEMO.TEST "), true);
      assert.equal(isPrivilegedMfaSmokeExempt("smoke2@demo.test"), true);
      assert.equal(isPrivilegedMfaSmokeExempt("other@demo.test"), false, "same domain must not match");
      assert.equal(isPrivilegedMfaSmokeExempt("not-smoke@demo.test"), false);
      assert.equal(isPrivilegedMfaSmokeExempt("smoke@demo.test.evil"), false);
      assert.equal(isPrivilegedMfaSmokeExempt("smoke"), false);
      assert.equal(isPrivilegedMfaSmokeExempt(""), false);
      assert.equal(isPrivilegedMfaSmokeExempt(undefined), false);
    });
    withEnv({ PRIVILEGED_MFA_SMOKE_EMAILS: undefined }, () => {
      assert.deepEqual(privilegedMfaSmokeEmails(), []);
      assert.equal(isPrivilegedMfaSmokeExempt("smoke@demo.test"), false);
    });
    withEnv({ PRIVILEGED_MFA_SMOKE_EMAILS: "owner@example.test" }, () => {
      assert.equal(isPrivilegedMfaSmokeExempt("owner@example.test"), true);
      assert.equal(isPrivilegedMfaSmokeExempt("admin@example.test"), false);
    });
  });
});
