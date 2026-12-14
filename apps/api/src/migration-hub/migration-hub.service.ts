import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasRole } from "../common/effective-roles";
import { isPlatformSuperAdmin } from "../common/platform-super-admin";
import { PrismaService } from "../prisma/prisma.service";
import { listMhConnectors } from "./connectors/connector-catalog.core";
import { suggestFieldMappings } from "./mapping/field-mapping.core";
import { MIGRATION_HUB_FLAG, MH_JOB_LINK_KINDS, type MhJobLinkKind } from "./migration-hub.constants";
import { canAdvance, validateTransition } from "./orchestration/lifecycle.core";
import { buildPortabilityManifest } from "./portability/export-manifest.core";
import { computeMigrationReadiness, type MigrationReadinessInput } from "./readiness/migration-readiness.core";
import { assertCanMarkCompleted } from "./validation/completeness-gate.core";

const OPERATOR_ROLES: readonly string[] = [
  UserRole.GROUP_ADMIN,
  UserRole.CLINIC_ADMIN,
  UserRole.FINANCE_OFFICER,
  UserRole.SALES_REP,
];

export type CreateMhJobInput = {
  organizationName: string;
  vertical: string;
  sourceKind: string;
  tenantId?: string | null;
  switchProjectId?: string | null;
  scopeJson?: unknown;
  assessmentJson?: unknown;
};

@Injectable()
export class MigrationHubService {
  constructor(private readonly prisma: PrismaService) {}

  requireOperator(user: JwtUser) {
    if (isPlatformSuperAdmin(user)) return;
    if (OPERATOR_ROLES.some((r) => hasRole(user, r as UserRole))) return;
    throw new ForbiddenException("Migration Hub operator role required");
  }

  assertNoPhiSurface(): { patientAccess: false; clinicalAccess: false; acceptsPatientDbUploads: false } {
    return { patientAccess: false, clinicalAccess: false, acceptsPatientDbUploads: false };
  }

  async status(user: JwtUser) {
    this.requireOperator(user);
    const open = await this.prisma.mhMigrationJob.count({
      where: { stage: { notIn: ["COMPLETED", "ARCHIVED", "FAILED", "CANCELLED", "ROLLED_BACK"] } },
    });
    return {
      flag: MIGRATION_HUB_FLAG,
      phiBoundary: this.assertNoPhiSurface(),
      marketplaceIndependent: true,
      counts: { openJobs: open },
    };
  }

  async createJob(user: JwtUser, input: CreateMhJobInput) {
    this.requireOperator(user);
    const organizationName = (input.organizationName || "").trim();
    if (!organizationName) throw new BadRequestException("organization_name_required");
    if (!(input.vertical || "").trim()) throw new BadRequestException("vertical_required");
    if (!(input.sourceKind || "").trim()) throw new BadRequestException("source_kind_required");

    const job = await this.prisma.mhMigrationJob.create({
      data: {
        organizationName,
        vertical: input.vertical.trim(),
        sourceKind: input.sourceKind.trim(),
        tenantId: input.tenantId ?? user.tenantId,
        switchProjectId: input.switchProjectId ?? null,
        stage: "REQUESTED",
        scopeJson: (input.scopeJson as object) ?? {},
        assessmentJson: (input.assessmentJson as object) ?? {},
        marketplaceIndependent: true,
        createdBy: user.userId,
      },
    });

    await this.prisma.mhStageEvent.create({
      data: {
        migrationJobId: job.id,
        fromStage: "REQUESTED",
        toStage: "REQUESTED",
        actorUserId: user.userId,
        note: "job_created",
      },
    });
    await this.audit(user.userId, "CREATE_JOB", "MhMigrationJob", job.id, null, job);

    if (input.switchProjectId) {
      await this.prisma.mhJobLink.create({
        data: {
          migrationJobId: job.id,
          kind: "SWITCH_PROJECT",
          externalId: input.switchProjectId,
          role: "PRIMARY",
        },
      });
    }

    return job;
  }

