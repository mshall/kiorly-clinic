import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BadRequestException, ConflictException, UnauthorizedException } from "@nestjs/common";
import type { JwtUser } from "./jwt-user";
import { checkPrivilegedMfa } from "./privileged-mfa.guard";
import { MfaService, totpForSecret } from "./mfa.service";
import type { PrismaService } from "../prisma/prisma.service";
import { createPrismaClient } from "../prisma/create-prisma-client";

/**
 * Forced MFA enrollment: negative paths on a private DB with a synthetic privileged account only
 * (never a real clinic). Uses the same policy function the global interceptor calls and the real
 * MfaService, so what is proven here is the enforcement the web enrollment screen relies on.
 */
const prisma = createPrismaClient();
const svc = new MfaService(prisma as unknown as PrismaService, {} as never);
const suffix = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const DAY = 86_400_000;

describe("forced privileged-MFA enrollment (synthetic account)", () => {
  let tenantId: string;
  let userId: string;
  let jwt: JwtUser;
  const prev = { enforce: process.env.PRIVILEGED_MFA_ENFORCE, grace: process.env.PRIVILEGED_MFA_GRACE_DAYS, smoke: process.env.PRIVILEGED_MFA_SMOKE_EMAILS, pilot: process.env.PRIVILEGED_MFA_SYNTHETIC_TEST };

  const req = (path: string) => ({ user: jwt, originalUrl: path, path });
  const blocked = (path: string) =>
    assert.rejects(
      () => checkPrivilegedMfa(req(path), prisma as unknown as PrismaService),
      (e: unknown) => e instanceof UnauthorizedException && (e.getResponse() as { errorCode?: string }).errorCode === "MFA_SETUP_REQUIRED",
    );
  const allowed = async (path: string) => assert.equal(await checkPrivilegedMfa(req(path), prisma as unknown as PrismaService), true);
  const state = async () => {
    const r = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { mfaEnabled: true, mfaTotpSecret: true, mfaRecoveryHashes: true } });
    return { mfaEnabled: r.mfaEnabled, mfaTotpSecret: r.mfaTotpSecret, mfaRecoveryHashes: (r.mfaRecoveryHashes ?? []) as string[] };
  };

  before(async () => {
    await prisma.$connect();
    process.env.PRIVILEGED_MFA_ENFORCE = "on";
    delete process.env.PRIVILEGED_MFA_GRACE_DAYS;
    delete process.env.PRIVILEGED_MFA_SMOKE_EMAILS;
    // D-52: this test exercises the default (non-pilot) enrollment path on an isolated synthetic
    // `[TEST]` tenant; the synthetic-admin TEST pilot flag stays off here.
    delete process.env.PRIVILEGED_MFA_SYNTHETIC_TEST;
    const tenant = await prisma.tenant.create({ data: { name: `[TEST] MFA-ENROLL ${suffix}`, deploymentCell: "frankfurt" } });
    tenantId = tenant.id;
    const u = await prisma.user.create({
      data: {
        tenantId,
        email: `mfa-enroll-${suffix}@example.test`,
        passwordHash: "x",
        displayName: "Synthetic admin",
        role: "CLINIC_ADMIN",
        mfaGraceStartedAt: new Date(Date.now() - 10 * DAY),
      },
    });
    userId = u.id;
    jwt = { userId, tenantId, email: u.email, role: "CLINIC_ADMIN" as never };
  });

  after(async () => {
    for (const [k, v] of [["PRIVILEGED_MFA_ENFORCE", prev.enforce], ["PRIVILEGED_MFA_GRACE_DAYS", prev.grace], ["PRIVILEGED_MFA_SMOKE_EMAILS", prev.smoke], ["PRIVILEGED_MFA_SYNTHETIC_TEST", prev.pilot]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("blocks business routes after grace and cannot be bypassed by path tricks", async () => {
    await blocked("/api/v1/patients");
    await blocked("/api/v1/billing/invoices");
    await blocked("/api/v1/auth/mfa/../patients");
    await blocked("/api/v1/auth/me/../../patients");
    await blocked("/api/v1/auth/%6d%66a/../patients");
    await blocked("/api/v1/auth/mfax/setup");
    await blocked("/api/v1/auth/meow");
    await blocked("/api/v1/auth/login");
  });

  it("keeps only the enrollment/session routes reachable (no lockout)", async () => {
    for (const p of ["/api/v1/auth/mfa/setup", "/api/v1/auth/mfa/confirm", "/api/v1/auth/me", "/api/v1/auth/otp/request"]) await allowed(p);
  });

  it("rejects a wrong code, a code from another secret, and an expired (stale) code; account stays enforced", async () => {
    const { secret } = svc.beginSetup(userId, tenantId, jwt.email);
    const other = svc.beginSetup(userId, tenantId, jwt.email).secret;
    await assert.rejects(() => svc.confirmSetup(userId, tenantId, secret, "000000"), BadRequestException);
    await assert.rejects(() => svc.confirmSetup(userId, tenantId, secret, totpForSecret(other)), BadRequestException);
    await assert.rejects(() => svc.confirmSetup(userId, tenantId, secret, totpForSecret(secret, Date.now() - 5 * 60_000)), BadRequestException);
    await assert.rejects(() => svc.confirmSetup(userId, tenantId, secret, ""), BadRequestException);
    const s = await state();
    assert.equal(s.mfaEnabled, false);
    assert.equal(s.mfaTotpSecret, null);
    await blocked("/api/v1/patients");
  });

  it("valid first code enables MFA, returns recovery codes once, and lifts the block", async () => {
    const { secret } = svc.beginSetup(userId, tenantId, jwt.email);
    const res = await svc.confirmSetup(userId, tenantId, secret, totpForSecret(secret));
    assert.equal(res.recoveryCodes.length, 8);
    const s = await state();
    assert.equal(s.mfaEnabled, true);
    assert.equal(s.mfaRecoveryHashes.length, 8);
    assert.ok(!s.mfaRecoveryHashes.some((h) => res.recoveryCodes.includes(h)), "recovery codes are stored hashed");
    await allowed("/api/v1/patients");
  });

  it("replay: a second confirm cannot re-key MFA or reissue recovery codes", async () => {
    const before = await state();
    const attacker = svc.beginSetup(userId, tenantId, jwt.email).secret;
    await assert.rejects(() => svc.confirmSetup(userId, tenantId, attacker, totpForSecret(attacker)), ConflictException);
    const after = await state();
    assert.equal(after.mfaTotpSecret, before.mfaTotpSecret);
    assert.deepEqual(after.mfaRecoveryHashes, before.mfaRecoveryHashes);
  });
});
