import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import type { JwtUser } from "./jwt-user";
import { AuthService } from "./auth.service";
import { checkPrivilegedMfa } from "./privileged-mfa.guard";
import { MfaService, totpForSecret, verifyTotpCode } from "./mfa.service";
import { SYNTHETIC_ADMIN_MFA_TEST_AUDIT, SYNTHETIC_ADMIN_MFA_TEST_REFUSED, syntheticAdminMfaTestPilotOn } from "./privileged-mfa-synthetic-test";
import type { PrismaService } from "../prisma/prisma.service";
import { createPrismaClient } from "../prisma/create-prisma-client";

/**
 * D-52 — privileged MFA enrollment + verification with an isolated synthetic administrator TEST
 * account, on a private DB. Everything this test creates is a throwaway `[TEST]` tenant with
 * reserved `.test` mailboxes and is deleted in `after`; no existing account (in particular no
 * founder or shared demo admin) is read, updated or locked.
 *
 * Proven here:
 *  - only the synthetic TEST administrator can use the pilot; a live-looking privileged account is
 *    refused with 403 SYNTHETIC_MFA_TEST_REFUSED and left untouched;
 *  - wrong / stale / cross-secret codes are rejected and leave MFA disabled (still blocked after
 *    expired grace, enrollment routes reachable — no lockout);
 *  - the valid first code enrolls TOTP, returns recovery codes once, writes the pilot audit row and
 *    lifts the MFA_SETUP_REQUIRED block;
 *  - verification: the stored secret accepts a current TOTP, rejects a wrong one, a recovery code
 *    works exactly once;
 *  - replay: a second confirm cannot re-key MFA or reissue recovery codes;
 *  - outside TEST/dev the pilot flag is inert: the existing enrollment path still works unchanged
 *    for a real-looking admin (existing authorized administrative access preserved).
 */
const prisma = createPrismaClient();
const svc = new MfaService(prisma as unknown as PrismaService, {} as never);
const suffix = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const DAY = 86_400_000;

/**
 * Minimal AuthService wiring around the real `issueLoginSession` verification branch (real DB,
 * real MfaService): the session/nav/entitlement collaborators are stubbed so the test proves the
 * product's second-factor check and the D-52 verification audit without booting the HTTP app.
 */
function makeAuthService(): AuthService {
  const jwt = { sign: () => "signed.access.token" };
  const audit = { recordLogin: () => undefined };
  const tenantRoleNav = { effectiveRoleNavTabKeysForPrincipal: async () => null };
  const uploads = {};
  const entitlements = {
    resolve: async () => ({ entitlements: {}, plan: { key: "PRO" }, liteGrace: null }),
    resolvePlatformOperator: async () => null,
  };
  const sessions = { createSession: async () => ({ sessionId: `sid-${suffix}`, refreshToken: `rt-${suffix}` }) };
  return new AuthService(
    prisma as unknown as PrismaService,
    jwt as never,
    audit as never,
    tenantRoleNav as never,
    svc,
    uploads as never,
    entitlements as never,
    sessions as never,
  );
}

