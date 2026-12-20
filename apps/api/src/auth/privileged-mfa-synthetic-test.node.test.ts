import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import {
  assertSyntheticAdminMfaTestTarget,
  evaluateSyntheticAdminMfaTestTarget,
  FOUNDER_PROTECTED_EMAILS,
  FOUNDER_PROTECTED_TENANT_NAMES,
  isProtectedFounderAccount,
  isReservedTestEmail,
  isSyntheticMfaTestEnvironment,
  RESERVED_TEST_EMAIL_SUFFIXES,
  SYNTHETIC_ADMIN_MFA_TEST_REFUSED,
  syntheticAdminMfaTestPilotOn,
  type SyntheticAdminMfaTestEnv,
  type SyntheticAdminMfaTestTarget,
} from "./privileged-mfa-synthetic-test";

/** Pure env objects only — no test mutates process.env, so these run in any order. */
const TEST_PILOT: SyntheticAdminMfaTestEnv = { KIORLY_ENV: "test", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" };

const syntheticAdmin = (overrides: Partial<SyntheticAdminMfaTestTarget> = {}): SyntheticAdminMfaTestTarget => ({
  email: "owner@kx-e2e.kiorly.test",
  role: UserRole.GROUP_ADMIN,
  additionalRoles: [],
  isTenantOwner: true,
  tenantName: "[TEST] KX E2E Clinic (removable)",
  ...overrides,
});

describe("D-52 synthetic-admin MFA pilot — environment gate is TEST/dev-only", () => {
  it("accepts explicit TEST/dev/local environments and rejects production-like ones even with the flag on", () => {
    assert.equal(isSyntheticMfaTestEnvironment({ KIORLY_ENV: "test" }), true);
    assert.equal(isSyntheticMfaTestEnvironment({ KIORLY_ENV: "development" }), true);
    assert.equal(isSyntheticMfaTestEnvironment({ NODE_ENV: "test" }), true);
    assert.equal(isSyntheticMfaTestEnvironment({ NODE_ENV: "development" }), true);
    assert.equal(isSyntheticMfaTestEnvironment({ KIORLY_DEPLOY_TARGET: "local" }), true);

    // Production-like: flag is inert regardless of PRIVILEGED_MFA_SYNTHETIC_TEST.
    const prodLike: SyntheticAdminMfaTestEnv[] = [
      { KIORLY_ENV: "production", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      { KIORLY_ENV: "prod", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      { KIORLY_ENV: "staging", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      { NODE_ENV: "production", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      { NODE_ENV: "production", AWS_REGION: "me-central-1", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      { NODE_ENV: "production", AWS_EXECUTION_ENV: "AWS_AppRunner", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      { NODE_ENV: "production", KIORLY_DEPLOY_TARGET: "aws", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      // Unset/unknown is not a TEST environment.
      { PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      {},
    ];
    for (const env of prodLike) {
      assert.equal(isSyntheticMfaTestEnvironment(env), false, JSON.stringify(env));
      assert.equal(syntheticAdminMfaTestPilotOn(env), false, JSON.stringify(env));
    }
  });

  it("pilot requires the explicit opt-in flag and is off by default in TEST", () => {
    assert.equal(isSyntheticMfaTestEnvironment({ KIORLY_ENV: "test" }), true);
    assert.equal(syntheticAdminMfaTestPilotOn({ KIORLY_ENV: "test" }), false);
    assert.equal(syntheticAdminMfaTestPilotOn({ KIORLY_ENV: "test", PRIVILEGED_MFA_SYNTHETIC_TEST: "off" }), false);
    assert.equal(syntheticAdminMfaTestPilotOn({ KIORLY_ENV: "test", PRIVILEGED_MFA_SYNTHETIC_TEST: "yes" }), false);
    assert.equal(syntheticAdminMfaTestPilotOn({ KIORLY_ENV: "test", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" }), true);
    assert.equal(syntheticAdminMfaTestPilotOn({ KIORLY_ENV: "test", PRIVILEGED_MFA_SYNTHETIC_TEST: " ON " }), true);
    assert.equal(syntheticAdminMfaTestPilotOn({ KIORLY_ENV: "test", PRIVILEGED_MFA_SYNTHETIC_TEST: "true" }), true);
    assert.equal(syntheticAdminMfaTestPilotOn({ NODE_ENV: "development", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" }), true);
  });
});

describe("D-52 synthetic-admin MFA pilot — reserved testing mailboxes only", () => {
  it("matches only the RFC 2606 / RFC 6761 reserved testing suffixes", () => {
    assert.deepEqual([...RESERVED_TEST_EMAIL_SUFFIXES], [".test", ".invalid", ".example", ".localhost"]);
    for (const ok of [
      "owner@kx-e2e.kiorly.test",
      "d52-admin-123@example.test",
      "admin@clinic.invalid",
      "admin@clinic.example",
      "admin@clinic.localhost",
      "Admin@Example.TEST",
    ]) {
      assert.equal(isReservedTestEmail(ok), true, ok);
    }
    for (const bad of [
      "admin@kiorly.com",
      "admin@drahmedshall.com",
      "admin@test.evil.com",
      "admin@example.com",
      "admin@test",
      "@example.test",
      "admin@example.test.evil.io",
      "",
      null,
      undefined,
    ]) {
      assert.equal(isReservedTestEmail(bad as string | null | undefined), false, String(bad));
    }
  });
});

describe("D-52 synthetic-admin MFA pilot — only isolated synthetic administrator TEST accounts are eligible", () => {
  it("allows the canonical isolated [TEST] administrator (KX E2E owner, .test mailbox)", () => {
    const evaluation = evaluateSyntheticAdminMfaTestTarget(syntheticAdmin(), TEST_PILOT);
    assert.deepEqual(evaluation, { eligible: true, reasons: [] });
    assert.doesNotThrow(() => assertSyntheticAdminMfaTestTarget(syntheticAdmin(), TEST_PILOT));
  });

  it("allows a (DEMO)-tagged synthetic tenant and a privileged additional role", () => {
    const demo = evaluateSyntheticAdminMfaTestTarget(
      syntheticAdmin({ email: "admin@demo.kiorly.test", tenantName: "Demo Clinic (DEMO)", role: UserRole.RECEPTIONIST, additionalRoles: [UserRole.CLINIC_ADMIN], isTenantOwner: false }),
      TEST_PILOT,
    );
    assert.equal(demo.eligible, true, JSON.stringify(demo.reasons));

    const additional = evaluateSyntheticAdminMfaTestTarget(
      syntheticAdmin({ role: UserRole.NURSE, additionalRoles: [UserRole.FINANCE_OFFICER] }),
      TEST_PILOT,
    );
    assert.equal(additional.eligible, true, JSON.stringify(additional.reasons));
  });

  it("refuses the shared demo admin (mixed-case (Demo) tenant, kiorly.com mailbox) and every non-synthetic tenant", () => {
    const sharedDemo = evaluateSyntheticAdminMfaTestTarget(
      syntheticAdmin({ email: "admin@kiorly.com", tenantName: "Kiorly Clinic Group (Demo)" }),
      TEST_PILOT,
    );
    assert.equal(sharedDemo.eligible, false);
    assert.ok(sharedDemo.reasons.includes("not_synthetic_test_tenant"));
    assert.ok(sharedDemo.reasons.includes("not_reserved_test_email"));

    const renamed = evaluateSyntheticAdminMfaTestTarget(
      syntheticAdmin({ email: "admin@clinic.example.test", tenantName: "Some Real Clinic" }),
      TEST_PILOT,
    );
    assert.equal(renamed.eligible, false);
    assert.deepEqual(renamed.reasons, ["not_synthetic_test_tenant"]);

    const missingTenant = evaluateSyntheticAdminMfaTestTarget(syntheticAdmin({ tenantName: null }), TEST_PILOT);
    assert.equal(missingTenant.eligible, false);
    assert.ok(missingTenant.reasons.includes("missing_tenant"));
  });

  it("refuses a [TEST] tenant when the mailbox is real, and refuses non-privileged roles", () => {
    const realMailbox = evaluateSyntheticAdminMfaTestTarget(syntheticAdmin({ email: "admin@kiorly.com" }), TEST_PILOT);
    assert.equal(realMailbox.eligible, false);
    assert.deepEqual(realMailbox.reasons, ["not_reserved_test_email"]);

    const nurse = evaluateSyntheticAdminMfaTestTarget(syntheticAdmin({ role: UserRole.NURSE, additionalRoles: [], isTenantOwner: false }), TEST_PILOT);
    assert.equal(nurse.eligible, false);
    assert.deepEqual(nurse.reasons, ["not_privileged_role"]);
  });

  it("never allows the live founder account, even if the tenant/email is mislabelled as synthetic", () => {
    assert.ok(FOUNDER_PROTECTED_EMAILS.has("admin@drahmedshall.com"));
    assert.ok(FOUNDER_PROTECTED_TENANT_NAMES.has("dr ahmed shall group"));
    assert.equal(isProtectedFounderAccount({ email: "admin@drahmedshall.com", tenantName: "[TEST] fake" }), true);
    assert.equal(isProtectedFounderAccount({ email: "owner@kx-e2e.kiorly.test", tenantName: "Dr Ahmed Shall Group" }), true);
    assert.equal(isProtectedFounderAccount({ email: "ADMIN@DRAHMEDSHALL.COM", tenantName: "[TEST] fake" }), true);

    const founderEmail = evaluateSyntheticAdminMfaTestTarget(
      syntheticAdmin({ email: "admin@drahmedshall.com" }),
      TEST_PILOT,
    );
    assert.equal(founderEmail.eligible, false);
    assert.ok(founderEmail.reasons.includes("protected_founder_account"));

    const founderTenant = evaluateSyntheticAdminMfaTestTarget(
      syntheticAdmin({ email: "owner@kx-e2e.kiorly.test", tenantName: "Dr Ahmed Shall Group" }),
      TEST_PILOT,
    );
    assert.equal(founderTenant.eligible, false);
    assert.ok(founderTenant.reasons.includes("protected_founder_account"));
    assert.ok(founderTenant.reasons.includes("not_synthetic_test_tenant"));
  });

  it("refuses an otherwise-eligible synthetic admin outside TEST/dev, even with the pilot flag on", () => {
    const envs: SyntheticAdminMfaTestEnv[] = [
      { KIORLY_ENV: "production", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      { KIORLY_ENV: "staging", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      { NODE_ENV: "production", PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
      { PRIVILEGED_MFA_SYNTHETIC_TEST: "on" },
    ];
    for (const env of envs) {
      const evaluation = evaluateSyntheticAdminMfaTestTarget(syntheticAdmin(), env);
      assert.equal(evaluation.eligible, false, JSON.stringify(env));
      assert.ok(evaluation.reasons.includes("non_test_environment"), JSON.stringify(evaluation.reasons));
      assert.ok(evaluation.reasons.includes("pilot_flag_off"), JSON.stringify(evaluation.reasons));
      assert.throws(
        () => assertSyntheticAdminMfaTestTarget(syntheticAdmin(), env),
        (err: unknown) => {
          if (!(err instanceof ForbiddenException)) return false;
          const body = err.getResponse() as { errorCode?: string; reasons?: string[] };
          return body.errorCode === SYNTHETIC_ADMIN_MFA_TEST_REFUSED && Array.isArray(body.reasons) && body.reasons.includes("non_test_environment");
        },
      );
    }
  });

  it("refuses an eligible account in TEST when the explicit pilot flag is off (default)", () => {
    const env: SyntheticAdminMfaTestEnv = { KIORLY_ENV: "test" };
    const evaluation = evaluateSyntheticAdminMfaTestTarget(syntheticAdmin(), env);
    assert.equal(evaluation.eligible, false);
    assert.deepEqual(evaluation.reasons, ["pilot_flag_off"]);
  });
});
