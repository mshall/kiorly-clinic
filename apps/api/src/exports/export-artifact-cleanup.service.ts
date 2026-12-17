import { Injectable, Logger } from "@nestjs/common";
import { realpath, unlink } from "fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve } from "path";
import { PrismaService } from "../prisma/prisma.service";

/**
 * S22 EX-09 — READY export artifacts (SC-05 tenant/patient exports and admin org backups share
 * `TenantExportJob`) used to stay on local disk forever: expiry only refused token downloads.
 * This service deletes expired READY artifacts and clears the DB reference so the token link is dead.
 *
 * The artifacts live under `<cwd>/.data/exports/<tenantId>/<jobId>.<ext>` (see TenantExportService and
 * OrgBackupService). `EXPORT_ARTIFACTS_ROOT` overrides that directory (used to isolate tests).
 */
const EXPORT_BATCH_SIZE = 200;

export const EXPORT_ARTIFACT_CLEANUP_ACTION = "export.artifact_cleaned";

export type ExportArtifactCleanupResult = {
  /** READY jobs with an artifactPath and expiresAt < now that were examined. */
  scanned: number;
  /** Rows whose artifact reference was cleared (file deleted or already missing). */
  cleaned: number;
  /** Artifact files actually unlinked. */
  filesDeleted: number;
  /** Artifacts already gone from disk (ENOENT) — tolerated, row still cleared and audited. */
  missing: number;
  /** Rows skipped because artifactPath escaped the exports root (no file or DB change). */
  skipped: number;
  /** Rows left for retry because unlink or the DB update failed. */
  failed: number;
  /** Rows cleaned but whose audit event could not be written. */
  auditFailures: number;
};

function emptyResult(): ExportArtifactCleanupResult {
  return { scanned: 0, cleaned: 0, filesDeleted: 0, missing: 0, skipped: 0, failed: 0, auditFailures: 0 };
}

export function resolveExportArtifactsRoot(): string {
  const configured = process.env.EXPORT_ARTIFACTS_ROOT?.trim();
  return resolve(configured || join(process.cwd(), ".data", "exports"));
}

/** True only when `artifactPath` resolves strictly inside `root` (no `..`, no sibling prefix, not root itself). */
export function isWithinExportArtifactsRoot(artifactPath: string, root: string): boolean {
  const rel = relative(resolve(root), resolve(artifactPath));
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}

/**
 * Lexical containment plus a realpath check of the parent directory so a symlinked directory inside the
 * exports root cannot redirect the unlink outside it. A missing parent means the file cannot exist; the
 * lexical check is then sufficient (the row is still cleared and audited).
 */
async function isSafeArtifactPath(artifactPath: string, root: string): Promise<boolean> {
  if (!isWithinExportArtifactsRoot(artifactPath, root)) return false;
  const realRoot = await realpath(root).catch(() => root);
  const parent = await realpath(dirname(resolve(artifactPath))).catch(() => null);
  if (parent === null) return true;
  return isWithinExportArtifactsRoot(join(parent, basename(artifactPath)), realRoot);
}

async function unlinkIfExists(artifactPath: string): Promise<"deleted" | "missing"> {
  try {
    await unlink(artifactPath);
    return "deleted";
  } catch (e) {
    if ((e as NodeJS.ErrnoException | undefined)?.code === "ENOENT") return "missing";
    throw e;
  }
}

type ExpiredArtifactJob = {
  id: string;
  tenantId: string;
  scope: string;
  artifactPath: string | null;
  expiresAt: Date | null;
};

@Injectable()
export class ExportArtifactCleanupService {
  private readonly log = new Logger(ExportArtifactCleanupService.name);
  private inFlight: Promise<ExportArtifactCleanupResult> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** Alias used by the scheduler. */
  async run(now: Date = new Date()): Promise<ExportArtifactCleanupResult> {
    return this.cleanupExpired(now);
  }

