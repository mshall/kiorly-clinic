/**
 * D-52 — isolated synthetic-administrator TEST pilot for privileged MFA enrollment/verification.
 *
 * The founder directive approves exercising privileged MFA enrollment + verification only with
 * *isolated synthetic administrator TEST accounts*. This module is the single fail-closed rule
 * set for that pilot; it is deliberately small and pure so it can be unit-tested and reused by
 * every entry point that touches the pilot:
 *
 *   1. Environment: the pilot exists only in TEST/dev/local (`KIORLY_ENV`/`NODE_ENV` = test,
 *      development or dev, or `KIORLY_DEPLOY_TARGET=local`) and only when
 *      `PRIVILEGED_MFA_SYNTHETIC_TEST=on` is set explicitly. Any production-like deploy
 *      (staging/production, or NODE_ENV=production with an AWS deploy marker) makes the flag
 *      inert: the pilot is refused there even if the variable is present. The environment is
 *      read at call time and never mutated.
 *   2. Account: the target must be a privileged principal (a role that requires privileged MFA,
 *      primary or additional), in a synthetic TEST tenant (`[TEST]` prefix or `(DEMO)` tag), and
 *      its mailbox must be in a reserved testing domain (RFC 2606 / RFC 6761: `.test`,
 *      `.invalid`, `.example`, `.localhost`). A real mailbox/tenant can never be eligible.
 *   3. Founder lockout prevention: known live founder accounts (email or tenant name) are always
 *      refused, even if a caller mislabels the tenant. Real administrators are never touched by
 *      the pilot: outside TEST/dev the pilot is inert, and with the flag off (the default) the
 *      product code path is byte-for-byte the existing one. Existing authorized administrative
 *      access — including the per-account grace and the `/auth/mfa/*` self-enrollment routes —
 *      is unchanged.
 *
 * `evaluateSyntheticAdminMfaTestTarget` returns the full refusal list (never short-circuits) so a
 * refusal is auditable and unambiguous; `assertSyntheticAdminMfaTestTarget` turns it into a 403
 * `SYNTHETIC_MFA_TEST_REFUSED`. Nothing here is a feature flag: this is a safety control.
 */
import { ForbiddenException } from "@nestjs/common";
import type { UserRole } from "@prisma/client";
import type { RolePrincipal } from "../common/effective-roles";
import { isSyntheticTestTenant } from "../feature-flags/synthetic-test-tenant";
import type { PrismaService } from "../prisma/prisma.service";
import { principalRequiresMfaEnrollment } from "./privileged-mfa";

/** Explicit opt-in for the D-52 synthetic-admin TEST pilot (only honoured in TEST/dev/local). */
export const SYNTHETIC_ADMIN_MFA_TEST_ENV = "PRIVILEGED_MFA_SYNTHETIC_TEST";

/** Error code returned when a D-52 synthetic-test target/environment is refused (403). */
export const SYNTHETIC_ADMIN_MFA_TEST_REFUSED = "SYNTHETIC_MFA_TEST_REFUSED";

/** RFC 2606 / RFC 6761 reserved testing domains — a real mailbox can never end with one. */
export const RESERVED_TEST_EMAIL_SUFFIXES: readonly string[] = [".test", ".invalid", ".example", ".localhost"];

/** Live founder accounts that the synthetic TEST pilot must never touch (defence in depth). */
export const FOUNDER_PROTECTED_EMAILS: ReadonlySet<string> = new Set(["admin@drahmedshall.com"]);
export const FOUNDER_PROTECTED_TENANT_NAMES: ReadonlySet<string> = new Set(["dr ahmed shall group"]);

/** Audit actions written by the pilot (best-effort; never block the request path). */
export const SYNTHETIC_ADMIN_MFA_TEST_AUDIT = {
  enrolled: "auth.synthetic_mfa_test_enrolled",
  verified: "auth.synthetic_mfa_test_verified",
} as const;

