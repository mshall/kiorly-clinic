import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import type { JwtUser } from "./jwt-user";
import { PrivilegedMfaGuard } from "./privileged-mfa.guard";
import { assertSyntheticAdminMfaTestTarget } from "./privileged-mfa-synthetic-test";
import type { PrismaService } from "../prisma/prisma.service";
import { createPrismaClient } from "../prisma/create-prisma-client";

/**
 * D-52 lockout safety: this test used to take the FIRST `isTenantOwner` row in the database and
 * force `mfaEnabled=false` + an expired grace onto it. Against a shared dev DB that row can be the
 * founder's live tenant owner. It now creates its own isolated synthetic `[TEST]` tenant and
 * administrator and only ever mutates that throwaway account (and asserts it is eligible for the
 * D-52 synthetic TEST path before touching it).
 */
const prisma = createPrismaClient();
const suffix = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const DAY = 86_400_000;

describe("SC-04 MFA policy integration (isolated synthetic TEST owner)", () => {
  let tenantId: string;
  let ownerId: string;
  let guard: PrivilegedMfaGuard;
  const prev = {
    enforce: process.env.PRIVILEGED_MFA_ENFORCE,
    graceDays: process.env.PRIVILEGED_MFA_GRACE_DAYS,
    kiorlyEnv: process.env.KIORLY_ENV,
    pilot: process.env.PRIVILEGED_MFA_SYNTHETIC_TEST,
  };

  before(async () => {
    await prisma.$connect();
    process.env.PRIVILEGED_MFA_ENFORCE = "true";
    delete process.env.PRIVILEGED_MFA_GRACE_DAYS;
    process.env.KIORLY_ENV = "test";
    process.env.PRIVILEGED_MFA_SYNTHETIC_TEST = "on";

    // Disposable synthetic TEST tenant + owner — never an existing/founder account.
    const tenant = await prisma.tenant.create({
      data: { name: `[TEST] SC-04 MFA Policy ${suffix}`, deploymentCell: "frankfurt" },
    });
    tenantId = tenant.id;
    const owner = await prisma.user.create({
      data: {
        tenantId,
        email: `owner-sc04-${suffix}@example.test`,
        passwordHash: "x",
        displayName: "Synthetic SC-04 owner",
        role: "GROUP_ADMIN",
        isTenantOwner: true,
        mfaEnabled: false,
        // Force past grace for this test: per-account grace is measured from mfaGraceStartedAt.
        mfaGraceStartedAt: new Date(Date.now() - 10 * DAY),
      },
      select: { id: true, email: true, role: true, additionalRoles: true, isTenantOwner: true, tenant: { select: { name: true } } },
    });
    ownerId = owner.id;
    assertSyntheticAdminMfaTestTarget({
      email: owner.email,
      role: owner.role,
      additionalRoles: owner.additionalRoles,
      isTenantOwner: owner.isTenantOwner,
      tenantName: owner.tenant?.name ?? null,
    });
    guard = new PrivilegedMfaGuard(prisma as unknown as PrismaService);
  });

  after(async () => {
    for (const [k, v] of [
      ["PRIVILEGED_MFA_ENFORCE", prev.enforce],
      ["PRIVILEGED_MFA_GRACE_DAYS", prev.graceDays],
      ["KIORLY_ENV", prev.kiorlyEnv],
      ["PRIVILEGED_MFA_SYNTHETIC_TEST", prev.pilot],
    ] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (tenantId) {
      await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  const req = (path: string) => {
    const user: JwtUser = {
      userId: ownerId,
      tenantId,
      email: `owner-sc04-${suffix}@example.test`,
      role: "GROUP_ADMIN" as never,
      isTenantOwner: true,
    };
    return { user, originalUrl: path, path };
  };

  it("owner cannot access billing without MFA after the recorded per-account grace expired", async () => {
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => req("/api/v1/billing/invoices"),
      }),
    };
    await assert.rejects(
      () => guard.canActivate(ctx as never),
      (err: unknown) =>
        err instanceof UnauthorizedException &&
        JSON.stringify(err.getResponse()).includes("MFA_SETUP_REQUIRED"),
    );
  });

  it("keeps the enrollment/session routes reachable after grace expiry (no lockout)", async () => {
    for (const path of ["/api/v1/auth/mfa/setup", "/api/v1/auth/mfa/confirm", "/api/v1/auth/me", "/api/v1/auth/otp/request"]) {
      const ctx = {
        switchToHttp: () => ({
          getRequest: () => req(path),
        }),
      };
      assert.equal(await guard.canActivate(ctx as never), true, path);
    }
  });
});
