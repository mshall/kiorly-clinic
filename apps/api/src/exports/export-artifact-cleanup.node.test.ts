/**
 * S22 EX-09 — expiry-driven cleanup of READY export artifacts, without a database.
 *
 * - expired READY jobs (SC-05 TENANT/PATIENT and admin ORG_* scopes share TenantExportJob): file deleted,
 *   artifactPath + downloadTokenHash cleared, one `export.artifact_cleaned` audit row (null actor/system);
 * - unexpired, already-token-dead-but-non-READY, null-expiry and artifact-less rows are untouched;
 * - ENOENT is tolerated (row still cleared + audited), path escapes outside the exports root are skipped;
 * - the scheduler is inert under NODE_ENV=test.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { OrgBackupService } from "../admin/data-explorer/org-backup.service";
import {
  EXPORT_ARTIFACT_CLEANUP_ACTION,
  ExportArtifactCleanupService,
  isWithinExportArtifactsRoot,
  resolveExportArtifactsRoot,
} from "./export-artifact-cleanup.service";
import { ExportArtifactCleanupScheduler } from "./export-artifact-cleanup.scheduler";
import { TenantExportService } from "./tenant-export.service";

type Row = Record<string, any>;

/** Minimal Prisma double with the `where` semantics the cleanup + download code uses. */
function matches(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    const value = row[key];
    if (cond === null) {
      if (value !== null && value !== undefined) return false;
      continue;
    }
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      const c = cond as Row;
      if (Array.isArray(c.in)) {
        if (!c.in.includes(value)) return false;
        continue;
      }
      if ("lt" in c) {
        if (!(value instanceof Date) || !(value < c.lt)) return false;
        continue;
      }
      if ("not" in c) {
        if (c.not === null) {
          if (value === null || value === undefined) return false;
        } else if (value === c.not) return false;
        continue;
      }
    }
    if (value !== cond) return false;
  }
  return true;
}

class FakePrisma {
  jobs: Row[] = [];
  audits: Row[] = [];
  failNextUpdate = false;
  failAudit = false;
  updateDelayMs = 0;
  private seq = 0;

  nextId = () => `job-${++this.seq}`;