export type SyntheticAdminMfaTestRefusalReason =
  | "non_test_environment"
  | "pilot_flag_off"
  | "missing_user"
  | "protected_founder_account"
  | "missing_tenant"
  | "not_synthetic_test_tenant"
  | "not_reserved_test_email"
  | "not_privileged_role";

export type SyntheticAdminMfaTestEnv = {
  KIORLY_ENV?: string;
  NODE_ENV?: string;
  KIORLY_DEPLOY_TARGET?: string;
  AWS_EXECUTION_ENV?: string;
  AWS_REGION?: string;
  PRIVILEGED_MFA_SYNTHETIC_TEST?: string;
};

export type SyntheticAdminMfaTestTarget = RolePrincipal & {
  email: string;
  tenantName: string | null | undefined;
};

export type SyntheticAdminMfaTestEvaluation = {
  eligible: boolean;
  reasons: SyntheticAdminMfaTestRefusalReason[];
};

/** The user columns the pilot rule needs (primary/additional roles + tenant identity). */
export type SyntheticAdminMfaTestUserRow = {
  email: string;
  role: UserRole;
  additionalRoles: UserRole[];
  isTenantOwner: boolean;
  tenantId: string | null;
  tenant: { name: string } | null;
};

const norm = (value: string | null | undefined): string => (value ?? "").trim().toLowerCase();

/**
 * Pure mirror of `isProductionLikeDeploy()` (privileged-mfa-enforcement.ts) over an explicit env
 * object, so the TEST-only gate can be unit-tested without mutating `process.env`. Staging /
 * production names and AWS-marked production deploys are production-like; KIORLY_ENV=test/dev or
 * an explicit local deploy target are not.
 */
function isProductionLikeEnv(env: SyntheticAdminMfaTestEnv): boolean {
  const name = norm(env.KIORLY_ENV ?? env.NODE_ENV);
  if (name === "test" || name === "development" || name === "dev") return false;
  if (norm(env.KIORLY_DEPLOY_TARGET) === "local") return false;
  if (name === "staging" || name === "production" || name === "prod") return true;
  const nodeProd = env.NODE_ENV === "production";
  if (!nodeProd) return false;
  return Boolean(
    norm(env.KIORLY_DEPLOY_TARGET) === "aws" ||
      (env.AWS_EXECUTION_ENV ?? "").trim() ||
      (env.AWS_REGION ?? "").trim(),
  );
}

/**
 * True only for TEST/dev/local environments. Fail-closed: any production-like environment (even
 * with `PRIVILEGED_MFA_SYNTHETIC_TEST=on`) returns false.
 */
export function isSyntheticMfaTestEnvironment(env: SyntheticAdminMfaTestEnv = process.env): boolean {
  if (isProductionLikeEnv(env)) return false;
  const kiorlyEnv = norm(env.KIORLY_ENV);
  const nodeEnv = norm(env.NODE_ENV);
  const deployTarget = norm(env.KIORLY_DEPLOY_TARGET);
  return (
    kiorlyEnv === "test" ||
    kiorlyEnv === "development" ||
    kiorlyEnv === "dev" ||
    nodeEnv === "test" ||
    nodeEnv === "development" ||
    nodeEnv === "dev" ||
    deployTarget === "local"
  );
}

/**
 * True when the D-52 synthetic-admin TEST pilot is explicitly switched on *and* the environment
 * is TEST/dev/local. Inert (false) in every production-like deploy, regardless of the variable.
 */
export function syntheticAdminMfaTestPilotOn(env: SyntheticAdminMfaTestEnv = process.env): boolean {
  if (!isSyntheticMfaTestEnvironment(env)) return false;
  const raw = norm(env.PRIVILEGED_MFA_SYNTHETIC_TEST);
  return raw === "on" || raw === "true";
}

