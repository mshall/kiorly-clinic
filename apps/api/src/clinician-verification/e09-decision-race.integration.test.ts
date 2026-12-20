/**
 * E09 Provider onboarding (Phase 0 estimate-engine test pass): a verification is decided once. Two reviewers deciding the same PENDING request at the same
 * moment must not both succeed (no "rejected" audit next to a second "rejected" with another reason, no approve-then-reject flip); a tenant user cannot decide;
 * a decided request cannot be decided again. Real Postgres, real ClinicianVerificationService.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { UserRole, VerificationStatus } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { LocalUploadBlobStorage } from "../storage/local-upload-blob.storage";
import { ClinicianVerificationService } from "./clinician-verification.service";

const prisma = createPrismaClient();
const svc = new ClinicianVerificationService(prisma as unknown as PrismaService, new LocalUploadBlobStorage(path.join(process.cwd(), "uploads")), new AuditService(prisma as unknown as PrismaService));
const stamp = Date.now();

describe("E09 verification decisions happen once", () => {
  let tenantId = "", admin: JwtUser, reviewers: JwtUser[] = [], owner: JwtUser;
  const pending = async (n: string) => {
    const u = await prisma.user.create({ data: { tenantId, email: `e09.${n}.${stamp}@example.com`, passwordHash: "x", displayName: n, role: UserRole.PHYSICIAN, profession: "PHYSICIAN" } });
    return (await prisma.clinicianVerification.create({ data: { userId: u.id, tenantId, status: VerificationStatus.PENDING, pendingAt: new Date() } as never })).id;
  };
  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `E09 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    for (const i of [1, 2]) { const u = await prisma.user.create({ data: { tenantId: null, email: `e09.rev${i}.${stamp}@kiorly.test`, passwordHash: "x", displayName: `rev${i}`, role: UserRole.PLATFORM_SUPER_ADMIN } }); reviewers.push({ userId: u.id, tenantId: null, email: u.email, role: UserRole.PLATFORM_SUPER_ADMIN, additionalRoles: [] } as unknown as JwtUser); }
    const o = await prisma.user.create({ data: { tenantId, email: `e09.owner.${stamp}@example.com`, passwordHash: "x", displayName: "owner", role: UserRole.GROUP_ADMIN, isTenantOwner: true } });
    owner = { userId: o.id, tenantId, email: o.email, role: UserRole.GROUP_ADMIN, additionalRoles: [], isTenantOwner: true } as unknown as JwtUser;
    admin = reviewers[0]!;
  });
  after(async () => {
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.clinicianVerification.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { id: { in: reviewers.map((r) => r.userId) } } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("two reviewers rejecting at the same moment: one decision, one audit event", async () => {
    const id = await pending("race");
    const r = await Promise.allSettled([svc.platformDecision(reviewers[0]!, id, { decision: "reject", rejectReason: "licence unreadable" }), svc.platformDecision(reviewers[1]!, id, { decision: "reject", rejectReason: "name mismatch" })]);
    const events = await prisma.auditLog.count({ where: { tenantId, resourceId: id, action: "clinician.verification.rejected" } });
    assert.equal(r.filter((x) => x.status === "fulfilled").length, 1, `${r.filter((x) => x.status === "fulfilled").length} decisions accepted`);
    assert.equal(events, 1, `${events} rejection audit events`);
  });

  it("a decided request cannot be decided again, and a tenant administrator can never decide", async () => {
    const id = await pending("again");
    await svc.platformDecision(admin, id, { decision: "reject", rejectReason: "expired licence" });
    await assert.rejects(() => svc.platformDecision(admin, id, { decision: "reject", rejectReason: "x again" }), /Only pending/);
    const id2 = await pending("decider");
    await assert.rejects(() => svc.platformDecision(owner, id2, { decision: "reject", rejectReason: "self" }), (e: { status?: number }) => e.status === 403);
    assert.equal((await prisma.clinicianVerification.findUniqueOrThrow({ where: { id: id2 } })).status, VerificationStatus.PENDING);
  });
});
