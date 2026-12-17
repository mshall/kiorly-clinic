/**
 * S22 EX-06 / EX-07 / EX-15 — explicit export audit without a database.
 *
 * - data-explorer sync SQL export writes one `data_explorer.export_sql` row (actor, tenant, envelope metadata only).
 * - data-explorer sync documents export writes one `data_explorer.export_documents` row with manifest counts.
 * - authenticated org-backup `downloadJob` writes the same `org.export.downloaded` event as the public token path,
 *   with `metadata.via = "jwt"` and the requesting user as actor.
 * - forbidden / invalid / not-READY / expired attempts write no export audit row.
 */
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { after, describe, it } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import type { JwtUser } from "../../auth/jwt-user";
import { AuditService } from "../../audit/audit.service";
import type { PrismaService } from "../../prisma/prisma.service";
import { AdminDataExplorerService } from "./admin-data-explorer.service";
import { OrgBackupService } from "./org-backup.service";

type Row = Record<string, any>;

function userOf(tenantId: string, over: Row = {}): JwtUser {
  return {
    userId: "user-admin",
    tenantId,
    email: "admin@example.test",
    role: "GROUP_ADMIN",
    additionalRoles: [],
    isTenantOwner: true,
    ...over,
  } as unknown as JwtUser;
}

function matches(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    const value = row[key];
    if (cond === null) {
      if (value !== null && value !== undefined) return false;
      continue;
    }
    if (cond && typeof cond === "object" && Array.isArray((cond as { in?: unknown[] }).in)) {
      if (!(cond as { in: unknown[] }).in.includes(value)) return false;
      continue;
    }
    if (value !== cond) return false;
  }
  return true;
}

function makeSyncPrisma() {
  const audits: Row[] = [];
  const patientDocuments: Row[] = [
    {
      id: "doc-1",
      tenantId: "tenant-a",
      patientId: "pat-1",
      relativePath: "patients/pat-1/report.pdf",
      originalFileName: "Private Report Name.pdf",
      mimeType: "application/pdf",
    },
    {
      id: "doc-2",
      tenantId: "tenant-a",
      patientId: "pat-1",
      relativePath: "patients/pat-1/gone.pdf",
      originalFileName: "Missing File.pdf",
      mimeType: "application/pdf",
    },
  ];
  const prisma = {
    auditLog: {
      create: async ({ data }: Row) => {
        audits.push(data);
        return data;
      },
    },
    clinic: {
      findMany: async ({ where }: Row) => [
        {
          id: "clinic-1",
          tenantId: where.tenantId,
          nameEn: "Secret Clinic Name",
          nameAr: "Secret Clinic Name AR",
          parentClinicId: null,
          createdAt: new Date("2026-01-02T03:04:05.000Z"),
          updatedAt: new Date("2026-01-02T03:04:05.000Z"),
        },
      ],
    },
    patientDocument: {
      findMany: async ({ where }: Row) => patientDocuments.filter((r) => matches(r, where)),
    },
  };
  return { prisma: prisma as unknown as PrismaService, audits };
}

function makeUploads() {
  const uploads = {
    assertExists: async (_kind: string, relativePath: string) => {
      if (relativePath.includes("gone")) throw new Error("not found");
    },
    getReadStream: async () => Readable.from([Buffer.from("%PDF-fake-document-bytes")]),
  };
  return uploads as never;
}

async function drain(archive: NodeJS.ReadableStream): Promise<void> {
  await new Promise<void>((resolve) => {
    archive.on("end", () => resolve());
    archive.on("close", () => resolve());
    archive.on("error", () => resolve());
    (archive as unknown as { resume?: () => void }).resume?.();
  });
}