/** True when `email` is a well-formed address in a reserved testing domain (never a real mailbox). */
export function isReservedTestEmail(email: string | null | undefined): boolean {
  const normalized = norm(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return false;
  return RESERVED_TEST_EMAIL_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

/** True for a known live founder account (email or tenant name) that the pilot must never touch. */
export function isProtectedFounderAccount(target: Pick<SyntheticAdminMfaTestTarget, "email" | "tenantName">): boolean {
  return FOUNDER_PROTECTED_EMAILS.has(norm(target.email)) || FOUNDER_PROTECTED_TENANT_NAMES.has(norm(target.tenantName));
}

/**
 * Full, non-short-circuiting eligibility evaluation for the D-52 pilot. `eligible` is true only
 * when there are zero refusal reasons.
 */
export function evaluateSyntheticAdminMfaTestTarget(
  target: SyntheticAdminMfaTestTarget,
  env: SyntheticAdminMfaTestEnv = process.env,
): SyntheticAdminMfaTestEvaluation {
  const reasons: SyntheticAdminMfaTestRefusalReason[] = [];

  if (!isSyntheticMfaTestEnvironment(env)) reasons.push("non_test_environment");
  if (!syntheticAdminMfaTestPilotOn(env)) reasons.push("pilot_flag_off");

  if (isProtectedFounderAccount(target)) reasons.push("protected_founder_account");

  const tenantName = (target.tenantName ?? "").trim();
  if (!tenantName) reasons.push("missing_tenant");
  else if (!isSyntheticTestTenant({ name: tenantName })) reasons.push("not_synthetic_test_tenant");

  if (!isReservedTestEmail(target.email)) reasons.push("not_reserved_test_email");
  if (!principalRequiresMfaEnrollment(target)) reasons.push("not_privileged_role");

  return { eligible: reasons.length === 0, reasons };
}

/**
 * Throws `ForbiddenException` (403, errorCode `SYNTHETIC_MFA_TEST_REFUSED`, `reasons`) unless the
 * target is an eligible isolated synthetic administrator TEST account in a TEST/dev environment
 * with the pilot explicitly on. Never returns a secret or mutates state.
 */
export function assertSyntheticAdminMfaTestTarget(
  target: SyntheticAdminMfaTestTarget,
  env: SyntheticAdminMfaTestEnv = process.env,
): void {
  const evaluation = evaluateSyntheticAdminMfaTestTarget(target, env);
  if (evaluation.eligible) return;
  throw new ForbiddenException({
    message:
      "Synthetic administrator MFA testing is limited to isolated synthetic TEST accounts in a TEST/dev environment",
    errorCode: SYNTHETIC_ADMIN_MFA_TEST_REFUSED,
    reasons: evaluation.reasons,
  });
}

export function syntheticAdminMfaTestRefusal(
  reasons: SyntheticAdminMfaTestRefusalReason[],
): ForbiddenException {
  return new ForbiddenException({
    message:
      "Synthetic administrator MFA testing is limited to isolated synthetic TEST accounts in a TEST/dev environment",
    errorCode: SYNTHETIC_ADMIN_MFA_TEST_REFUSED,
    reasons,
  });
}

/**
 * Loads the target user inside its tenant and applies the D-52 guard. Throws
 * `ForbiddenException(SYNTHETIC_MFA_TEST_REFUSED)` for a missing user or any ineligible target so
 * callers cannot learn which check failed beyond the explicit `reasons` list. Returns the row on
 * success (never contains MFA secrets — callers re-read what they need).
 */
export async function assertSyntheticAdminMfaTestTargetById(
  prisma: Pick<PrismaService, "user">,
  userId: string,
  env: SyntheticAdminMfaTestEnv = process.env,
): Promise<SyntheticAdminMfaTestUserRow> {
  const row = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: {
      email: true,
      role: true,
      additionalRoles: true,
      isTenantOwner: true,
      tenantId: true,
      tenant: { select: { name: true } },
    },
  });
  if (!row) throw syntheticAdminMfaTestRefusal(["missing_user"]);
  assertSyntheticAdminMfaTestTarget(
    {
      email: row.email,
      role: row.role,
      additionalRoles: row.additionalRoles,
      isTenantOwner: row.isTenantOwner,
      tenantName: row.tenant?.name ?? null,
    },
    env,
  );
  return row;
}
