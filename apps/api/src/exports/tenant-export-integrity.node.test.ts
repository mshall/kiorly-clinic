/**
 * S22 EX-01 / EX-03 / EX-15 — SC-05 tenant export integrity, without a database.
 *
 * - EX-01: a tenant with more rows than the old `take: 5000` cap is exported in full (every page appended,
 *   rowCounts and CSV rows match the data), including an exact multiple of the page size (no dropped or
 *   repeated rows at the boundary) and an exact multiple+1.
 * - EX-03 / EX-15: TENANT/PATIENT tokens and ORG_* tokens share TenantExportJob.downloadTokenHash but no longer
 *   resolve on the other family's download endpoint; each successful token download writes its own audit row.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { SubscriptionStatus } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { OrgBackupService } from "../admin/data-explorer/org-backup.service";
import { ExportsController } from "./exports.controller";
import { TenantExportService } from "./tenant-export.service";

type Row = Record<string, any>;

/** Minimal Prisma double: in-memory tables with the `where` (equality + `in` + null), `orderBy id`, `cursor`/`skip`/`take` and `select` semantics the service uses. */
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

function page(all: Row[], args: Row): Row[] {
  let rows = all
    .filter((r) => matches(r, args.where))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (args.cursor?.id) {
    const idx = rows.findIndex((r) => r.id === args.cursor.id);
    if (idx === -1) return [];
    rows = rows.slice(idx + (args.skip ?? 0));
  }
  rows = rows.slice(0, args.take);
  if (!args.select) return rows;
  const keys = Object.keys(args.select).filter((k) => args.select[k]);
  return rows.map((r) => Object.fromEntries(keys.map((k) => [k, r[k]])));
}

class FakePrisma {
  patients: Row[] = [];
  encounters: Row[] = [];
  invoices: Row[] = [];
  jobs: Row[] = [];
  audits: Row[] = [];
  subscriptions = new Map<string, Row>();
  private seq = 0;

  subscription = {
    findUnique: async ({ where }: Row) => this.subscriptions.get(where.tenantId) ?? null,
  };

  auditLog = {
    create: async ({ data }: Row) => {
      this.audits.push(data);
      return data;
    },
  };

  users = new Map<string, Row>();
  user = {
    findUnique: async ({ where }: Row) => this.users.get(where.id) ?? null,
  };

  tenantExportJob = {
    create: async ({ data }: Row) => {
      const job = { id: `job-${++this.seq}`, createdAt: new Date(), ...data };
      this.jobs.push(job);
      return job;
    },
    findUniqueOrThrow: async ({ where }: Row) => {
      const job = this.jobs.find((j) => j.id === where.id);
      if (!job) throw new Error("job not found");
      return job;
    },
    findUnique: async ({ where }: Row) => this.jobs.find((j) => j.id === where.id) ?? null,
    findFirst: async ({ where }: Row) => this.jobs.find((j) => matches(j, where)) ?? null,
    update: async ({ where, data }: Row) => {
      const job = this.jobs.find((j) => j.id === where.id);
      if (!job) throw new Error("job not found");
      Object.assign(job, data);
      return job;
    },
  };

  patient = {
    findMany: async (args: Row) => page(this.patients, args),
    findFirst: async ({ where }: Row) => this.patients.find((r) => matches(r, where)) ?? null,
  };

  encounter = {
    findMany: async (args: Row) => page(this.encounters, args),
  };

