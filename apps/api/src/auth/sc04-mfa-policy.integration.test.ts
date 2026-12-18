import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import type { JwtUser } from "./jwt-user";
import { PrivilegedMfaGuard } from "./privileged-mfa.guard";
import type { PrismaService } from "../prisma/prisma.service";
import { createPrismaClient } from "../prisma/create-prisma-client";

const prisma = createPrismaClient();

describe("SC-04 MFA policy integration", () => {
  let ownerId: string;
  let guard: PrivilegedMfaGuard;
  const prevEnforce = process.env.PRIVILEGED_MFA_ENFORCE;
  const prevGraceDays = process.env.PRIVILEGED_MFA_GRACE_DAYS;
  const prevOwnerState: { createdAt?: Date; mfaEnabled?: boolean; mfaGraceStartedAt?: Date | null } = {};

  before(async () => {
    await prisma.$connect();
    process.env.PRIVILEGED_MFA_ENFORCE = "true";
    delete process.env.PRIVILEGED_MFA_GRACE_DAYS;
    const owner = await prisma.user.findFirstOrThrow({
      where: { isTenantOwner: true },
      select: { id: true, tenantId: true, email: true, role: true, additionalRoles: true, createdAt: true, mfaEnabled: true, mfaGraceStartedAt: true },
    });
    ownerId = owner.id;
    prevOwnerState.createdAt = owner.createdAt;
    prevOwnerState.mfaEnabled = owner.mfaEnabled;
    prevOwnerState.mfaGraceStartedAt = owner.mfaGraceStartedAt;
    // Force past grace for this test: per-account grace is measured from mfaGraceStartedAt.
    await prisma.user.update({
      where: { id: ownerId },
      data: {
        createdAt: new Date(Date.now() - 10 * 86_400_000),
        mfaEnabled: false,
        mfaGraceStartedAt: new Date(Date.now() - 10 * 86_400_000),
      },
    });
    guard = new PrivilegedMfaGuard(prisma as unknown as PrismaService);
  });

  after(async () => {
    if (prevEnforce === undefined) delete process.env.PRIVILEGED_MFA_ENFORCE;
    else process.env.PRIVILEGED_MFA_ENFORCE = prevEnforce;
    if (prevGraceDays === undefined) delete process.env.PRIVILEGED_MFA_GRACE_DAYS;
    else process.env.PRIVILEGED_MFA_GRACE_DAYS = prevGraceDays;
    if (ownerId) {
      await prisma.user.update({
        where: { id: ownerId },
        data: {
          ...(prevOwnerState.createdAt ? { createdAt: prevOwnerState.createdAt } : {}),
          ...(prevOwnerState.mfaEnabled !== undefined ? { mfaEnabled: prevOwnerState.mfaEnabled } : {}),
          mfaGraceStartedAt: prevOwnerState.mfaGraceStartedAt ?? null,
        },
      }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("owner cannot access billing without MFA after the recorded per-account grace expired", async () => {
    const user: JwtUser = {
      userId: ownerId,
      tenantId: (await prisma.user.findUniqueOrThrow({ where: { id: ownerId } })).tenantId!,
      email: "owner@test",
      role: "GROUP_ADMIN" as never,
      isTenantOwner: true,
    };
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({
          user,
          originalUrl: "/api/v1/billing/invoices",
          path: "/api/v1/billing/invoices",
        }),
      }),
    };
    await assert.rejects(
      () => guard.canActivate(ctx as never),
      (err: unknown) =>
        err instanceof UnauthorizedException &&
        JSON.stringify(err.getResponse()).includes("MFA_SETUP_REQUIRED"),
    );
  });
});