describe("D-52 privileged MFA enrollment + verification (isolated synthetic admin TEST account)", () => {
  let tenantId: string;
  let userId: string;
  let otherTenantId: string;
  let otherUserId: string;
  let jwt: JwtUser;
  let otherJwt: JwtUser;
  let recoveryCodes: string[] = [];
  const prev = {
    enforce: process.env.PRIVILEGED_MFA_ENFORCE,
    grace: process.env.PRIVILEGED_MFA_GRACE_DAYS,
    smoke: process.env.PRIVILEGED_MFA_SMOKE_EMAILS,
    kiorlyEnv: process.env.KIORLY_ENV,
    pilot: process.env.PRIVILEGED_MFA_SYNTHETIC_TEST,
  };

  const req = (user: JwtUser, path: string) => ({ user, originalUrl: path, path });
  const blocked = (user: JwtUser, path: string) =>
    assert.rejects(
      () => checkPrivilegedMfa(req(user, path), prisma as unknown as PrismaService),
      (e: unknown) => e instanceof UnauthorizedException && (e.getResponse() as { errorCode?: string }).errorCode === "MFA_SETUP_REQUIRED",
    );
  const allowed = async (user: JwtUser, path: string) =>
    assert.equal(await checkPrivilegedMfa(req(user, path), prisma as unknown as PrismaService), true);
  const state = async (id: string) => {
    const r = await prisma.user.findUniqueOrThrow({
      where: { id },
      select: { mfaEnabled: true, mfaTotpSecret: true, mfaRecoveryHashes: true },
    });
    return { mfaEnabled: r.mfaEnabled, mfaTotpSecret: r.mfaTotpSecret, mfaRecoveryHashes: (r.mfaRecoveryHashes ?? []) as string[] };
  };
  const refusedPilot = (e: unknown) =>
    e instanceof ForbiddenException && (e.getResponse() as { errorCode?: string }).errorCode === SYNTHETIC_ADMIN_MFA_TEST_REFUSED;

  before(async () => {
    await prisma.$connect();
    process.env.PRIVILEGED_MFA_ENFORCE = "on";
    delete process.env.PRIVILEGED_MFA_GRACE_DAYS;
    delete process.env.PRIVILEGED_MFA_SMOKE_EMAILS;
    process.env.KIORLY_ENV = "test";
    process.env.PRIVILEGED_MFA_SYNTHETIC_TEST = "on";

    const tenant = await prisma.tenant.create({ data: { name: `[TEST] D-52 Synthetic Admin ${suffix}`, deploymentCell: "frankfurt" } });
    tenantId = tenant.id;
    const u = await prisma.user.create({
      data: {
        tenantId,
        email: `d52-admin-${suffix}@example.test`,
        passwordHash: "x",
        displayName: "D-52 synthetic administrator",
        role: "CLINIC_ADMIN",
        isTenantOwner: false,
        mfaGraceStartedAt: new Date(Date.now() - 10 * DAY),
      },
    });
    userId = u.id;
    jwt = { userId, tenantId, email: u.email, role: "CLINIC_ADMIN" as never };

    // A live-looking privileged account that is NOT an isolated synthetic TEST account.
    const otherTenant = await prisma.tenant.create({ data: { name: `D-52 Non-Synthetic Clinic ${suffix}`, deploymentCell: "frankfurt" } });
    otherTenantId = otherTenant.id;
    const o = await prisma.user.create({
      data: {
        tenantId: otherTenantId,
        email: `d52-live-${suffix}@example.test`,
        passwordHash: "x",
        displayName: "D-52 non-synthetic administrator",
        role: "CLINIC_ADMIN",
        isTenantOwner: false,
        mfaGraceStartedAt: new Date(Date.now() - 10 * DAY),
      },
    });
    otherUserId = o.id;
    otherJwt = { userId: otherUserId, tenantId: otherTenantId, email: o.email, role: "CLINIC_ADMIN" as never };
  });

  after(async () => {
    for (const [k, v] of [
      ["PRIVILEGED_MFA_ENFORCE", prev.enforce],
      ["PRIVILEGED_MFA_GRACE_DAYS", prev.grace],
      ["PRIVILEGED_MFA_SMOKE_EMAILS", prev.smoke],
      ["KIORLY_ENV", prev.kiorlyEnv],
      ["PRIVILEGED_MFA_SYNTHETIC_TEST", prev.pilot],
    ] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    for (const tid of [tenantId, otherTenantId].filter(Boolean)) {
      await prisma.auditLog.deleteMany({ where: { tenantId: tid } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { tenantId: tid } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: tid } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("starts blocked after expired grace while the enrollment routes stay reachable (lockout safety)", async () => {
    assert.equal(syntheticAdminMfaTestPilotOn(), true);
    await blocked(jwt, "/api/v1/patients");
    for (const p of ["/api/v1/auth/mfa/setup", "/api/v1/auth/mfa/confirm", "/api/v1/auth/me"]) await allowed(jwt, p);
  });

  it("refuses the pilot for a non-synthetic privileged account and leaves its MFA state untouched", async () => {
    const { secret } = svc.beginSetup(otherUserId, otherTenantId, otherJwt.email);
    await assert.rejects(
      () => svc.confirmSetup(otherUserId, otherTenantId, secret, totpForSecret(secret)),
      refusedPilot,
    );
    const s = await state(otherUserId);
    assert.equal(s.mfaEnabled, false);
    assert.equal(s.mfaTotpSecret, null);
    assert.equal(s.mfaRecoveryHashes.length, 0);
    // Existing enforcement for that account is unchanged: it is still blocked after expired grace.
    await blocked(otherJwt, "/api/v1/patients");
  });

  it("rejects a wrong, cross-secret, stale or empty code from the synthetic admin and leaves MFA disabled", async () => {
    const { secret } = svc.beginSetup(userId, tenantId, jwt.email);
    const other = svc.beginSetup(userId, tenantId, jwt.email).secret;
    const wrong = totpForSecret(secret) === "000000" ? "111111" : "000000";
    await assert.rejects(() => svc.confirmSetup(userId, tenantId, secret, wrong), BadRequestException);
    await assert.rejects(() => svc.confirmSetup(userId, tenantId, secret, totpForSecret(other)), BadRequestException);
    await assert.rejects(() => svc.confirmSetup(userId, tenantId, secret, totpForSecret(secret, Date.now() - 5 * 60_000)), BadRequestException);
    await assert.rejects(() => svc.confirmSetup(userId, tenantId, secret, ""), BadRequestException);
    const s = await state(userId);
    assert.equal(s.mfaEnabled, false);
    assert.equal(s.mfaTotpSecret, null);
    await blocked(jwt, "/api/v1/patients");
  });

  it("enrolls the synthetic admin on a valid first code, returns recovery codes once, audits it, and lifts the block", async () => {
    const { secret } = svc.beginSetup(userId, tenantId, jwt.email);
    const res = await svc.confirmSetup(userId, tenantId, secret, totpForSecret(secret));
    recoveryCodes = res.recoveryCodes;
    assert.equal(recoveryCodes.length, 8);
    const s = await state(userId);
    assert.equal(s.mfaEnabled, true);
    assert.equal(s.mfaTotpSecret, secret);
    assert.equal(s.mfaRecoveryHashes.length, 8);
    assert.ok(!s.mfaRecoveryHashes.some((h) => recoveryCodes.includes(h)), "recovery codes are stored hashed");
    const audit = await prisma.auditLog.findFirst({
      where: { tenantId, actorId: userId, action: SYNTHETIC_ADMIN_MFA_TEST_AUDIT.enrolled },
      orderBy: { createdAt: "desc" },
    });
    assert.ok(audit, "pilot enrollment audit row is written");
    assert.equal((audit!.metadata as { outcome?: string }).outcome, "ENROLLED_TOTP_SYNTHETIC_TEST");
    await allowed(jwt, "/api/v1/patients");
  });

  it("login verification: MFA_REQUIRED without a code, wrong code rejected, current TOTP and a recovery code sign in, verification audited", async () => {
    const auth = makeAuthService();
    const s = await state(userId);
    const stored = s.mfaTotpSecret!;

    // No code → still required (unchanged product behaviour; no lockout, just the second-factor prompt).
    await assert.rejects(
      () => auth.issueLoginSession(userId, undefined),
      (e: unknown) => e instanceof UnauthorizedException && (e.getResponse() as { errorCode?: string }).errorCode === "MFA_REQUIRED",
    );
    // Wrong code → rejected, and no verified-audit row is written.
    const wrong = totpForSecret(stored) === "000000" ? "111111" : "000000";
    await assert.rejects(() => auth.issueLoginSession(userId, wrong), UnauthorizedException);
    const auditBefore = await prisma.auditLog.count({ where: { tenantId, actorId: userId, action: SYNTHETIC_ADMIN_MFA_TEST_AUDIT.verified } });
    assert.equal(auditBefore, 0);

    // Current TOTP → sign-in succeeds and the D-52 verification audit is written (pilot on, eligible target).
    const ok = await auth.issueLoginSession(userId, totpForSecret(stored));
    assert.ok(ok.accessToken, "signed access token returned");
    assert.equal(ok.user.mfaEnabled, true);
    const verifiedAudit = await prisma.auditLog.findFirst({
      where: { tenantId, actorId: userId, action: SYNTHETIC_ADMIN_MFA_TEST_AUDIT.verified },
      orderBy: { createdAt: "desc" },
    });
    assert.ok(verifiedAudit, "pilot verification audit row is written");
    assert.equal((verifiedAudit!.metadata as { outcome?: string }).outcome, "VERIFIED_SECOND_FACTOR_SYNTHETIC_TEST");

    // Recovery code as the second factor → signs in once; replaying the same code is refused.
    const rc = recoveryCodes[1]!;
    const okRecovery = await auth.issueLoginSession(userId, rc);
    assert.ok(okRecovery.accessToken);
    await assert.rejects(() => auth.issueLoginSession(userId, rc), UnauthorizedException);
  });

  it("verification: stored secret accepts a current TOTP, rejects a wrong code, and a recovery code works exactly once", async () => {
    const s = await state(userId);
    const stored = s.mfaTotpSecret!;
    assert.equal(verifyTotpCode(stored, totpForSecret(stored)), true);
    const wrong = totpForSecret(stored) === "000000" ? "111111" : "000000";
    assert.equal(verifyTotpCode(stored, wrong), false);
    assert.equal(verifyTotpCode(stored, ""), false);

    assert.equal(await svc.consumeRecoveryCode(userId, "NOT-A-CODE"), false);
    assert.equal(await svc.consumeRecoveryCode(userId, ` ${recoveryCodes[0]!.toLowerCase()} `), true);
    assert.equal(await svc.consumeRecoveryCode(userId, recoveryCodes[0]!), false, "a used recovery code is consumed once");
    const afterUse = await state(userId);
    // 8 issued; recoveryCodes[1] was consumed by the login-verification test above; [0] is consumed here.
    assert.equal(afterUse.mfaRecoveryHashes.length, 6);
    assert.equal(afterUse.mfaEnabled, true);
    await allowed(jwt, "/api/v1/patients");
  });

  it("replay: a second confirm cannot re-key MFA or reissue recovery codes", async () => {
    const before = await state(userId);
    const attacker = svc.beginSetup(userId, tenantId, jwt.email).secret;
    await assert.rejects(() => svc.confirmSetup(userId, tenantId, attacker, totpForSecret(attacker)), ConflictException);
    const after = await state(userId);
    assert.equal(after.mfaTotpSecret, before.mfaTotpSecret);
    assert.deepEqual(after.mfaRecoveryHashes, before.mfaRecoveryHashes);
  });

  it("outside TEST/dev the pilot flag is inert and the existing enrollment path still works for a real-looking admin", async () => {
    process.env.KIORLY_ENV = "production";
    // PRIVILEGED_MFA_SYNTHETIC_TEST stays "on" — it must be ignored in a production-like deploy.
    assert.equal(syntheticAdminMfaTestPilotOn(), false);
    const { secret } = svc.beginSetup(otherUserId, otherTenantId, otherJwt.email);
    const res = await svc.confirmSetup(otherUserId, otherTenantId, secret, totpForSecret(secret));
    assert.equal(res.ok, true);
    assert.equal(res.recoveryCodes.length, 8);
    const s = await state(otherUserId);
    assert.equal(s.mfaEnabled, true);
    await allowed(otherJwt, "/api/v1/patients");
  });
});
