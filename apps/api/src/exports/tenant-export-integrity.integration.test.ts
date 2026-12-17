/**
 * S22 EX-03 / EX-15 on a real database (own cloned DB, seeded organisation):
 *
 * - TENANT/PATIENT tokens and ORG_* tokens share `TenantExportJob.downloadTokenHash`; each download endpoint
 *   only resolves tokens minted for its own scope family, and the other family's token is a 404.
 * - Every successful token download writes its own audit row (tokens stay reusable until expiry by design).
 * - Org-backup JWT job paths (getJob / cancelJob / downloadJob) also refuse SC-05 jobs of the same tenant.
 */
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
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
const notFound = (e: unknown) => (e as { getStatus?: () => number }).getStatus?.() === 404;
const is404 = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
    return false;
  } catch (e) {
    return notFound(e);
  }
};

describe("EX-03/EX-15 export token scope isolation + download audit", () => {
  const suffix = `${Date.now()}`.slice(-9) + randomBytes(2).toString("hex");
  const tenantToken = `tenant-token-${suffix}`;
  const patientToken = `patient-token-${suffix}`;
  const orgFullToken = `org-full-token-${suffix}`;
  const orgSqlToken = `org-sql-token-${suffix}`;
  const ghostRequesterToken = `ghost-token-${suffix}`;
  let tenantId = "";
  let ownerId = "";
  let patientId: string | null = null;
  let admin: JwtUser;
  let dir = "";
  let tenantArtifact = "";
  let orgArtifact = "";
  const artifactText = `SC-05 tenant export artifact ${suffix}\n`;
  const orgText = `ORG backup artifact ${suffix}`;
  const jobIds: string[] = [];
  let tenantSvc: TenantExportService;
  let orgSvc: OrgBackupService;

  before(async () => {
    await prisma.$connect();
    const clinic = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, select: { tenantId: true } });
    tenantId = clinic.tenantId;
    const user = await prisma.user.findFirstOrThrow({
      where: { tenantId, isTenantOwner: true },
      select: { id: true, email: true, role: true, additionalRoles: true },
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
    const patient = await prisma.patient.findFirst({ where: { tenantId, deletedAt: null }, select: { id: true } });
    patientId = patient?.id ?? null;

    dir = await mkdtemp(join(tmpdir(), "w117-export-integrity-"));
    tenantArtifact = join(dir, "tenant-export.txt");
    orgArtifact = join(dir, "org-export.zip");
    await writeFile(tenantArtifact, artifactText, "utf8");
    await writeFile(orgArtifact, orgText, "utf8");

    const expiresAt = new Date(Date.now() + 3600_000);
    const base = { tenantId, status: "READY", progress: 100, requestedBy: ownerId, expiresAt, completedAt: new Date() };
    const jobs = await Promise.all([
      prisma.tenantExportJob.create({
        data: { ...base, scope: "TENANT", artifactPath: tenantArtifact, downloadTokenHash: sha256(tenantToken) },
      }),
      prisma.tenantExportJob.create({
        data: {
          ...base,
          scope: "PATIENT",
          patientId,
          artifactPath: tenantArtifact,
          downloadTokenHash: sha256(patientToken),
        },
      }),
      prisma.tenantExportJob.create({
        data: {
          ...base,
          scope: "ORG_FULL",
          artifactPath: orgArtifact,
          fileName: "kiorly-org-full.zip",
          contentType: "application/zip",
          downloadTokenHash: sha256(orgFullToken),
        },
      }),
      prisma.tenantExportJob.create({
        data: {
          ...base,
          scope: "ORG_SQL",
          artifactPath: orgArtifact,
          fileName: "kiorly-org.sql",
          contentType: "application/sql; charset=utf-8",
          downloadTokenHash: sha256(orgSqlToken),
        },
      }),
      // A tenant job whose requesting user no longer exists (requestedBy has no FK): the download audit must
      // fall back to a null actor + metadata.actor instead of failing on AuditLog_actorId_fkey.
      prisma.tenantExportJob.create({
        data: {
          ...base,
          requestedBy: `deleted-user-${suffix}`,
          scope: "TENANT",
          artifactPath: tenantArtifact,
          downloadTokenHash: sha256(ghostRequesterToken),
        },
      }),
    ]);
    jobIds.push(...jobs.map((j) => j.id));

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

  it("a token from the other scope family does not resolve on either endpoint (404) and writes no audit row", async () => {
    // ORG_* token on the SC-05 public download endpoint.
    assert.equal(await is404(() => tenantSvc.downloadByToken(orgFullToken)), true, "SC-05 endpoint rejects ORG_FULL token");
    assert.equal(await is404(() => tenantSvc.downloadByToken(orgSqlToken)), true, "SC-05 endpoint rejects ORG_SQL token");
    // TENANT/PATIENT token on the org-backup public download endpoint.
    assert.equal(await is404(() => orgSvc.downloadByToken(tenantToken)), true, "org-backup endpoint rejects TENANT token");
    assert.equal(await is404(() => orgSvc.downloadByToken(patientToken)), true, "org-backup endpoint rejects PATIENT token");
    // Unknown token stays 404 on both.
    assert.equal(await is404(() => tenantSvc.downloadByToken("unknown-token")), true);
    assert.equal(await is404(() => orgSvc.downloadByToken("unknown-token")), true);
    assert.equal(
      await prisma.auditLog.count({ where: { resource: "TenantExportJob", resourceId: { in: jobIds } } }),
      0,
      "rejected tokens must not leave download audit rows",
    );
  });

  it("org-backup JWT job paths refuse SC-05 jobs of the same tenant", async () => {
    const [tenantJob, orgJob] = [jobIds[0]!, jobIds[2]!];
    assert.equal(await is404(() => orgSvc.downloadJob(admin, tenantJob)), true, "downloadJob refuses a TENANT job");
    assert.equal(await is404(() => orgSvc.getJob(admin, tenantJob)), true, "getJob refuses a TENANT job (no token remint)");
    assert.equal(await is404(() => orgSvc.cancelJob(admin, tenantJob)), true, "cancelJob refuses a TENANT job");
    // The org job itself is still reachable on the JWT path.
    const artifact = await orgSvc.downloadJob(admin, orgJob);
    assert.equal(artifact.artifactPath, orgArtifact);
    // S22 EX-06/EX-15: the authenticated JWT download writes the same org.export.downloaded event as the
    // token path (attributed to the requesting user, with via:"jwt"); the refused tenant job wrote none.
    const jwtRows = await prisma.auditLog.findMany({
      where: { action: "org.export.downloaded", resourceId: orgJob, tenantId },
    });
    assert.equal(jwtRows.length, 1);
    assert.equal(jwtRows[0]!.resource, "TenantExportJob");
    assert.equal(jwtRows[0]!.actorId, ownerId);
    assert.deepEqual(jwtRows[0]!.metadata, { scope: "ORG_FULL", via: "jwt" });
    // getJob must not have rotated the SC-05 job's token hash.
    const after = await prisma.tenantExportJob.findUniqueOrThrow({ where: { id: tenantJob }, select: { downloadTokenHash: true } });
    assert.equal(after.downloadTokenHash, sha256(tenantToken), "SC-05 token hash untouched by org-backup paths");
  });

  it("a TENANT token downloads its artifact and writes tenant_export.downloaded per download", async () => {
    const before = await prisma.auditLog.count({ where: { action: "tenant_export.downloaded", resourceId: jobIds[0]! } });
    const first = await tenantSvc.downloadByToken(tenantToken);
    assert.equal(first.body.toString("utf8"), artifactText);
    assert.equal(first.filename, `kiorly-export-${jobIds[0]!}.zip.txt`);
    await tenantSvc.downloadByToken(tenantToken); // reusable until expiry, so a second audit row
    assert.equal(
      await prisma.auditLog.count({ where: { action: "tenant_export.downloaded", resourceId: jobIds[0]! } }),
      before + 2,
    );
    const row = await prisma.auditLog.findFirstOrThrow({
      where: { action: "tenant_export.downloaded", resourceId: jobIds[0]!, tenantId },
      orderBy: { createdAt: "desc" },
    });
    assert.equal(row.resource, "TenantExportJob");
    assert.equal(row.actorId, ownerId);
    assert.deepEqual(row.metadata, { scope: "TENANT" });
  });

  it("a deleted requester still downloads and is audited with a null actor + metadata.actor token", async () => {
    const file = await tenantSvc.downloadByToken(ghostRequesterToken);
    assert.equal(file.body.toString("utf8"), artifactText);
    const row = await prisma.auditLog.findFirstOrThrow({
      where: { action: "tenant_export.downloaded", resourceId: jobIds[4]!, tenantId },
    });
    assert.equal(row.actorId, null);
    assert.deepEqual(row.metadata, { scope: "TENANT", actor: "token" });
  });

  it("a PATIENT token downloads and its audit metadata carries scope + patientId", async () => {
    const file = await tenantSvc.downloadByToken(patientToken);
    assert.equal(file.body.toString("utf8"), artifactText);
    assert.equal(file.filename, `kiorly-export-${jobIds[1]!}.zip.txt`);
    const row = await prisma.auditLog.findFirstOrThrow({
      where: { action: "tenant_export.downloaded", resourceId: jobIds[1]!, tenantId },
    });
    assert.equal(row.resource, "TenantExportJob");
    assert.equal(row.actorId, ownerId);
    assert.deepEqual(row.metadata, { scope: "PATIENT", ...(patientId ? { patientId } : {}) });
  });

  it("ORG_FULL / ORG_SQL tokens resolve on org-backup and each download writes org.export.downloaded", async () => {
    const before = await prisma.auditLog.count({ where: { action: "org.export.downloaded", resourceId: { in: jobIds } } });
    const full = await orgSvc.downloadByToken(orgFullToken);
    assert.equal(full.artifactPath, orgArtifact);
    assert.equal(full.fileName, "kiorly-org-full.zip");
    assert.equal(full.contentType, "application/zip");
    assert.equal(full.size, Buffer.byteLength(orgText));
    await orgSvc.downloadByToken(orgFullToken); // reusable until expiry, so a second audit row
    const sql = await orgSvc.downloadByToken(orgSqlToken);
    assert.equal(sql.fileName, "kiorly-org.sql");
    assert.equal(
      await prisma.auditLog.count({ where: { action: "org.export.downloaded", resourceId: { in: jobIds } } }),
      before + 3,
      "one audit row per successful org-backup token download",
    );
    const rows = await prisma.auditLog.findMany({
      where: { action: "org.export.downloaded", resourceId: { in: jobIds } },
      orderBy: { createdAt: "asc" },
    });
    // The earlier authenticated JWT download also wrote a row for jobIds[2]; token downloads carry no `via`.
    const tokenRows = rows.filter((r) => (r.metadata as { via?: string } | null)?.via !== "jwt");
    assert.equal(tokenRows.length, 3);
    assert.equal(rows.length, 4, "3 token downloads + 1 authenticated JWT download");
    assert.ok(tokenRows.every((r) => r.resource === "TenantExportJob" && r.tenantId === tenantId && r.actorId === ownerId));
    assert.deepEqual(
      tokenRows.filter((r) => r.resourceId === jobIds[2]!).map((r) => r.metadata),
      [{ scope: "ORG_FULL" }, { scope: "ORG_FULL" }],
    );
    assert.deepEqual(tokenRows.find((r) => r.resourceId === jobIds[3]!)!.metadata, { scope: "ORG_SQL" });
  });
});
