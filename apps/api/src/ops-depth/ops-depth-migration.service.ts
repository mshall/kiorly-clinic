import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles } from "../common/effective-roles";
import { AuditService } from "../audit/audit.service";
import { parseCsv, preview, type ImportReport } from "../import/csv-import.core";
import {
  commitImport,
  dryRunImport,
  previewImport,
  type ImportPlan,
  type TenantImportState,
  V5_MIGRATION_RECOVERY_FLAG,
} from "./csv-import-preview.core";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import { OPS_DEPTH_FLAG } from "./ops-depth-daily-close.service";

const IMPORT_ROLES: readonly string[] = [UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN, UserRole.FINANCE_OFFICER];

/**
 * Migration Center: preview/dry-run readable while flag OFF; commit + durable job require ON.
 */
@Injectable()
export class OpsDepthMigrationService {
  constructor(
    private readonly flags: FeatureFlagsService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private tenantId(user: JwtUser): string {
    if (!user.tenantId) throw new ForbiddenException("Tenant required");
    return user.tenantId;
  }

  private assertImportRole(user: JwtUser) {
    if (!effectiveRoles(user).some((r) => IMPORT_ROLES.includes(r as UserRole))) {
      throw new ForbiddenException("Import role required");
    }
  }

  /** Opening-balance style CSV: sourceId,name,amountMinor — V6-001…004 integrity. */
  previewOpeningBalances(user: JwtUser, csvText: string, existingSourceIds: string[] = []): ImportReport {
    this.assertImportRole(user);
    this.tenantId(user);
    return preview(parseCsv(csvText), new Set(existingSourceIds));
  }

  async previewOpeningBalancesPersisted(
    user: JwtUser,
    csvText: string,
    existingSourceIds: string[] = [],
    clinicId?: string,
  ) {
    this.assertImportRole(user);
    const tenantId = this.tenantId(user);
    const report = preview(parseCsv(csvText), new Set(existingSourceIds));
    const job = await this.prisma.opsMigrationJob.create({
      data: {
        tenantId,
        clinicId,
        kind: "OPENING_BALANCES",
        status: "PREVIEWED",
        rowCount: report.accepted.length + report.invalid.length + report.duplicates.length,
        acceptedCount: report.accepted.length,
        rejectedCount: report.invalid.length,
        duplicateCount: report.duplicates.length,
        totalSourceMinor: report.totalMinor,
        totalImportedMinor: 0,
        committedIds: existingSourceIds,
        report: report as object,
        createdBy: user.userId,
      },
    });
    return { jobId: job.id, report };
  }

  previewPatients(user: JwtUser, csvText: string): ImportPlan {
    this.assertImportRole(user);
    return previewImport(this.tenantId(user), csvText);
  }

  dryRunPatients(user: JwtUser, csvText: string, committedFingerprints: string[]): ImportPlan {
    this.assertImportRole(user);
    const tenantId = this.tenantId(user);
    const state: TenantImportState = { tenantId, committed: new Set(committedFingerprints) };
    return dryRunImport(tenantId, csvText, state);
  }

  async commitPatients(
    user: JwtUser,
    csvText: string,
    committedFingerprints: string[],
    clinicId?: string,
  ): Promise<{ plan: ImportPlan; nextFingerprints: string[]; jobId: string }> {
    this.assertImportRole(user);
    const tenantId = this.tenantId(user);
    const enabled = await this.flags.isEnabled(tenantId, OPS_DEPTH_FLAG);
    const state: TenantImportState = { tenantId, committed: new Set(committedFingerprints) };
    try {
      const { plan, next } = commitImport(tenantId, csvText, state, enabled);
      const nextFingerprints = [...next.committed];
      const job = await this.prisma.opsMigrationJob.create({
        data: {
          tenantId,
          clinicId,
          kind: "PATIENTS",
          status: "COMMITTED",
          rowCount: plan.rowsRead,
          acceptedCount: plan.wouldCreate,
          rejectedCount: plan.rejected,
          duplicateCount: plan.skippedExisting + plan.skippedInFile,
          totalSourceMinor: 0,
          totalImportedMinor: 0,
          committedIds: nextFingerprints,
          report: plan as object,
          createdBy: user.userId,
          completedAt: new Date(),
        },
      });
      await this.audit.recordEvent({
        tenantId,
        actorId: user.userId,
        clinicId: clinicId ?? null,
        action: "OPS_MIGRATION_COMMIT",
        resource: "OpsMigrationJob",
        resourceId: job.id,
        metadata: { kind: "PATIENTS", accepted: plan.wouldCreate },
      });
      return { plan, nextFingerprints, jobId: job.id };
    } catch (e) {
      const err = e as Error & { code?: string; key?: string };
      if (err.code === "FEATURE_DISABLED") {
        throw new ForbiddenException({ code: "FEATURE_DISABLED", flag: err.key ?? V5_MIGRATION_RECOVERY_FLAG });
      }
      throw e;
    }
  }

  async listJobs(user: JwtUser) {
    this.assertImportRole(user);
    const tenantId = this.tenantId(user);
    const items = await this.prisma.opsMigrationJob.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        kind: true,
        status: true,
        rowCount: true,
        acceptedCount: true,
        rejectedCount: true,
        duplicateCount: true,
        totalSourceMinor: true,
        totalImportedMinor: true,
        currency: true,
        createdAt: true,
        completedAt: true,
        rolledBackAt: true,
      },
    });
    return { items };
  }

  /**
   * Rollback marks the job rolled back and does not delete later business activity.
   * Fingerprint commit jobs only clear their own committedIds from the job row.
   */
  async rollbackJob(user: JwtUser, jobId: string) {
    this.assertImportRole(user);
    const tenantId = this.tenantId(user);
    const enabled = await this.flags.isEnabled(tenantId, OPS_DEPTH_FLAG);
    if (!enabled) throw new ForbiddenException({ code: "FEATURE_DISABLED", flag: OPS_DEPTH_FLAG });
    const job = await this.prisma.opsMigrationJob.findFirst({ where: { id: jobId, tenantId } });
    if (!job) throw new NotFoundException("Import job not found");
    if (job.rolledBackAt) return job;
    const updated = await this.prisma.opsMigrationJob.update({
      where: { id: jobId },
      data: { status: "ROLLED_BACK", rolledBackAt: new Date(), committedIds: [] },
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: user.userId,
      clinicId: job.clinicId,
      action: "OPS_MIGRATION_ROLLBACK",
      resource: "OpsMigrationJob",
      resourceId: jobId,
    });
    return updated;
  }
}