describe("S22 EX-06 data-explorer sync export audit", () => {
  it("successful SQL export writes one data_explorer.export_sql row with envelope-only metadata", async () => {
    const { prisma, audits } = makeSyncPrisma();
    // Real AuditService over the fake Prisma: proves the recordEvent wiring used in production.
    const svc = new AdminDataExplorerService(prisma, makeUploads(), new AuditService(prisma));
    const admin = userOf("tenant-a");

    const sql = await svc.exportSql(admin, ["clinics"]);
    assert.match(sql, /INSERT INTO "Clinic"/);

    assert.equal(audits.length, 1);
    const row = audits[0]!;
    assert.equal(row.action, "data_explorer.export_sql");
    assert.equal(row.resource, "Tenant");
    assert.equal(row.resourceId, "tenant-a");
    assert.equal(row.tenantId, "tenant-a");
    assert.equal(row.actorId, "user-admin");
    assert.equal(row.clinicId ?? null, null);
    assert.equal(row.patientId ?? null, null);
    assert.deepEqual(row.metadata, {
      format: "sql",
      mode: "sync",
      role: "GROUP_ADMIN",
      tables: ["clinics"],
      tableCount: 1,
      bytes: Buffer.byteLength(sql, "utf8"),
    });
    // Envelope only: no exported row values / PHI in the audit metadata.
    const serialized = JSON.stringify(row.metadata);
    assert.ok(!serialized.includes("Secret Clinic Name"), "metadata must not contain exported row values");
    assert.ok(!serialized.includes("clinic-1"), "metadata must not contain exported row ids");
  });

  it("SQL export without an injected AuditService still writes the row (direct-construction fallback) and failures are silent", async () => {
    const { prisma, audits } = makeSyncPrisma();
    const svc = new AdminDataExplorerService(prisma, makeUploads());
    const sql = await svc.exportSql(userOf("tenant-a"), ["clinics"]);
    assert.equal(audits.length, 1);
    assert.equal(audits[0]!.action, "data_explorer.export_sql");
    assert.equal(audits[0]!.metadata.bytes, Buffer.byteLength(sql, "utf8"));

    // An audit write failure must not fail an export that already succeeded.
    const broken = {
      ...makeSyncPrisma().prisma,
      auditLog: {
        create: async () => {
          throw new Error("audit table unavailable");
        },
      },
    } as unknown as PrismaService;
    const svc2 = new AdminDataExplorerService(broken, makeUploads());
    const sql2 = await svc2.exportSql(userOf("tenant-a"), ["clinics"]);
    assert.match(sql2, /INSERT INTO "Clinic"/);
  });

  it("successful documents export writes one data_explorer.export_documents row with manifest counts only", async () => {
    const { prisma, audits } = makeSyncPrisma();
    const svc = new AdminDataExplorerService(prisma, makeUploads(), new AuditService(prisma));
    const admin = userOf("tenant-a");

    const archive = await svc.exportDocumentsArchive(admin, ["patient_documents"]);

    assert.equal(audits.length, 1);
    const row = audits[0]!;
    assert.equal(row.action, "data_explorer.export_documents");
    assert.equal(row.resource, "Tenant");
    assert.equal(row.resourceId, "tenant-a");
    assert.equal(row.tenantId, "tenant-a");
    assert.equal(row.actorId, "user-admin");
    assert.deepEqual(row.metadata, {
      format: "documents",
      mode: "sync",
      role: "GROUP_ADMIN",
      tables: ["patient_documents"],
      tableCount: 1,
      files: 1,
      skipped: 1,
    });
    // Envelope only: no file names, storage paths or document bytes in the audit metadata.
    const serialized = JSON.stringify(row.metadata);
    for (const secret of ["Private Report Name", "report.pdf", "patients/pat-1", "%PDF-fake"]) {
      assert.ok(!serialized.includes(secret), `metadata must not contain document details (${secret})`);
    }
    await drain(archive);
  });

  it("documents export without an injected AuditService still writes the row", async () => {
    const { prisma, audits } = makeSyncPrisma();
    const svc = new AdminDataExplorerService(prisma, makeUploads());
    const archive = await svc.exportDocumentsArchive(userOf("tenant-a"), ["patient_documents"]);
    assert.equal(audits.length, 1);
    assert.equal(audits[0]!.action, "data_explorer.export_documents");
    assert.equal(audits[0]!.metadata.files, 1);
    await drain(archive);
  });

  it("forbidden and invalid sync export attempts write no export audit row", async () => {
    const { prisma, audits } = makeSyncPrisma();
    const svc = new AdminDataExplorerService(prisma, makeUploads(), new AuditService(prisma));
    const forbidden = userOf("tenant-a", { role: "RECEPTIONIST", isTenantOwner: false });
    const admin = userOf("tenant-a");

    await assert.rejects(() => svc.exportSql(forbidden, ["clinics"]), (e: unknown) => e instanceof ForbiddenException);
    await assert.rejects(() => svc.exportDocumentsArchive(forbidden, ["patient_documents"]), (e: unknown) => e instanceof ForbiddenException);
    // Empty selection and unknown-only selection are rejected before anything is generated.
    await assert.rejects(() => svc.exportSql(admin, []), (e: { getStatus?: () => number }) => e.getStatus?.() === 400);
    await assert.rejects(() => svc.exportSql(admin, ["not_a_table"]), (e: { getStatus?: () => number }) => e.getStatus?.() === 400);
    await assert.rejects(() => svc.exportDocumentsArchive(admin, []), (e: { getStatus?: () => number }) => e.getStatus?.() === 400);
    assert.equal(audits.length, 0, "denied/invalid attempts must not be reported as successful exports");
  });
});