  invoice = {
    findMany: async (args: Row) => page(this.invoices, args),
  };
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

function asPrisma(fake: FakePrisma): PrismaService {
  return fake as unknown as PrismaService;
}

function ownerOf(tenantId: string, userId = "user-owner"): JwtUser {
  return {
    userId,
    tenantId,
    email: "owner@example.test",
    role: "GROUP_ADMIN",
    isTenantOwner: true,
  } as unknown as JwtUser;
}

const pad = (n: number) => String(n).padStart(5, "0");

describe("EX-01 tenant export pagination", () => {
  const tenantId = "tenant-export-complete";
  const otherTenant = "tenant-other";
  const fake = new FakePrisma();
  const svc = new TenantExportService(asPrisma(fake));
  let artifactPath = "";

  it("exports 5001 patients, an exact page multiple of 2000 encounters, and 5001 invoices with accurate rowCounts", async () => {
    fake.subscriptions.set(tenantId, { status: SubscriptionStatus.ACTIVE });
    const tenantCreated = new Date("2026-01-02T03:04:05.000Z");
    for (let i = 0; i <= 5000; i++) {
      fake.patients.push({
        id: `pat-${pad(i)}`,
        tenantId,
        deletedAt: null,
        mrn: `MRN-${pad(i)}`,
        firstNameEn: `First${i}`,
        lastNameEn: `Last${i}`,
        phone: `+100000${pad(i)}`,
        createdAt: tenantCreated,
      });
      fake.invoices.push({
        id: `inv-${pad(i)}`,
        tenantId,
        patientId: `pat-${pad(i)}`,
        invoiceNumber: `INV-${pad(i)}`,
        currency: "EGP",
        createdAt: tenantCreated,
        patientName: `Patient ${i}`,
      });
    }
    for (let i = 0; i < 2000; i++) {
      fake.encounters.push({
        id: `enc-${pad(i)}`,
        tenantId,
        patientId: `pat-${pad(i % 5001)}`,
        status: "FINALIZED",
        finalizedAt: tenantCreated,
        createdAt: tenantCreated,
      });
    }
    // Rows of another tenant are never exported (tenant filter still applies on every page).
    for (let i = 0; i < 7; i++) {
      fake.patients.push({ id: `zz-other-pat-${i}`, tenantId: otherTenant, deletedAt: null, createdAt: tenantCreated });
      fake.encounters.push({ id: `zz-other-enc-${i}`, tenantId: otherTenant, patientId: "p", status: "S", finalizedAt: null, createdAt: tenantCreated });
      fake.invoices.push({ id: `zz-other-inv-${i}`, tenantId: otherTenant, patientId: "p", invoiceNumber: "X", currency: "EGP", createdAt: tenantCreated, patientName: "Other" });
    }
    // A soft-deleted patient of this tenant is excluded, as before.
    fake.patients.push({ id: `pat-zzz-deleted`, tenantId, deletedAt: new Date(), mrn: "M", firstNameEn: "D", lastNameEn: "D", phone: null, createdAt: tenantCreated });

    const result = await svc.requestTenantExport(tenantId, ownerOf(tenantId));
    assert.equal(result.status, "READY");
    assert.deepEqual(result.rowCounts, { patients: 5001, encounters: 2000, invoices: 5001 });
    assert.equal(typeof (result as { downloadToken?: string }).downloadToken, "string");

    const job = fake.jobs.find((j) => j.id === result.id)!;
    artifactPath = job.artifactPath as string;
    const artifact = await readFile(artifactPath, "utf8");
    const lines = artifact.split("\n");
    assert.equal(lines.filter((l) => l.startsWith("pat-")).length, 5001, "every patient row is in the artifact, none truncated or repeated");
    assert.equal(lines.filter((l) => l.startsWith("enc-")).length, 2000, "exactly one page multiple of encounters is exported without drops/dupes");
    assert.equal(lines.filter((l) => l.startsWith("inv-")).length, 5001, "every invoice row is in the artifact");
    assert.ok(artifact.includes("pat-05000"), "last patient (past the old 5000 cap) is exported");
    assert.ok(artifact.includes("enc-01999"), "last encounter (past the old 5000 cap boundary pattern) is exported");
    assert.ok(artifact.includes("inv-05000"), "last invoice (past the old 5000 cap) is exported");
    assert.ok(!artifact.includes("zz-other-"), "no other-tenant rows");
    assert.ok(!artifact.includes("pat-zzz-deleted"), "soft-deleted patients stay excluded");
  });

  after(async () => {
    if (artifactPath) await rm(join(artifactPath, ".."), { recursive: true, force: true });
  });
});

describe("EX-01 patient-scope export stays scoped", () => {
  it("exports only the selected patient's rows", async () => {
    const tenantId = "tenant-patient-scope";
    const fake = new FakePrisma();
    fake.subscriptions.set(tenantId, { status: SubscriptionStatus.ACTIVE });
    const at = new Date("2026-01-01T00:00:00.000Z");
    const svc = new TenantExportService(asPrisma(fake));
    fake.patients.push(
      { id: "p1", tenantId, deletedAt: null, mrn: "M1", firstNameEn: "A", lastNameEn: "A", phone: null, createdAt: at },
      { id: "p2", tenantId, deletedAt: null, mrn: "M2", firstNameEn: "B", lastNameEn: "B", phone: null, createdAt: at },
    );
    fake.encounters.push(
      { id: "e1", tenantId, patientId: "p1", status: "S", finalizedAt: null, createdAt: at },
      { id: "e2", tenantId, patientId: "p2", status: "S", finalizedAt: null, createdAt: at },
      { id: "e3", tenantId, patientId: "p1", status: "S", finalizedAt: null, createdAt: at },
    );
    fake.invoices.push(
      { id: "i1", tenantId, patientId: "p1", invoiceNumber: "I1", currency: "EGP", createdAt: at, patientName: "A" },
      { id: "i2", tenantId, patientId: "p2", invoiceNumber: "I2", currency: "EGP", createdAt: at, patientName: "B" },
    );
    const result = await svc.requestPatientExport(tenantId, ownerOf(tenantId), "p1");
    assert.equal(result.status, "READY");
    assert.deepEqual(result.rowCounts, { patients: 1, encounters: 2, invoices: 1 });
    const job = fake.jobs.find((j) => j.id === result.id)!;
    const artifact = await readFile(job.artifactPath as string, "utf8");
    assert.ok(artifact.includes("p1") && artifact.includes("e1") && artifact.includes("e3"));
    assert.ok(!artifact.includes("p2") && !artifact.includes("e2") && !artifact.includes("i2"));
    await rm(join(job.artifactPath as string, ".."), { recursive: true, force: true });
  });
});

describe("EX-03 / EX-15 download token scope isolation and audit", () => {
  let dir = "";
  let tenantFile = "";
  let orgFile = "";
  const tenantToken = "tenant-family-token";
  const patientToken = "patient-family-token";
  const orgFullToken = "org-full-family-token";
  const orgSqlToken = "org-sql-family-token";
  let fake: FakePrisma;
  let tenantSvc: TenantExportService;
  let orgSvc: OrgBackupService;
  const tenantId = "tenant-download-isolation";

  const job = (over: Row): Row => ({
    tenantId,
    status: "READY",
    progress: 100,
    patientId: null,
    fileName: null,
    contentType: null,
    expiresAt: new Date(Date.now() + 3600_000),
    requestedBy: "user-owner",
    artifactPath: tenantFile,
    ...over,
  });

  it("prepares artifacts and READY jobs for both token families", async () => {
    dir = await mkdtemp(join(tmpdir(), "w117-exports-"));
    tenantFile = join(dir, "tenant-export.txt");
    orgFile = join(dir, "org-export.zip");
    await writeFile(tenantFile, "# patients.csv\nid\np1\n", "utf8");
    await writeFile(orgFile, "ORG-BACKUP-ARTIFACT", "utf8");
    fake = new FakePrisma();
    fake.users.set("user-owner", { id: "user-owner" });
    fake.jobs.push(
      job({ id: "job-tenant", scope: "TENANT", downloadTokenHash: sha256(tenantToken) }),
      job({ id: "job-patient", scope: "PATIENT", patientId: "pat-1", downloadTokenHash: sha256(patientToken) }),
      job({ id: "job-org-full", scope: "ORG_FULL", artifactPath: orgFile, downloadTokenHash: sha256(orgFullToken) }),
      job({ id: "job-org-sql", scope: "ORG_SQL", artifactPath: orgFile, downloadTokenHash: sha256(orgSqlToken) }),
    );
    tenantSvc = new TenantExportService(asPrisma(fake));
    orgSvc = new OrgBackupService(asPrisma(fake), {} as never);
  });

  it("a SC-05 token does not resolve on the org-backup endpoint (404)", async () => {
    for (const token of [tenantToken, patientToken]) {
      await assert.rejects(
        () => orgSvc.downloadByToken(token),
        (e: { getStatus?: () => number }) => e.getStatus?.() === 404,
        "org-backup must reject SC-05 family tokens with 404",
      );
    }
    assert.equal(fake.audits.length, 0, "rejected tokens leave no download audit row");
  });

  it("an ORG_* token does not resolve on the SC-05 endpoint (404)", async () => {
    for (const token of [orgFullToken, orgSqlToken]) {
      await assert.rejects(
        () => tenantSvc.downloadByToken(token),
        (e: { getStatus?: () => number }) => e.getStatus?.() === 404,
        "SC-05 download must reject org-backup family tokens with 404",
      );
    }
    assert.equal(fake.audits.length, 0, "rejected tokens leave no download audit row");
  });

  it("a TENANT token downloads and records tenant_export.downloaded", async () => {
    const file = await tenantSvc.downloadByToken(tenantToken);
    assert.equal(file.body.toString("utf8"), "# patients.csv\nid\np1\n");
    assert.equal(fake.audits.length, 1);
    const audit = fake.audits[0]!;
    assert.equal(audit.action, "tenant_export.downloaded");
    assert.equal(audit.resource, "TenantExportJob");
    assert.equal(audit.resourceId, "job-tenant");
    assert.equal(audit.tenantId, tenantId);
    assert.equal(audit.actorId, "user-owner");
    assert.deepEqual(audit.metadata, { scope: "TENANT" });
  });

  it("a PATIENT token downloads and its audit metadata carries scope + patientId", async () => {
    await tenantSvc.downloadByToken(patientToken);
    const audit = fake.audits.find((a) => a.resourceId === "job-patient")!;
    assert.equal(audit.action, "tenant_export.downloaded");
    assert.equal(audit.actorId, "user-owner");
    assert.deepEqual(audit.metadata, { scope: "PATIENT", patientId: "pat-1" });
  });

  it("each successful org-backup token download is audited separately (tokens stay reusable until expiry)", async () => {
    const before = fake.audits.length;
    const first = await orgSvc.downloadByToken(orgFullToken);
    assert.equal(first.artifactPath, orgFile);
    assert.equal(first.fileName, `kiorly-org-${tenantId}-export.bin`);
    assert.equal(first.contentType, "application/octet-stream");
    assert.equal(first.size, Buffer.byteLength("ORG-BACKUP-ARTIFACT"));
    await orgSvc.downloadByToken(orgFullToken); // reusable until expiry, so a second audit row
    await orgSvc.downloadByToken(orgSqlToken);
    assert.equal(fake.audits.length, before + 3, "one audit row per successful download");
    const rows = fake.audits.filter((a) => a.action === "org.export.downloaded");
    assert.equal(rows.length, 3);
    const full = rows.find((a) => a.resourceId === "job-org-full")!;
    assert.equal(full.resource, "TenantExportJob");
    assert.equal(full.tenantId, tenantId);
    assert.equal(full.actorId, "user-owner");
    assert.deepEqual(full.metadata, { scope: "ORG_FULL" });
    const sql = rows.find((a) => a.resourceId === "job-org-sql")!;
    assert.deepEqual(sql.metadata, { scope: "ORG_SQL" });
  });

  it("org-backup: a deleted requester falls back to a null actor + metadata.actor token too", async () => {
    fake.jobs.push(
      job({
        id: "job-org-ghost-requester",
        scope: "ORG_FULL",
        requestedBy: "user-who-was-deleted",
        artifactPath: orgFile,
        downloadTokenHash: sha256("org-ghost-token"),
      }),
    );
    const file = await orgSvc.downloadByToken("org-ghost-token");
    assert.equal(file.size, Buffer.byteLength("ORG-BACKUP-ARTIFACT"));
    const audit = fake.audits.find((a) => a.resourceId === "job-org-ghost-requester")!;
    assert.equal(audit.action, "org.export.downloaded");
    assert.equal(audit.actorId, null);
    assert.deepEqual(audit.metadata, { scope: "ORG_FULL", actor: "token" });
  });

  it("a deleted requester falls back to a null actor + metadata.actor token (no FK failure, download still audited)", async () => {
    fake.jobs.push(
      job({
        id: "job-tenant-deleted-requester",
        scope: "TENANT",
        requestedBy: "user-who-was-deleted",
        downloadTokenHash: sha256("deleted-requester-token"),
      }),
    );
    const file = await tenantSvc.downloadByToken("deleted-requester-token");
    assert.equal(file.body.toString("utf8"), "# patients.csv\nid\np1\n");
    const audit = fake.audits.find((a) => a.resourceId === "job-tenant-deleted-requester")!;
    assert.equal(audit.action, "tenant_export.downloaded");
    assert.equal(audit.actorId, null);
    assert.deepEqual(audit.metadata, { scope: "TENANT", actor: "token" });
  });

  it("an unknown token is still 404 on both endpoints", async () => {
    const before = fake.audits.length;
    await assert.rejects(() => tenantSvc.downloadByToken("nope"), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
    await assert.rejects(() => orgSvc.downloadByToken("nope"), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
    await assert.rejects(() => orgSvc.downloadByToken(""), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
    assert.equal(fake.audits.length, before, "no audit row for invalid tokens");
  });

  after(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });
});

describe("D-95 / EX-03 owner revokes an SC-05 export download link", () => {
  const tenantId = "tenant-revoke";
  const otherTenant = "tenant-revoke-other";
  const staff = (role: string): JwtUser =>
    ({ userId: "user-staff", tenantId, email: "staff@example.test", role, isTenantOwner: false }) as unknown as JwtUser;
  let dir = "";
  let artifactPath = "";
  const tenantToken = "revoke-tenant-token";
  const patientToken = "revoke-patient-token";
  const orgToken = "revoke-org-token";
  const fake = new FakePrisma();
  const svc = new TenantExportService(asPrisma(fake));
  const orgSvc = new OrgBackupService(asPrisma(fake), {} as never);
  const revokeRows = () => fake.audits.filter((a) => a.action === "tenant_export.link_revoked");
  const downloadRows = () => fake.audits.filter((a) => a.action === "tenant_export.downloaded");

  it("prepares READY TENANT/PATIENT/ORG_* jobs with tokens and a PENDING job without one", async () => {
    dir = await mkdtemp(join(tmpdir(), "w129-exports-"));
    artifactPath = join(dir, "export.txt");
    await writeFile(artifactPath, "# patients.csv\nid\np1\n", "utf8");
    fake.subscriptions.set(tenantId, { status: SubscriptionStatus.ACTIVE });
    fake.subscriptions.set(otherTenant, { status: SubscriptionStatus.ACTIVE });
    fake.users.set("user-owner", { id: "user-owner" });
    const base = {
      tenantId,
      status: "READY",
      progress: 100,
      patientId: null,
      artifactPath,
      expiresAt: new Date(Date.now() + 3600_000),
      rowCounts: { patients: 1, encounters: 0, invoices: 0 },
      requestedBy: "user-owner",
      error: null,
      completedAt: new Date(),
    };
    fake.jobs.push(
      { ...base, id: "job-tenant-revoke", scope: "TENANT", downloadTokenHash: sha256(tenantToken) },
      { ...base, id: "job-patient-revoke", scope: "PATIENT", patientId: "pat-1", downloadTokenHash: sha256(patientToken) },
      { ...base, id: "job-org-revoke", scope: "ORG_FULL", downloadTokenHash: sha256(orgToken) },
      { ...base, id: "job-other-tenant-revoke", tenantId: otherTenant, scope: "TENANT" },
      { ...base, id: "job-pending-revoke", scope: "TENANT", status: "PENDING", downloadTokenHash: null },
    );
  });

  it("a non-owner (RECEPTIONIST or CLINIC_ADMIN) cannot revoke: 403 and the link still works", async () => {
    for (const role of ["RECEPTIONIST", "CLINIC_ADMIN"]) {
      await assert.rejects(
        () => svc.revokeDownloadLink(tenantId, "job-tenant-revoke", staff(role)),
        (e: { getStatus?: () => number; getResponse?: () => unknown }) =>
          e.getStatus?.() === 403 && (e.getResponse?.() as { code?: string })?.code === "EXPORT_OWNER_ONLY",
        `${role} must not revoke`,
      );
    }
    assert.equal(revokeRows().length, 0, "a refused revoke writes no audit row");
    assert.equal(
      (await fake.tenantExportJob.findUnique({ where: { id: "job-tenant-revoke" } }))!.downloadTokenHash,
      sha256(tenantToken),
      "the token hash is untouched after refused revokes",
    );
    const file = await svc.downloadByToken(tenantToken);
    assert.equal(file.body.toString("utf8"), "# patients.csv\nid\np1\n");
  });

  it("unknown id and another tenant's job are 404 (and leave the other tenant's token intact)", async () => {
    await assert.rejects(() => svc.revokeDownloadLink(tenantId, "no-such-job", ownerOf(tenantId)), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
    await assert.rejects(() => svc.revokeDownloadLink(tenantId, "job-other-tenant-revoke", ownerOf(tenantId)), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
    await assert.rejects(() => svc.revokeDownloadLink(otherTenant, "job-other-tenant-revoke", staff("RECEPTIONIST")), (e: { getStatus?: () => number }) => e.getStatus?.() === 403);
    const other = fake.jobs.find((j) => j.id === "job-other-tenant-revoke")!;
    assert.equal(other.tenantId, otherTenant);
    assert.equal(revokeRows().length, 0);
  });

  it("owner revokes a TENANT link: hash cleared, link 404, artifact/status kept, audit row written", async () => {
    const job = fake.jobs.find((j) => j.id === "job-tenant-revoke")!;
    const expiresAt = job.expiresAt as Date;
    const auditsBefore = fake.audits.length;
    const result = await svc.revokeDownloadLink(tenantId, "job-tenant-revoke", ownerOf(tenantId));
    assert.equal(result.id, "job-tenant-revoke");
    assert.equal(result.scope, "TENANT");
    assert.equal(result.status, "READY");
    assert.equal(result.expiresAt, expiresAt.toISOString());
    assert.deepEqual(result.rowCounts, { patients: 1, encounters: 0, invoices: 0 });
    assert.ok(!("downloadTokenHash" in result) && !("downloadToken" in result), "no token material is returned");

    const after = fake.jobs.find((j) => j.id === "job-tenant-revoke")!;
    assert.equal(after.downloadTokenHash, null, "token hash is cleared");
    assert.equal(after.artifactPath, artifactPath, "artifact is left as is");
    assert.equal(after.status, "READY", "status is left as is");
    assert.equal(after.expiresAt, expiresAt, "expiry is left as is");

    assert.equal(fake.audits.length, auditsBefore + 1);
    const audit = revokeRows()[0]!;
    assert.equal(audit.action, "tenant_export.link_revoked");
    assert.equal(audit.resource, "TenantExportJob");
    assert.equal(audit.resourceId, "job-tenant-revoke");
    assert.equal(audit.tenantId, tenantId);
    assert.equal(audit.actorId, "user-owner");
    assert.deepEqual(audit.metadata, { scope: "TENANT" });

    const downloadsBefore = downloadRows().length;
    await assert.rejects(() => svc.downloadByToken(tenantToken), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
    assert.equal(downloadRows().length, downloadsBefore, "a revoked link writes no download audit row");
  });

  it("revoking the same link again is idempotent: same public job, 404 download, no duplicate audit row", async () => {
    const auditsBefore = fake.audits.length;
    const second = await svc.revokeDownloadLink(tenantId, "job-tenant-revoke", ownerOf(tenantId));
    assert.equal(second.id, "job-tenant-revoke");
    assert.equal(second.status, "READY");
    assert.equal(fake.audits.length, auditsBefore, "no duplicate audit row for an already-revoked link");
    await assert.rejects(() => svc.downloadByToken(tenantToken), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
  });

  it("revoking a PATIENT link audits scope + patientId and stops that token too", async () => {
    const result = await svc.revokeDownloadLink(tenantId, "job-patient-revoke", ownerOf(tenantId));
    assert.equal(result.id, "job-patient-revoke");
    assert.equal(result.scope, "PATIENT");
    assert.equal(result.patientId, "pat-1");
    assert.equal(fake.jobs.find((j) => j.id === "job-patient-revoke")!.downloadTokenHash, null);
    const audit = revokeRows().find((a) => a.resourceId === "job-patient-revoke")!;
    assert.equal(audit.actorId, "user-owner");
    assert.deepEqual(audit.metadata, { scope: "PATIENT", patientId: "pat-1" });
    await assert.rejects(() => svc.downloadByToken(patientToken), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
  });

  it("admin ORG_* jobs are outside the SC-05 revoke surface (404) and their token keeps working", async () => {
    await assert.rejects(() => svc.revokeDownloadLink(tenantId, "job-org-revoke", ownerOf(tenantId)), (e: { getStatus?: () => number }) => e.getStatus?.() === 404);
    assert.equal(fake.jobs.find((j) => j.id === "job-org-revoke")!.downloadTokenHash, sha256(orgToken));
    const file = await orgSvc.downloadByToken(orgToken);
    assert.equal(file.artifactPath, artifactPath);
    assert.ok(!revokeRows().some((a) => a.resourceId === "job-org-revoke"));
  });

  it("revoking a job that never had a token (PENDING) is a no-op with no audit row", async () => {
    const auditsBefore = fake.audits.length;
    const result = await svc.revokeDownloadLink(tenantId, "job-pending-revoke", ownerOf(tenantId));
    assert.equal(result.id, "job-pending-revoke");
    assert.equal(result.status, "PENDING");
    assert.equal(fake.audits.length, auditsBefore);
  });

  it("controller POST /exports/:id/revoke delegates with the session tenant, id and user", async () => {
    const calls: unknown[][] = [];
    const stub = { revokeDownloadLink: (...args: unknown[]) => (calls.push(args), { id: "job-tenant-revoke", status: "READY" }) };
    const controller = new ExportsController(stub as never);
    const user = ownerOf(tenantId);
    const res = controller.revokeDownloadLink(user, "job-tenant-revoke");
    assert.deepEqual(res, { id: "job-tenant-revoke", status: "READY" });
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], [tenantId, "job-tenant-revoke", user]);
  });

  after(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });
});
