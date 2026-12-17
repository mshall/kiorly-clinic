/**
 * S22 EX-03 / D-95 on a real database (own cloned DB, seeded organisation):
 *
 * - The owner (GROUP_ADMIN / tenant owner) can revoke a SC-05 TENANT/PATIENT export download link; clearing
 *   `downloadTokenHash` makes `downloadByToken` return 404 immediately while artifact/status/rowCounts stay.
 * - Revoke writes a `tenant_export.link_revoked` audit row (actor, tenant, scope, patientId for PATIENT jobs).
 * - Repeated revoke is idempotent (same public job, no duplicate audit row, still 404 download).
 * - Non-owners (RECEPTIONIST / CLINIC_ADMIN) get 403 and the link keeps working; unknown ids, other tenants'
 *   jobs and admin ORG_* jobs are 404 and their tokens are untouched.
 */
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { OrgBackupService } from "../admin/data-explorer/org-backup.service";
import { TenantExportService } from "./tenant-export.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const is404 = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
    return false;
  } catch (e) {
    return (e as { getStatus?: () => number }).getStatus?.() === 404;
  }
};
const is403 = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
    return false;
  } catch (e) {
    return (e as { getStatus?: () => number }).getStatus?.() === 403;
  }
};

describe("EX-03 / D-95 owner revokes a SC-05 export download link", () => {
  const suffix = `${Date.now()}`.slice(-9) + randomBytes(2).toString("hex");
  const tenantToken = `revoke-tenant-token-${suffix}`;
  const patientToken = `revoke-patient-token-${suffix}`;
  const orgToken = `revoke-org-token-${suffix}`;
  const artifactText = `SC-05 tenant export artifact ${suffix}\n`;
  let tenantId = "";
  let ownerId = "";
  let patientId: string | null = null;
  let owner: JwtUser;
  let dir = "";
  let artifactPath = "";
  let tenantJobId = "";
  let patientJobId = "";
  let orgJobId = "";
  let pendingJobId = "";
  let tenantSvc: TenantExportService;
  let orgSvc: OrgBackupService;
  const jobIds: string[] = [];

  const staff = (role: string): JwtUser =>
    ({ userId: "not-the-owner", tenantId, email: "staff@example.test", role, isTenantOwner: false }) as unknown as JwtUser;
  const revokeAudits = (id: string) =>
    prisma.auditLog.findMany({ where: { action: "tenant_export.link_revoked", resourceId: id } });

  before(async () => {
    await prisma.$connect();
    const clinic = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, select: { tenantId: true } });
    tenantId = clinic.tenantId;
    const user = await prisma.user.findFirstOrThrow({
      where: { tenantId, isTenantOwner: true },
      select: { id: true, email: true, role: true, additionalRoles: true },
    });
    ownerId = user.id;
    owner = {
      userId: user.id,
      tenantId,
      email: user.email,
      role: "GROUP_ADMIN",
      additionalRoles: [],
      isTenantOwner: true,
    } as unknown as JwtUser;
    const patient = await prisma.patient.findFirst({ where: { tenantId, deletedAt: null }, select: { id: true } });
    patientId = patient?.id ?? null;

    dir = await mkdtemp(join(tmpdir(), "w129-export-revoke-"));
    artifactPath = join(dir, "tenant-export.txt");
    await writeFile(artifactPath, artifactText, "utf8");

    const expiresAt = new Date(Date.now() + 3600_000);
    const base = {
      tenantId,
      status: "READY",
      progress: 100,
      requestedBy: ownerId,
      expiresAt,
      completedAt: new Date(),
      rowCounts: { patients: patientId ? 1 : 0, encounters: 0, invoices: 0 },
    };
    const tenantJob = await prisma.tenantExportJob.create({
      data: { ...base, scope: "TENANT", artifactPath, downloadTokenHash: sha256(tenantToken) },
    });
    const patientJob = await prisma.tenantExportJob.create({
      data: {
        ...base,
        scope: "PATIENT",
        patientId,
        artifactPath,
        downloadTokenHash: sha256(patientToken),
      },
    });
    const orgJob = await prisma.tenantExportJob.create({
      data: { ...base, scope: "ORG_FULL", artifactPath, downloadTokenHash: sha256(orgToken), expiresAt: null, completedAt: null },
    });
    const pendingJob = await prisma.tenantExportJob.create({
      data: { tenantId, scope: "TENANT", status: "PENDING", requestedBy: ownerId },
    });
    tenantJobId = tenantJob.id;
    patientJobId = patientJob.id;
    orgJobId = orgJob.id;
    pendingJobId = pendingJob.id;
    jobIds.push(tenantJobId, patientJobId, orgJobId, pendingJobId);

    tenantSvc = new TenantExportService(p);
    orgSvc = new OrgBackupService(p, {} as never);
  });

  after(async () => {
    try {
      if (jobIds.length) {
        await prisma.auditLog.deleteMany({ where: { resource: "TenantExportJob", resourceId: { in: jobIds } } });
        await prisma.tenantExportJob.deleteMany({ where: { id: { in: jobIds } } });
      }
    } finally {
      if (dir) await rm(dir, { recursive: true, force: true });
      await prisma.$disconnect();
    }
  });

  it("the seeded link works before revoke (reusable bearer link)", async () => {
    const file = await tenantSvc.downloadByToken(tenantToken);
    assert.equal(file.body.toString("utf8"), artifactText);
    assert.equal(file.filename, `kiorly-export-${tenantJobId}.zip.txt`);
  });

  it("a non-owner (RECEPTIONIST / CLINIC_ADMIN) gets 403 and the link keeps working", async () => {
    for (const role of ["RECEPTIONIST", "CLINIC_ADMIN"]) {
      assert.equal(await is403(() => tenantSvc.revokeDownloadLink(tenantId, tenantJobId, staff(role))), true, `${role} must get 403`);
    }
    const job = await prisma.tenantExportJob.findUniqueOrThrow({ where: { id: tenantJobId }, select: { downloadTokenHash: true } });
    assert.equal(job.downloadTokenHash, sha256(tenantToken), "hash untouched after refused revokes");
    assert.equal((await revokeAudits(tenantJobId)).length, 0, "refused revokes write no audit row");
    const file = await tenantSvc.downloadByToken(tenantToken);
    assert.equal(file.body.toString("utf8"), artifactText);
  });

  it("unknown id, another tenant's id and admin ORG_* jobs are 404 (ORG token keeps working)", async () => {
    assert.equal(await is404(() => tenantSvc.revokeDownloadLink(tenantId, "no-such-job", owner)), true);
    assert.equal(await is404(() => tenantSvc.revokeDownloadLink(tenantId, orgJobId, owner)), true, "ORG_FULL is not revocable here");
    assert.equal(await is404(() => tenantSvc.revokeDownloadLink("another-tenant", tenantJobId, owner)), true, "other tenant cannot revoke");
    assert.equal(await is404(() => tenantSvc.revokeDownloadLink("another-tenant", orgJobId, owner)), true);

    const org = await prisma.tenantExportJob.findUniqueOrThrow({ where: { id: orgJobId }, select: { downloadTokenHash: true } });
    assert.equal(org.downloadTokenHash, sha256(orgToken));
    const orgFile = await orgSvc.downloadByToken(orgToken);
    assert.equal(orgFile.artifactPath, artifactPath);
    assert.equal((await revokeAudits(orgJobId)).length, 0);
    assert.equal((await revokeAudits(tenantJobId)).length, 0);
  });

  it("the owner revokes the TENANT link: hash cleared, download 404, artifact/status kept, audit row written", async () => {
    const before = await prisma.tenantExportJob.findUniqueOrThrow({ where: { id: tenantJobId } });
    const downloadsBefore = await prisma.auditLog.count({ where: { action: "tenant_export.downloaded", resourceId: tenantJobId } });
    assert.ok(downloadsBefore >= 1, "the earlier successful downloads were audited");
    const result = (await tenantSvc.revokeDownloadLink(tenantId, tenantJobId, owner)) as unknown as Record<string, unknown>;
    assert.equal(result.id, tenantJobId);
    assert.equal(result.scope, "TENANT");
    assert.equal(result.status, "READY");
    assert.equal(result.expiresAt, before.expiresAt!.toISOString());
    assert.deepEqual(result.rowCounts, before.rowCounts);
    assert.ok(!("downloadTokenHash" in result) && !("downloadToken" in result), "no token material is returned");

    const after = await prisma.tenantExportJob.findUniqueOrThrow({ where: { id: tenantJobId } });
    assert.equal(after.downloadTokenHash, null, "token hash cleared");
    assert.equal(after.artifactPath, artifactPath, "artifact path kept");
    assert.equal(after.status, "READY", "status kept");
    assert.equal(after.expiresAt!.toISOString(), before.expiresAt!.toISOString(), "expiry kept");
    assert.ok(after.completedAt, "completedAt kept");
    assert.equal((await stat(artifactPath)).isFile(), true, "artifact file is left on disk (cleanup owns it)");

    assert.equal(await is404(() => tenantSvc.downloadByToken(tenantToken)), true, "revoked token is 404 immediately");
    const downloads = await prisma.auditLog.count({ where: { action: "tenant_export.downloaded", resourceId: tenantJobId } });
    assert.equal(downloads, downloadsBefore, "the rejected download writes no audit row");

    const audits = await revokeAudits(tenantJobId);
    assert.equal(audits.length, 1);
    assert.equal(audits[0]!.resource, "TenantExportJob");
    assert.equal(audits[0]!.tenantId, tenantId);
    assert.equal(audits[0]!.actorId, ownerId);
    assert.deepEqual(audits[0]!.metadata, { scope: "TENANT" });

    // Job history still visible to the owner via getJob, without any link/token field.
    const status = (await tenantSvc.getJob(tenantId, tenantJobId, owner)) as unknown as Record<string, unknown>;
    assert.equal(status.id, tenantJobId);
    assert.equal(status.status, "READY");
    assert.ok(!("downloadToken" in status) && !("downloadTokenHash" in status));
  });

  it("revoking the same link again is idempotent: same public job, no duplicate audit row, still 404", async () => {
    const result = (await tenantSvc.revokeDownloadLink(tenantId, tenantJobId, owner)) as unknown as Record<string, unknown>;
    assert.equal(result.id, tenantJobId);
    assert.equal(result.status, "READY");
    assert.equal((await revokeAudits(tenantJobId)).length, 1, "no duplicate audit row");
    assert.equal(await is404(() => tenantSvc.downloadByToken(tenantToken)), true);
  });

  it("revoking a PATIENT link audits scope + patientId and stops its token", async () => {
    const result = (await tenantSvc.revokeDownloadLink(tenantId, patientJobId, owner)) as unknown as Record<string, unknown>;
    assert.equal(result.id, patientJobId);
    assert.equal(result.scope, "PATIENT");
    assert.equal(result.patientId, patientId);
    const job = await prisma.tenantExportJob.findUniqueOrThrow({ where: { id: patientJobId }, select: { downloadTokenHash: true } });
    assert.equal(job.downloadTokenHash, null);
    const audits = await revokeAudits(patientJobId);
    assert.equal(audits.length, 1);
    assert.equal(audits[0]!.actorId, ownerId);
    assert.deepEqual(audits[0]!.metadata, { scope: "PATIENT", ...(patientId ? { patientId } : {}) });
    assert.equal(await is404(() => tenantSvc.downloadByToken(patientToken)), true);
  });

  it("revoking a job that never had a token (PENDING) is a no-op with no audit row", async () => {
    const result = (await tenantSvc.revokeDownloadLink(tenantId, pendingJobId, owner)) as unknown as Record<string, unknown>;
    assert.equal(result.id, pendingJobId);
    assert.equal(result.status, "PENDING");
    const job = await prisma.tenantExportJob.findUniqueOrThrow({ where: { id: pendingJobId }, select: { downloadTokenHash: true, status: true } });
    assert.equal(job.downloadTokenHash, null);
    assert.equal(job.status, "PENDING");
    assert.equal((await revokeAudits(pendingJobId)).length, 0);
  });
});