  /**
   * Deletes READY export artifacts whose `expiresAt` is in the past (strictly before `now`), clears
   * `artifactPath` + `downloadTokenHash` on the job and writes one audit row per cleaned job.
   * Non-READY rows, unexpired rows, rows without an artifactPath and rows without expiresAt are untouched.
   * Overlapping calls in the same process share the in-flight run.
   */
  async cleanupExpired(now: Date = new Date()): Promise<ExportArtifactCleanupResult> {
    if (this.inFlight) return this.inFlight;
    if (Number.isNaN(now.getTime())) throw new Error("ExportArtifactCleanupService: invalid 'now'");
    const run = this.execute(now);
    this.inFlight = run;
    try {
      return await run;
    } finally {
      if (this.inFlight === run) this.inFlight = null;
    }
  }

  private async execute(now: Date): Promise<ExportArtifactCleanupResult> {
    const result = emptyResult();
    const root = resolveExportArtifactsRoot();
    // SQL `expiresAt < now` never matches NULL, so rows without an expiry are never cleaned.
    // ORG_IMPORT rows are READY without an artifactPath, so `artifactPath not null` excludes them.
    const where = {
      status: "READY",
      expiresAt: { lt: now },
      artifactPath: { not: null },
    };
    const seen = new Set<string>();
    let cursor: string | undefined;
    for (;;) {
      const batch: ExpiredArtifactJob[] = await this.prisma.tenantExportJob.findMany({
        where,
        orderBy: { id: "asc" },
        take: EXPORT_BATCH_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, tenantId: true, scope: true, artifactPath: true, expiresAt: true },
      });
      // Defensive against a double that ignores cursor/take: never process a row twice, never loop forever.
      const fresh = batch.filter((job) => !seen.has(job.id));
      if (fresh.length === 0) break;
      for (const job of fresh) {
        seen.add(job.id);
        result.scanned += 1;
        await this.cleanupJob(job, root, result);
      }
      if (batch.length < EXPORT_BATCH_SIZE) break;
      cursor = batch[batch.length - 1]!.id;
    }
    if (result.cleaned > 0 || result.failed > 0 || result.skipped > 0) {
      this.log.log(
        `Export artifact cleanup: scanned=${result.scanned} cleaned=${result.cleaned} deleted=${result.filesDeleted} ` +
          `missing=${result.missing} skipped=${result.skipped} failed=${result.failed}`,
      );
    }
    return result;
  }

  private async cleanupJob(job: ExpiredArtifactJob, root: string, result: ExportArtifactCleanupResult): Promise<void> {
    const artifactPath = job.artifactPath;
    if (!artifactPath) return;
    if (!(await isSafeArtifactPath(artifactPath, root))) {
      result.skipped += 1;
      this.log.warn(`Skipped expired export artifact outside the exports root for job ${job.id}`);
      return;
    }
    let outcome: "deleted" | "missing";
    try {
      outcome = await unlinkIfExists(resolve(artifactPath));
    } catch (e) {
      result.failed += 1;
      this.log.warn(`Failed to delete expired export artifact for job ${job.id}: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }
    try {
      // Clear the token hash too: the DB no longer points at any artifact, so the link is dead even before
      // the expiry check runs. Status stays READY (history); downloads require artifactPath.
      await this.prisma.tenantExportJob.update({
        where: { id: job.id },
        data: { artifactPath: null, downloadTokenHash: null },
      });
    } catch (e) {
      result.failed += 1;
      this.log.warn(
        `Deleted expired export artifact for job ${job.id} but failed to clear its DB reference (will retry): ` +
          `${e instanceof Error ? e.message : String(e)}`,
      );
      return;
    }
    result.cleaned += 1;
    if (outcome === "deleted") result.filesDeleted += 1;
    else result.missing += 1;
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId: job.tenantId,
          actorId: null,
          action: EXPORT_ARTIFACT_CLEANUP_ACTION,
          resource: "TenantExportJob",
          resourceId: job.id,
          metadata: {
            scope: job.scope,
            expiresAt: job.expiresAt?.toISOString() ?? null,
            actor: "system",
            file: outcome,
          },
        },
      });
    } catch (e) {
      result.auditFailures += 1;
      this.log.warn(
        `Cleared expired export artifact for job ${job.id} but failed to write its audit event: ` +
          `${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
}