  tenantExportJob = {
    findMany: async (args: Row = {}) => {
      // Like Prisma, the cursor is a position in the ordered table independent of the `where` filter
      // (rows cleaned on an earlier page no longer match `where` but still anchor the cursor).
      const sorted = [...this.jobs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      let start = 0;
      if (args.cursor?.id) {
        const idx = sorted.findIndex((r) => r.id === args.cursor.id);
        start = idx === -1 ? sorted.length : idx + (args.skip ?? 0);
      }
      let rows = sorted.slice(start).filter((r) => matches(r, args.where));
      if (typeof args.take === "number") rows = rows.slice(0, args.take);
      return rows.map((r) => ({ ...r }));
    },
    findFirst: async ({ where }: Row) => this.jobs.find((r) => matches(r, where)) ?? null,
    findUnique: async ({ where }: Row) => this.jobs.find((r) => r.id === where.id) ?? null,
    findUniqueOrThrow: async ({ where }: Row) => {
      const job = this.jobs.find((r) => r.id === where.id);
      if (!job) throw new Error("job not found");
      return job;
    },
    update: async ({ where, data }: Row) => {
      if (this.updateDelayMs > 0) await new Promise((r) => setTimeout(r, this.updateDelayMs));
      if (this.failNextUpdate) {
        this.failNextUpdate = false;
        throw new Error("simulated update failure");
      }
      const job = this.jobs.find((r) => r.id === where.id);
      if (!job) throw new Error("job not found");
      Object.assign(job, data);
      return job;
    },
  };

  auditLog = {
    create: async ({ data }: Row) => {
      if (this.failAudit) throw new Error("simulated audit failure");
      this.audits.push(data);
      return data;
    },
  };
}

const asPrisma = (fake: FakePrisma) => fake as unknown as PrismaService;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

describe("EX-09 expired export artifact cleanup", () => {
  let baseDir = "";
  let root = "";
  const NOW = new Date("2026-06-01T12:00:00.000Z");

  before(async () => {
    baseDir = await mkdtemp(join(tmpdir(), "w123-export-cleanup-"));
    root = join(baseDir, "exports");
    await mkdir(root, { recursive: true });
    process.env.EXPORT_ARTIFACTS_ROOT = root;
  });

  after(async () => {
    delete process.env.EXPORT_ARTIFACTS_ROOT;
    if (baseDir) await rm(baseDir, { recursive: true, force: true });
  });

  async function artifact(tenantId: string, name: string, content = "secret export payload"): Promise<string> {
    const dir = join(root, tenantId);
    await mkdir(dir, { recursive: true });
    const p = join(dir, name);
    await writeFile(p, content, "utf8");
    return p;
  }

  function job(over: Row = {}): Row {
    return {
      id: over.id ?? Math.random().toString(36).slice(2),
      tenantId: "tenant-a",
      scope: "TENANT",
      patientId: null,
      status: "READY",
      progress: 100,
      requestedBy: "user-owner",
      downloadTokenHash: "hash-placeholder",
      expiresAt: new Date(NOW.getTime() - 60_000),
      artifactPath: null,
      createdAt: new Date(NOW.getTime() - 3 * 86_400_000),
      completedAt: new Date(NOW.getTime() - 3 * 86_400_000),
      ...over,
    };
  }

  async function exists(p: string): Promise<boolean> {
    try {
      await stat(p);
      return true;
    } catch {
      return false;
    }
  }

  it("deletes an expired READY artifact, clears artifactPath + downloadTokenHash, and writes an audit row", async () => {
    const fake = new FakePrisma();
    const tenantId = "tenant-expired";
    const token = "sc05-download-token";
    const p = await artifact(tenantId, "expired-job.txt", "row-data");
    const j = job({ id: "expired-job", tenantId, scope: "TENANT", artifactPath: p, downloadTokenHash: sha256(token) });
    fake.jobs.push(j);
    const svc = new ExportArtifactCleanupService(asPrisma(fake));

    const result = await svc.run(NOW);

    assert.deepEqual(result, { scanned: 1, cleaned: 1, filesDeleted: 1, missing: 0, skipped: 0, failed: 0, auditFailures: 0 });
    await assert.rejects(() => readFile(p, "utf8"), (e: NodeJS.ErrnoException) => e.code === "ENOENT");
    assert.equal(j.artifactPath, null);
    assert.equal(j.downloadTokenHash, null);
    assert.equal(j.status, "READY", "status is kept as history; a missing artifactPath already kills the link");
    assert.equal(fake.audits.length, 1);
    const audit = fake.audits[0]!;
    assert.equal(audit.action, EXPORT_ARTIFACT_CLEANUP_ACTION);
    assert.equal(audit.action, "export.artifact_cleaned");
    assert.equal(audit.resource, "TenantExportJob");
    assert.equal(audit.resourceId, "expired-job");
    assert.equal(audit.tenantId, tenantId);
    assert.equal(audit.actorId, null, "system cleanup has no user actor; AuditLog.actorId is nullable");
    assert.equal(audit.metadata.scope, "TENANT");
    assert.equal(audit.metadata.actor, "system");
    assert.equal(audit.metadata.file, "deleted");
    assert.equal(audit.metadata.expiresAt, j.expiresAt.toISOString());

    // The SC-05 token download path no longer resolves the job (hash cleared → 404, not a file read).
    const tenantSvc = new TenantExportService(asPrisma(fake));
    await assert.rejects(
      () => tenantSvc.downloadByToken(token),
      (e: { getStatus?: () => number }) => e.getStatus?.() === 404,
    );

    // A second sweep is a no-op: nothing scanned, no new audit.
    const again = await svc.run(NOW);
    assert.equal(again.scanned, 0);
    assert.equal(again.cleaned, 0);
    assert.equal(fake.audits.length, 1);
  });

  it("org-backup getJob does not remint a token for a cleaned READY job and its token download is 404", async () => {
    const fake = new FakePrisma();
    const tenantId = "tenant-org-cleaned";
    const token = "org-cleaned-token";
    const p = await artifact(tenantId, "org-full.zip", "zip-bytes");
    const j = job({ id: "org-cleaned", tenantId, scope: "ORG_FULL", artifactPath: p, downloadTokenHash: sha256(token) });
    fake.jobs.push(j);
    const svc = new ExportArtifactCleanupService(asPrisma(fake));
    const admin = {
      userId: "user-owner",
      tenantId,
      email: "admin@example.test",
      role: "GROUP_ADMIN",
      additionalRoles: [],
      isTenantOwner: true,
    } as unknown as JwtUser;
    const orgSvc = new OrgBackupService(asPrisma(fake), {} as never);

    const result = await svc.run(NOW);
    assert.equal(result.cleaned, 1);
    const cleaned = await orgSvc.getJob(admin, "org-cleaned");
    assert.equal(cleaned.downloadPath, null);
    assert.equal(cleaned.downloadToken, null);
    assert.equal(cleaned.downloadUrl, null);
    assert.equal(j.downloadTokenHash, null, "getJob must not re-mint a hash for a cleaned artifact");
    await assert.rejects(
      () => orgSvc.downloadByToken(token),
      (e: { getStatus?: () => number }) => e.getStatus?.() === 404,
    );
  });

  it("keeps non-expired READY artifacts and ignores expiresAt === now (expiry is strictly before now)", async () => {
    const fake = new FakePrisma();
    const future = await artifact("tenant-keep", "future.txt");
    const boundary = await artifact("tenant-keep", "boundary.txt");
    const futureJob = job({ id: "future", tenantId: "tenant-keep", artifactPath: future, expiresAt: new Date(NOW.getTime() + 1) });
    const boundaryJob = job({ id: "boundary", tenantId: "tenant-keep", artifactPath: boundary, expiresAt: new Date(NOW.getTime()) });
    fake.jobs.push(futureJob, boundaryJob);
    const svc = new ExportArtifactCleanupService(asPrisma(fake));

    const result = await svc.run(NOW);

    assert.equal(result.scanned, 0);
    assert.equal(result.cleaned, 0);
    assert.equal(result.filesDeleted, 0);
    assert.equal(await exists(future), true);
    assert.equal(await exists(boundary), true);
    assert.equal(futureJob.artifactPath, future);
    assert.equal(futureJob.downloadTokenHash, "hash-placeholder");
    assert.equal(boundaryJob.artifactPath, boundary);
    assert.equal(fake.audits.length, 0);
  });

  it("does not touch non-READY jobs, READY jobs without expiresAt, or READY jobs without artifactPath", async () => {
    const fake = new FakePrisma();
    const files: string[] = [];
    const rows: Row[] = [];
    for (const status of ["PENDING", "RUNNING", "FAILED", "CANCELLED"]) {
      const p = await artifact("tenant-status", `${status}.txt`);
      files.push(p);
      rows.push(job({ id: `job-${status}`, tenantId: "tenant-status", status, artifactPath: p, expiresAt: new Date(NOW.getTime() - 3600_000) }));
    }
    const noExpiry = await artifact("tenant-status", "no-expiry.txt");
    files.push(noExpiry);
    rows.push(job({ id: "job-no-expiry", tenantId: "tenant-status", artifactPath: noExpiry, expiresAt: null }));
    rows.push(job({ id: "job-no-artifact", tenantId: "tenant-status", artifactPath: null, expiresAt: new Date(NOW.getTime() - 3600_000) }));
    rows.push(job({ id: "job-org-import", tenantId: "tenant-status", scope: "ORG_IMPORT", artifactPath: null, expiresAt: new Date(NOW.getTime() - 3600_000) }));
    const before = rows.map((r) => ({ artifactPath: r.artifactPath, downloadTokenHash: r.downloadTokenHash }));
    fake.jobs.push(...rows);
    const svc = new ExportArtifactCleanupService(asPrisma(fake));

    const result = await svc.run(NOW);

    assert.equal(result.scanned, 0);
    assert.equal(result.cleaned, 0);
    assert.equal(result.filesDeleted, 0);
    for (const p of files) assert.equal(await exists(p), true, `kept ${p}`);
    rows.forEach((r, i) => {
      assert.equal(r.artifactPath, before[i]!.artifactPath, `row ${r.id} artifactPath untouched`);
      assert.equal(r.downloadTokenHash, before[i]!.downloadTokenHash, `row ${r.id} token hash untouched`);
    });
    assert.equal(fake.audits.length, 0);
  });

  it("cleans expired READY artifacts for every export scope family (SC-05 + org backup)", async () => {
    const fake = new FakePrisma();
    const scopes = ["TENANT", "PATIENT", "ORG_SQL", "ORG_DOCUMENTS", "ORG_FULL"];
    const rows: Row[] = [];
    for (const scope of scopes) {
      const p = await artifact("tenant-scopes", `${scope}.bin`);
      rows.push(job({ id: `job-${scope}`, tenantId: "tenant-scopes", scope, artifactPath: p }));
    }
    fake.jobs.push(...rows);
    const svc = new ExportArtifactCleanupService(asPrisma(fake));

    const result = await svc.run(NOW);

    assert.equal(result.scanned, 5);
    assert.equal(result.cleaned, 5);
    assert.equal(result.filesDeleted, 5);
    for (const r of rows) {
      assert.equal(r.artifactPath, null);
      assert.equal(r.downloadTokenHash, null);
    }
    assert.equal(fake.audits.length, 5);
    assert.deepEqual(fake.audits.map((a) => a.metadata.scope).sort(), [...scopes].sort());
  });

  it("tolerates ENOENT (already-missing artifact): row cleared and audited, counted as missing", async () => {
    const fake = new FakePrisma();
    const tenantId = "tenant-enoent";
    const missingPath = join(root, tenantId, "already-gone.txt");
    const j = job({ id: "job-enoent", tenantId, artifactPath: missingPath, downloadTokenHash: "hash-enoent" });
    fake.jobs.push(j);
    const svc = new ExportArtifactCleanupService(asPrisma(fake));

    const result = await svc.run(NOW);

    assert.deepEqual(result, { scanned: 1, cleaned: 1, filesDeleted: 0, missing: 1, skipped: 0, failed: 0, auditFailures: 0 });
    assert.equal(j.artifactPath, null);
    assert.equal(j.downloadTokenHash, null);
    assert.equal(fake.audits.length, 1);
    assert.equal(fake.audits[0]!.metadata.file, "missing");
    assert.equal(fake.audits[0]!.action, "export.artifact_cleaned");
    assert.equal(fake.audits[0]!.actorId, null);
  });

  it("refuses to delete paths outside the exports root (traversal, sibling-prefix, root itself, symlink escape)", async () => {
    const fake = new FakePrisma();
    const outsideDir = join(baseDir, "outside");
    await mkdir(outsideDir, { recursive: true });
    const outsideFile = join(outsideDir, "outside.txt");
    await writeFile(outsideFile, "do not delete", "utf8");
    const siblingRoot = join(baseDir, "exports-evil");
    await mkdir(siblingRoot, { recursive: true });
    const siblingFile = join(siblingRoot, "evil.txt");
    await writeFile(siblingFile, "do not delete either", "utf8");
    // A directory symlink inside the root that points outside it.
    const linkedTenant = join(root, "tenant-link");
    await symlink(outsideDir, linkedTenant);
    const symlinkEscape = join(linkedTenant, "outside.txt");

    const rows = [
      job({ id: "job-outside", tenantId: "tenant-safe", artifactPath: outsideFile }),
      job({ id: "job-sibling", tenantId: "tenant-safe", artifactPath: siblingFile }),
      job({ id: "job-traversal", tenantId: "tenant-safe", artifactPath: join(root, "tenant-safe", "..", "..", "outside", "outside.txt") }),
      job({ id: "job-root", tenantId: "tenant-safe", artifactPath: root }),
      job({ id: "job-symlink", tenantId: "tenant-safe", artifactPath: symlinkEscape }),
    ];
    fake.jobs.push(...rows);
    const svc = new ExportArtifactCleanupService(asPrisma(fake));

    const result = await svc.run(NOW);

    assert.equal(result.scanned, rows.length);
    assert.equal(result.cleaned, 0);
    assert.equal(result.filesDeleted, 0);
    assert.equal(result.skipped, rows.length);
    assert.equal(result.failed, 0);
    assert.equal(await exists(outsideFile), true, "outside file survives");
    assert.equal(await exists(siblingFile), true, "sibling-prefix file survives");
    assert.equal(await readFile(outsideFile, "utf8"), "do not delete");
    for (const r of rows) assert.notEqual(r.artifactPath, null, `row ${r.id} must stay for manual review`);
    assert.equal(fake.audits.length, 0);

    assert.equal(isWithinExportArtifactsRoot(join(root, "tenant-safe", "ok.txt"), root), true);
    assert.equal(isWithinExportArtifactsRoot(outsideFile, root), false);
    assert.equal(isWithinExportArtifactsRoot(siblingFile, root), false);
    assert.equal(isWithinExportArtifactsRoot(root, root), false);
  });

  it("leaves the row for retry when the DB update fails after unlink, then clears it on the next sweep (ENOENT)", async () => {
    const fake = new FakePrisma();
    const p = await artifact("tenant-retry", "retry.txt");
    const j = job({ id: "job-retry", tenantId: "tenant-retry", artifactPath: p, downloadTokenHash: "hash-retry" });
    fake.jobs.push(j);
    const svc = new ExportArtifactCleanupService(asPrisma(fake));

    fake.failNextUpdate = true;
    const first = await svc.run(NOW);
    assert.equal(first.failed, 1);
    assert.equal(first.cleaned, 0);
    assert.equal(await exists(p), false, "file was already unlinked");
    assert.equal(j.artifactPath, p, "row still references the path for the retry");
    assert.equal(fake.audits.length, 0);

    const second = await svc.run(NOW);
    assert.deepEqual(second, { scanned: 1, cleaned: 1, filesDeleted: 0, missing: 1, skipped: 0, failed: 0, auditFailures: 0 });
    assert.equal(j.artifactPath, null);
    assert.equal(j.downloadTokenHash, null);
    assert.equal(fake.audits.length, 1);
    assert.equal(fake.audits[0]!.metadata.file, "missing");
  });

  it("still clears the DB row when the audit write fails and reports auditFailures", async () => {
    const fake = new FakePrisma();
    const p = await artifact("tenant-audit-fail", "artifact.txt");
    const j = job({ id: "job-audit-fail", tenantId: "tenant-audit-fail", artifactPath: p });
    fake.jobs.push(j);
    fake.failAudit = true;
    const svc = new ExportArtifactCleanupService(asPrisma(fake));

    const result = await svc.run(NOW);

    assert.equal(result.cleaned, 1);
    assert.equal(result.filesDeleted, 1);
    assert.equal(result.auditFailures, 1);
    assert.equal(await exists(p), false);
    assert.equal(j.artifactPath, null);
    assert.equal(fake.audits.length, 0);
  });

  it("handles more than one batch and sort/cursor paging without double-processing rows", async () => {
    const fake = new FakePrisma();
    // 205 expired READY jobs (batch size 200) spread over two tenants, with an unsafe skipped row in the middle.
    const rows: Row[] = [];
    for (let i = 0; i < 205; i++) {
      const tenantId = `tenant-batch-${i % 3}`;
      const p = await artifact(tenantId, `batch-${String(i).padStart(3, "0")}.txt`);
      rows.push(job({ id: `batch-${String(i).padStart(3, "0")}`, tenantId, artifactPath: p }));
    }
    const outside = join(baseDir, "outside", "outside.txt");
    rows.push(job({ id: "batch-999-unsafe", tenantId: "tenant-batch-0", artifactPath: outside }));
    fake.jobs.push(...rows);
    const svc = new ExportArtifactCleanupService(asPrisma(fake));

    const result = await svc.run(NOW);

    assert.equal(result.scanned, 206);
    assert.equal(result.cleaned, 205);
    assert.equal(result.filesDeleted, 205);
    assert.equal(result.skipped, 1);
    assert.equal(fake.audits.length, 205);
    assert.equal(new Set(fake.audits.map((a) => a.resourceId)).size, 205, "one audit per job, no duplicates");
    for (const r of rows.slice(0, 205)) assert.equal(r.artifactPath, null);
    assert.equal(rows[205]!.artifactPath, outside, "unsafe row untouched");
  });

  it("coalesces overlapping runs so each expired job is cleaned and audited once", async () => {
    const fake = new FakePrisma();
    const p = await artifact("tenant-overlap", "overlap.txt");
    const j = job({ id: "job-overlap", tenantId: "tenant-overlap", artifactPath: p });
    fake.jobs.push(j);
    fake.updateDelayMs = 25;
    const svc = new ExportArtifactCleanupService(asPrisma(fake));

    const [a, b] = await Promise.all([svc.run(NOW), svc.run(NOW)]);

    assert.equal(a, b, "second caller shares the in-flight result");
    assert.equal(a.cleaned, 1);
    assert.equal(a.filesDeleted, 1);
    assert.equal(fake.audits.length, 1);
    assert.equal(j.artifactPath, null);
  });

  it("resolves the artifacts root from EXPORT_ARTIFACTS_ROOT (tests) or cwd/.data/exports (default)", () => {
    assert.equal(resolveExportArtifactsRoot(), root);
    delete process.env.EXPORT_ARTIFACTS_ROOT;
    try {
      assert.equal(resolveExportArtifactsRoot(), join(process.cwd(), ".data", "exports"));
    } finally {
      process.env.EXPORT_ARTIFACTS_ROOT = root;
    }
  });
});

describe("EX-09 export artifact cleanup scheduler", () => {
  it("is inert under NODE_ENV=test (no interval/timeout registered) and clears timers on destroy", () => {
    const fakeSvc = { run: async () => ({ scanned: 0, cleaned: 0, filesDeleted: 0, missing: 0, skipped: 0, failed: 0, auditFailures: 0 }) };
    const sched = new ExportArtifactCleanupScheduler(fakeSvc as never);
    const internals = sched as unknown as { timer: unknown; startupTimer: unknown };
    const prev = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "test";
      sched.onModuleInit();
      assert.equal(internals.timer, null);
      assert.equal(internals.startupTimer, null);

      process.env.NODE_ENV = "production";
      sched.onModuleInit();
      assert.notEqual(internals.timer, null);
      assert.notEqual(internals.startupTimer, null);
      sched.onModuleDestroy();
      assert.equal(internals.timer, null);
      assert.equal(internals.startupTimer, null);
    } finally {
      sched.onModuleDestroy();
      if (prev === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prev;
    }
  });

  it("runSafe calls cleanup.run and swallows errors (logs instead of crashing the process)", async () => {
    let calls = 0;
    const ok = {
      run: async () => {
        calls += 1;
        return { scanned: 0, cleaned: 0, filesDeleted: 0, missing: 0, skipped: 0, failed: 0, auditFailures: 0 };
      },
    };
    const sched = new ExportArtifactCleanupScheduler(ok as never);
    await sched.runSafe();
    assert.equal(calls, 1);

    const boom = {
      run: async () => {
        calls += 1;
        throw new Error("simulated cleanup failure");
      },
    };
    const failing = new ExportArtifactCleanupScheduler(boom as never);
    await failing.runSafe(); // must resolve, not reject
    assert.equal(calls, 2);
  });
});
