import { randomUUID } from "node:crypto";
import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PatientAcquisitionChannel, UserRole, type Prisma } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles } from "../common/effective-roles";
import { normalizePhoneToE164 } from "../common/phone-e164";
import { AuditService } from "../audit/audit.service";
import { parseCsv, preview, type ImportReport } from "../import/csv-import.core";
import { registrationProvenance } from "../patient-identity/registration-provenance.contract";
import {
  commitImport,
  dryRunImport,
  parseSyntheticCsv,
  previewImport,
  type ImportPlan,
  type TenantImportState,
  V5_MIGRATION_RECOVERY_FLAG,
} from "./csv-import-preview.core";
import { rowToMigrationPatientDraft } from "./patient-migration-materialize.core";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import { OPS_DEPTH_FLAG } from "./ops-depth-daily-close.service";

const IMPORT_ROLES: readonly string[] = [UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN, UserRole.FINANCE_OFFICER];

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

  previewOpeningBalances(user: JwtUser, csvText: string, existingSourceIds: string[] = []): ImportReport {
    this.assertImportRole(user);
    this.tenantId(user);
    return preview(parseCsv(csvText), new Set(existingSourceIds));
  }

  async previewOpeningBalancesPersisted(user: JwtUser, csvText: string, existingSourceIds: string[] = [], clinicId?: string) {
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

  async dryRunPatients(user: JwtUser, csvText: string, committedFingerprints: string[]): Promise<ImportPlan> {
    this.assertImportRole(user);
    const tenantId = this.tenantId(user);
    const state: TenantImportState = { tenantId, committed: await this.mergedCommittedFingerprints(tenantId, committedFingerprints) };
    return dryRunImport(tenantId, csvText, state);
  }

  async commitPatients(
    user: JwtUser,
    csvText: string,
    committedFingerprints: string[],
    clinicId?: string,
  ): Promise<{ plan: ImportPlan; nextFingerprints: string[]; jobId: string; patientIds: string[] }> {
    this.assertImportRole(user);
    const tenantId = this.tenantId(user);
    const enabled = await this.flags.isEnabled(tenantId, OPS_DEPTH_FLAG);
    const state: TenantImportState = { tenantId, committed: await this.mergedCommittedFingerprints(tenantId, committedFingerprints) };
    try {
      const { plan, next } = commitImport(tenantId, csvText, state, enabled);
      const nextFingerprints = [...next.committed];
      const parsedRows = parseSyntheticCsv(csvText).rows;
      const byFingerprint = new Map(parsedRows.map((r) => [r.fingerprint, r]));
      const tenantCtx = await this.prisma.tenant.findUniqueOrThrow({
        where: { id: tenantId },
        select: { baseCurrency: true, market: { select: { code: true } } },
      });
      const country = (tenantCtx.market?.code ?? "EG") as "EG";
      const { job, patientIds } = await this.prisma.$transaction(async (tx) => {
        let mrnSeq = await this.nextMrnNumber(tx, tenantId);
        const patientIds: string[] = [];
        for (const planned of plan.rows.filter((r) => r.action === "WOULD_CREATE")) {
          const row = byFingerprint.get(planned.fingerprint);
          if (!row) continue;
          const normalized =
            normalizePhoneToE164(row.cells.phone ?? row.cells.mobile ?? "", country) ?? (row.cells.phone ?? row.cells.mobile ?? "").trim();
          const draft = rowToMigrationPatientDraft(row, normalized);
          if ("reject" in draft) continue;
          const patientId = randomUUID();
          await tx.patient.create({
            data: {
              ...registrationProvenance("BULK_IMPORT"),
              id: patientId,
              tenantId,
              mrn: `MRN-${String(mrnSeq++).padStart(5, "0")}`,
              firstNameEn: draft.firstNameEn,
              lastNameEn: draft.lastNameEn,
              firstNameAr: draft.firstNameAr,
              lastNameAr: draft.lastNameAr,
              phone: draft.phone,
              nationalId: draft.nationalId,
              email: draft.email,
              gender: draft.gender,
              acquisitionChannel: PatientAcquisitionChannel.IMPORT,
              homeBranchId: clinicId ?? null,
            },
          });
          await tx.opsMigrationPatient.create({
            data: { tenantId, fingerprint: planned.fingerprint, patientId },
          });
          patientIds.push(patientId);
        }
        const job = await tx.opsMigrationJob.create({
          data: {
            tenantId,
            clinicId,
            kind: "PATIENTS",
            status: "COMMITTED",
            rowCount: plan.rowsRead,
            acceptedCount: patientIds.length,
            rejectedCount: plan.rejected,
            duplicateCount: plan.skippedExisting + plan.skippedInFile,
            totalSourceMinor: plan.totalOpeningBalanceMinor,
            totalImportedMinor: plan.totalOpeningBalanceMinor,
            currency: tenantCtx.baseCurrency,
            committedIds: nextFingerprints,
            report: { ...plan, materializedPatientIds: patientIds } as object,
            createdBy: user.userId,
            completedAt: new Date(),
          },
        });
        if (patientIds.length) {
          await tx.opsMigrationPatient.updateMany({
            where: { tenantId, patientId: { in: patientIds } },
            data: { jobId: job.id },
          });
        }
        return { job, patientIds };
      });
      await this.audit.recordEvent({
        tenantId,
        actorId: user.userId,
        clinicId: clinicId ?? null,
        action: "OPS_MIGRATION_COMMIT",
        resource: "OpsMigrationJob",
        resourceId: job.id,
        metadata: { kind: "PATIENTS", accepted: patientIds.length, materialized: patientIds.length },
      });
      return { plan, nextFingerprints, jobId: job.id, patientIds };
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

  private async mergedCommittedFingerprints(tenantId: string, fromClient: readonly string[]): Promise<Set<string>> {
    const persisted = await this.prisma.opsMigrationPatient.findMany({
      where: { tenantId },
      select: { fingerprint: true },
    });
    return new Set([...fromClient, ...persisted.map((p) => p.fingerprint)]);
  }

  private async nextMrnNumber(db: Pick<PrismaService, "patient">, tenantId: string): Promise<number> {
    const rows = await db.patient.findMany({
      where: { tenantId, mrn: { startsWith: "MRN-" } },
      select: { mrn: true },
    });
    let n = 10000;
    for (const r of rows) {
      const m = /^MRN-(\d+)$/.exec(r.mrn);
      if (m) n = Math.max(n, Number.parseInt(m[1]));
    }
    return n + 1;
  }
}
