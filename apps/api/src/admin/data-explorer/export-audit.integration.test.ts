/**
 * S22 EX-06 / EX-15 on a real database (private cloned DB, seeded organisation):
 *
 * - sync SQL export writes a real `data_explorer.export_sql` AuditLog row through AuditService;
 * - sync documents export writes a real `data_explorer.export_documents` AuditLog row (manifest counts only);
 * - authenticated org-backup `downloadJob` writes `org.export.downloaded` per successful download with
 *   `metadata: { scope, via: "jwt" }`, while forbidden / expired attempts write none.
 */
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import type { JwtUser } from "../../auth/jwt-user";
import { AuditService } from "../../audit/audit.service";
import type { PrismaService } from "../../prisma/prisma.service";
import { createPrismaClient } from "../../prisma/create-prisma-client";
import { AdminDataExplorerService } from "./admin-data-explorer.service";
import { OrgBackupService } from "./org-backup.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;

async function drain(archive: NodeJS.ReadableStream): Promise<void> {
  await new Promise<void>((resolve) => {
    archive.on("end", () => resolve());
    archive.on("close", () => resolve());
    archive.on("error", () => resolve());
    (archive as unknown as { resume?: () => void }).resume?.();
  });
}

describe("S22 EX-06/EX-15 export audit on a real database", () => {
  let tenantId = "";
  let ownerId = "";
  let admin: JwtUser;
  let dir = "";
  let jobId = "";
  const auditIds: string[] = [];
  const bytes = "ORG-BACKUP-ARTIFACT-W126-INTEGRATION";

  before(async () => {
    await prisma.$connect();
    const clinic = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, select: { tenantId: true } });
    tenantId = clinic.tenantId;
    const user = await prisma.user.findFirstOrThrow({
      where: { tenantId, isTenantOwner: true },
      select: { id: true, email: true, role: true },
    });
    ownerId = user.id;
    admin = {
      userId: user.id,
      tenantId,
      email: user.email,
      role: "GROUP_ADMIN",
      additionalRoles: [],
      isTenantOwner: true,
    } as unknown as JwtUser;
    dir = await mkdtemp(join(tmpdir(), "w126-export-audit-"));
  });

  after(async () => {
    try {
      if (auditIds.length) await prisma.auditLog.deleteMany({ where: { id: { in: auditIds } } });
      if (jobId) {
        await prisma.auditLog.deleteMany({ where: { resource: "TenantExportJob", resourceId: jobId } });
        await prisma.tenantExportJob.deleteMany({ where: { id: jobId } });
      }
    } finally {
      if (dir) await rm(dir, { recursive: true, force: true });
      await prisma.$disconnect();
    }
  });

  it("sync SQL export writes one data_explorer.export_sql row with envelope-only metadata", async () => {
    const where = { tenantId, action: "data_explorer.export_sql", actorId: ownerId };
    const before = await prisma.auditLog.count({ where });
    const svc = new AdminDataExplorerService(p, {} as never, new AuditService(p));
    const sql = await svc.exportSql(admin, ["clinics"]);
    assert.match(sql, /INSERT INTO "Clinic"/);
    assert.equal(await prisma.auditLog.count({ where }), before + 1, "exactly one new SQL export audit row");

    const row = await prisma.auditLog.findFirstOrThrow({ where, orderBy: { createdAt: "desc" } });
    auditIds.push(row.id);
    assert.equal(row.resource, "Tenant");
    assert.equal(row.resourceId, tenantId);
    assert.equal(row.clinicId, null);
    assert.equal(row.patientId, null);
    assert.deepEqual(row.metadata, {
      format: "sql",
      mode: "sync",
      role: "GROUP_ADMIN",
      tables: ["clinics"],
      tableCount: 1,
      bytes: Buffer.byteLength(sql, "utf8"),
    });
  });

  it("sync documents export writes one data_explorer.export_documents row (manifest counts only)", async () => {
    const where = { tenantId, action: "data_explorer.export_documents", actorId: ownerId };
    const before = await prisma.auditLog.count({ where });
    const svc = new AdminDataExplorerService(p, {} as never, new AuditService(p));
    // "clinics" has no document sources, so the ZIP contains only the manifest — deterministic file count.
    const archive = await svc.exportDocumentsArchive(admin, ["clinics"]);
    await drain(archive);
    assert.equal(await prisma.auditLog.count({ where }), before + 1, "exactly one new documents export audit row");

    const row = await prisma.auditLog.findFirstOrThrow({ where, orderBy: { createdAt: "desc" } });
    auditIds.push(row.id);
    assert.equal(row.resource, "Tenant");
    assert.equal(row.resourceId, tenantId);
    assert.deepEqual(row.metadata, {
      format: "documents",
      mode: "sync",
      role: "GROUP_ADMIN",
      tables: ["clinics"],
      tableCount: 1,
      files: 0,
      skipped: 0,
    });
  });

  it("forbidden sync export attempts write no audit row", async () => {
    const forbidden = {
      userId: ownerId,
      tenantId,
      email: admin.email,
      role: "RECEPTIONIST",
      additionalRoles: [],
      isTenantOwner: false,
    } as unknown as JwtUser;
    const where = { tenantId, action: { in: ["data_explorer.export_sql", "data_explorer.export_documents"] } };
    const before = await prisma.auditLog.count({ where });
    const svc = new AdminDataExplorerService(p, {} as never, new AuditService(p));
    await assert.rejects(() => svc.exportSql(forbidden, ["clinics"]), (e: unknown) => e instanceof ForbiddenException);
    await assert.rejects(() => svc.exportDocumentsArchive(forbidden, ["clinics"]), (e: unknown) => e instanceof ForbiddenException);
    assert.equal(await prisma.auditLog.count({ where }), before, "denied attempts are not recorded as successful exports");
  });

  it("authenticated org-backup downloadJob writes org.export.downloaded with via:jwt; forbidden/expired write none", async () => {
    const artifactPath = join(dir, "org-full.zip");
    await writeFile(artifactPath, bytes, "utf8");
    const job = await prisma.tenantExportJob.create({
      data: {
        tenantId,
        scope: "ORG_FULL",
        status: "READY",
        progress: 100,
        requestedBy: ownerId,
        fileName: "kiorly-org-full.zip",
        contentType: "application/zip",
        artifactPath,
        expiresAt: new Date(Date.now() + 3600_000),
        completedAt: new Date(),
      },
    });
    jobId = job.id;

    const svc = new OrgBackupService(p, {} as never);
    const artifact = await svc.downloadJob(admin, jobId);
    assert.equal(artifact.artifactPath, artifactPath);
    assert.equal(artifact.size, Buffer.byteLength(bytes));

    const rows = await prisma.auditLog.findMany({
      where: { action: "org.export.downloaded", resource: "TenantExportJob", resourceId: jobId },
    });
    assert.equal(rows.length, 1);
    auditIds.push(rows[0]!.id);
    assert.equal(rows[0]!.tenantId, tenantId);
    assert.equal(rows[0]!.actorId, ownerId);
    assert.deepEqual(rows[0]!.metadata, { scope: "ORG_FULL", via: "jwt" });

    // Artifacts are re-streamed per request, so a second authenticated download leaves its own row.
    await svc.downloadJob(admin, jobId);
    assert.equal(
      await prisma.auditLog.count({ where: { action: "org.export.downloaded", resourceId: jobId } }),
      2,
      "one audit row per successful JWT download",
    );

    // Forbidden user: no row.
    const forbidden = { ...admin, role: "RECEPTIONIST", isTenantOwner: false } as unknown as JwtUser;
    await assert.rejects(() => svc.downloadJob(forbidden, jobId), (e: unknown) => e instanceof ForbiddenException);
    assert.equal(await prisma.auditLog.count({ where: { action: "org.export.downloaded", resourceId: jobId } }), 2);

    // Expired artifact: 404 and no row.
    await prisma.tenantExportJob.update({ where: { id: jobId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await assert.rejects(() => svc.downloadJob(admin, jobId), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
    assert.equal(await prisma.auditLog.count({ where: { action: "org.export.downloaded", resourceId: jobId } }), 2);
  });
});