describe("S22 EX-06/EX-15 authenticated org-backup download audit", () => {
  let dir = "";
  let file = "";
  const bytes = "ORG-BACKUP-ARTIFACT-W126";
  const tenantId = "tenant-org-a";
  const expiresAt = new Date(Date.now() + 3600_000);

  const baseJob = (over: Row = {}): Row => ({
    id: "job-org-1",
    tenantId,
    scope: "ORG_FULL",
    status: "READY",
    artifactPath: file,
    fileName: "kiorly-org-full.zip",
    contentType: "application/zip",
    expiresAt,
    requestedBy: "user-admin",
    ...over,
  });

  function makeOrgPrisma(job: Row) {
    const audits: Row[] = [];
    const prisma = {
      tenantExportJob: {
        findFirst: async ({ where }: Row) => (matches(job, where) ? job : null),
      },
      auditLog: {
        create: async ({ data }: Row) => {
          audits.push(data);
          return data;
        },
      },
    };
    return { prisma: prisma as unknown as PrismaService, audits };
  }

  it("prepares an artifact on disk", async () => {
    dir = await mkdtemp(join(tmpdir(), "w126-export-audit-"));
    file = join(dir, "org-full.zip");
    await writeFile(file, bytes, "utf8");
  });

  it("downloadJob writes org.export.downloaded with actor, tenant, resource and via:jwt metadata", async () => {
    const { prisma, audits } = makeOrgPrisma(baseJob());
    const svc = new OrgBackupService(prisma, {} as never);
    const admin = userOf(tenantId);

    const artifact = await svc.downloadJob(admin, "job-org-1");
    assert.equal(artifact.artifactPath, file);
    assert.equal(artifact.size, Buffer.byteLength(bytes));

    assert.equal(audits.length, 1);
    const row = audits[0]!;
    assert.equal(row.action, "org.export.downloaded");
    assert.equal(row.resource, "TenantExportJob");
    assert.equal(row.resourceId, "job-org-1");
    assert.equal(row.tenantId, tenantId);
    assert.equal(row.actorId, "user-admin");
    assert.deepEqual(row.metadata, { scope: "ORG_FULL", via: "jwt" });
  });

  it("each authenticated JWT download writes its own row (artifact re-streams per request)", async () => {
    const { prisma, audits } = makeOrgPrisma(baseJob({ id: "job-org-sql", scope: "ORG_SQL", fileName: null, contentType: null }));
    const svc = new OrgBackupService(prisma, {} as never);
    const admin = userOf(tenantId);
    await svc.downloadJob(admin, "job-org-sql");
    await svc.downloadJob(admin, "job-org-sql");
    assert.equal(audits.length, 2);
    assert.ok(audits.every((a) => a.resourceId === "job-org-sql" && a.action === "org.export.downloaded"));
    assert.ok(audits.every((a) => a.metadata.scope === "ORG_SQL" && a.metadata.via === "jwt"));
  });

  it("forbidden, cross-tenant, non-READY, expired and SC-05-scope downloads write no audit row", async () => {
    const forbidden = userOf(tenantId, { role: "RECEPTIONIST", isTenantOwner: false });
    {
      const { prisma, audits } = makeOrgPrisma(baseJob());
      const svc = new OrgBackupService(prisma, {} as never);
      await assert.rejects(() => svc.downloadJob(forbidden, "job-org-1"), (e: unknown) => e instanceof ForbiddenException);
      assert.equal(audits.length, 0, "forbidden download must not be audited as a successful export");
    }
    {
      const { prisma, audits } = makeOrgPrisma(baseJob());
      const svc = new OrgBackupService(prisma, {} as never);
      await assert.rejects(() => svc.downloadJob(userOf("tenant-other"), "job-org-1"), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
      assert.equal(audits.length, 0, "cross-tenant download writes no audit row");
    }
    {
      const { prisma, audits } = makeOrgPrisma(baseJob({ status: "RUNNING" }));
      const svc = new OrgBackupService(prisma, {} as never);
      await assert.rejects(() => svc.downloadJob(userOf(tenantId), "job-org-1"), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
      assert.equal(audits.length, 0, "non-READY job writes no audit row");
    }
    {
      const { prisma, audits } = makeOrgPrisma(baseJob({ expiresAt: new Date(Date.now() - 1000) }));
      const svc = new OrgBackupService(prisma, {} as never);
      await assert.rejects(() => svc.downloadJob(userOf(tenantId), "job-org-1"), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
      assert.equal(audits.length, 0, "expired export writes no audit row");
    }
    {
      // SC-05 tenant/patient jobs share TenantExportJob but are outside ORG_BACKUP_SCOPES.
      const { prisma, audits } = makeOrgPrisma(baseJob({ scope: "TENANT" }));
      const svc = new OrgBackupService(prisma, {} as never);
      await assert.rejects(() => svc.downloadJob(userOf(tenantId), "job-org-1"), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
      assert.equal(audits.length, 0, "SC-05 job refused by org-backup writes no org export audit row");
    }
  });

  after(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });
});