  async listJobs(user: JwtUser, opts?: { stage?: string; tenantId?: string }) {
    this.requireOperator(user);
    return this.prisma.mhMigrationJob.findMany({
      where: {
        ...(opts?.stage ? { stage: opts.stage } : {}),
        ...(opts?.tenantId ? { tenantId: opts.tenantId } : user.tenantId ? { tenantId: user.tenantId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { links: true },
    });
  }

  async transitionStage(
    user: JwtUser,
    jobId: string,
    toStage: string,
    body?: { note?: string; blockersJson?: unknown },
  ) {
    this.requireOperator(user);
    const job = await this.prisma.mhMigrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException("migration_job_not_found");

    const validated = validateTransition(job.stage, toStage);
    if (!validated.ok) {
      throw new BadRequestException({ code: "INVALID_STAGE_TRANSITION", ...validated });
    }

    if (toStage === "COMPLETED") {
      const gate = assertCanMarkCompleted({
        stage: "COMPLETED",
        criticalClinicalFailures: job.criticalClinicalFailures,
        criticalFinancialFailures: job.criticalFinancialFailures,
        criticalInventoryFailures: job.criticalInventoryFailures,
      });
      if (!gate.canComplete) {
        throw new BadRequestException({ code: "COMPLETENESS_GATE", blockers: gate.blockers });
      }
    }

    const updated = await this.prisma.mhMigrationJob.update({
      where: { id: jobId },
      data: {
        stage: toStage,
        completedAt: toStage === "COMPLETED" || toStage === "ARCHIVED" ? new Date() : job.completedAt,
        authorizedAt:
          toStage === "SOURCE_DISCOVERY" && job.stage === "AUTHORIZATION_PENDING"
            ? job.authorizedAt ?? new Date()
            : job.authorizedAt,
      },
    });

    await this.prisma.mhStageEvent.create({
      data: {
        migrationJobId: jobId,
        fromStage: job.stage,
        toStage,
        actorUserId: user.userId,
        note: body?.note ?? "",
        blockersJson: (body?.blockersJson as object) ?? [],
      },
    });
    await this.audit(user.userId, "TRANSITION_STAGE", "MhMigrationJob", jobId, { stage: job.stage }, { stage: toStage });
    return updated;
  }

  async attestAuthorization(
    user: JwtUser,
    jobId: string,
    body: { lawfulBasis: string; attestationsJson?: unknown; artifactRef?: string },
  ) {
    this.requireOperator(user);
    const job = await this.prisma.mhMigrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException("migration_job_not_found");
    if (!(body.lawfulBasis || "").trim()) throw new BadRequestException("lawful_basis_required");

    const auth = await this.prisma.mhAuthorization.create({
      data: {
        migrationJobId: jobId,
        lawfulBasis: body.lawfulBasis.trim(),
        attestationsJson: (body.attestationsJson as object) ?? {},
        signedBy: user.userId,
        artifactRef: body.artifactRef,
      },
    });

    await this.prisma.mhMigrationJob.update({
      where: { id: jobId },
      data: { authorizedAt: new Date() },
    });

    // Advance along the authorization path when still early in the lifecycle.
    if (job.stage === "REQUESTED" && canAdvance("REQUESTED", "AUTHORIZATION_PENDING")) {
      await this.transitionStage(user, jobId, "AUTHORIZATION_PENDING", { note: "authorization_attested" });
      await this.transitionStage(user, jobId, "SOURCE_DISCOVERY", { note: "authorization_complete" });
    } else if (job.stage === "AUTHORIZATION_PENDING" && canAdvance("AUTHORIZATION_PENDING", "SOURCE_DISCOVERY")) {
      await this.transitionStage(user, jobId, "SOURCE_DISCOVERY", { note: "authorization_complete" });
    }

    await this.audit(user.userId, "ATTEST_AUTHORIZATION", "MhAuthorization", auth.id, null, auth);
    return auth;
  }

  async linkImportJob(
    user: JwtUser,
    jobId: string,
    body: { kind: MhJobLinkKind; externalId: string; role?: string },
  ) {
    this.requireOperator(user);
    if (!MH_JOB_LINK_KINDS.includes(body.kind)) {
      throw new BadRequestException("invalid_link_kind");
    }
    if (!(body.externalId || "").trim()) throw new BadRequestException("external_id_required");
    const job = await this.prisma.mhMigrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException("migration_job_not_found");

    const link = await this.prisma.mhJobLink.create({
      data: {
        migrationJobId: jobId,
        kind: body.kind,
        externalId: body.externalId.trim(),
        role: body.role ?? "PRIMARY",
      },
    });

    if (body.kind === "SWITCH_PROJECT") {
      await this.prisma.mhMigrationJob.update({
        where: { id: jobId },
        data: { switchProjectId: body.externalId.trim() },
      });
    }

    await this.audit(user.userId, "LINK_JOB", "MhJobLink", link.id, null, link);
    return link;
  }

  async dryRunSummary(user: JwtUser, jobId: string) {
    this.requireOperator(user);
    const job = await this.prisma.mhMigrationJob.findUnique({
      where: { id: jobId },
      include: { links: true, authorizations: true },
    });
    if (!job) throw new NotFoundException("migration_job_not_found");
    return {
      jobId: job.id,
      stage: job.stage,
      readinessScore: job.readinessScore,
      criticalFailures: {
        clinical: job.criticalClinicalFailures,
        financial: job.criticalFinancialFailures,
        inventory: job.criticalInventoryFailures,
      },
      links: job.links,
      authorized: !!job.authorizedAt || job.authorizations.length > 0,
      marketplaceIndependent: job.marketplaceIndependent,
      phiBoundary: this.assertNoPhiSurface(),
      note: "Dry-run summary only — no PHI payloads.",
    };
  }

  async reconciliationReport(user: JwtUser, jobId: string, reportJson?: unknown) {
    this.requireOperator(user);
    const job = await this.prisma.mhMigrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException("migration_job_not_found");

    if (reportJson != null) {
      const created = await this.prisma.mhReconciliationReport.create({
        data: {
          migrationJobId: jobId,
          reportJson: reportJson as object,
          status: "DRAFT",
        },
      });
      await this.prisma.mhMigrationJob.update({
        where: { id: jobId },
        data: { reconciliationJson: reportJson as object },
      });
      await this.audit(user.userId, "CREATE_RECONCILIATION", "MhReconciliationReport", created.id, null, created);
      return created;
    }

    const latest = await this.prisma.mhReconciliationReport.findFirst({
      where: { migrationJobId: jobId },
      orderBy: { createdAt: "desc" },
    });
    return latest ?? { migrationJobId: jobId, reportJson: job.reconciliationJson, status: "EMPTY" };
  }

  connectors(vertical?: string, extractionMethod?: string) {
    return listMhConnectors({
      vertical,
      extractionMethod: extractionMethod as never,
    });
  }

  mappingSuggest(body: { sourceFields: string[]; targetFields: string[]; useAiStub?: boolean }) {
    if (!Array.isArray(body.sourceFields) || !Array.isArray(body.targetFields)) {
      throw new BadRequestException("source_and_target_fields_required");
    }
    return suggestFieldMappings(body.sourceFields, body.targetFields, { useAiStub: body.useAiStub });
  }

  readinessScore(input: MigrationReadinessInput) {
    return computeMigrationReadiness(input);
  }

  portabilityManifest(
    user: JwtUser,
    body: {
      format: "JSON" | "CSV_ZIP" | "FHIR_BUNDLE";
      entities: Array<{ entity: string; recordCount: number; checksum?: string }>;
      includeAttachments?: boolean;
    },
  ) {
    this.requireOperator(user);
    const tenantId = user.tenantId;
    if (!tenantId) throw new BadRequestException("tenant_required");
    return buildPortabilityManifest({
      tenantId,
      format: body.format,
      entities: body.entities,
      includeAttachments: body.includeAttachments,
      createdAt: new Date().toISOString(),
    });
  }

  private async audit(
    actorUserId: string,
    action: string,
    entityType: string,
    entityId: string,
    beforeJson: unknown,
    afterJson: unknown,
  ) {
    await this.prisma.mhAuditEvent.create({
      data: {
        actorUserId,
        action,
        entityType,
        entityId,
        beforeJson: beforeJson == null ? undefined : (beforeJson as object),
        afterJson: afterJson == null ? undefined : (afterJson as object),
      },
    });
  }
}
