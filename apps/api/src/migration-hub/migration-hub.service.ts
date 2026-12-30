/**
 * TEMPORARY_FACADE (ADR-211): Clinic Nest soft-links ImportJob / OpsMigrationJob / BgSwitchProject.
 * Durable orchestration owner is mshall/kiorly-migration-hub (`migration.hub.enabled`).
 * Fail-closed: do not add new orchestration engines here — expand Hub after cutover.
 */
import { randomUUID } from "node:crypto";
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasRole } from "../common/effective-roles";
import { isPlatformSuperAdmin } from "../common/platform-super-admin";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import { listMhConnectors } from "./connectors/connector-catalog.core";
import { stampFacadeOwnership } from "./facade-ownership.core";
import {
  createHubJobIdempotent,
  MIGRATION_HUB_JOB_CLIENT,
  type HubJobApi,
  type HubJobMetadata,
} from "./hub-client/hub-job-client";
import { MIGRATION_HUB_JOB_REF_STORE, type HubJobRefStore } from "./hub-client/hub-job-ref.store";
import { suggestFieldMappings } from "./mapping/field-mapping.core";
import {
  MH_DURABLE_OWNER_REPO,
  MH_FACADE_ROLE,
  MIGRATION_HUB_DELEGATE_FLAG,
  MIGRATION_HUB_FLAG,
  MIGRATION_HUB_PLATFORM_FLAG,
  MH_JOB_LINK_KINDS,
  type MhJobLinkKind,
} from "./migration-hub.constants";
import { canAdvance, validateTransition } from "./orchestration/lifecycle.core";
import { buildPortabilityManifest } from "./portability/export-manifest.core";
import { computeMigrationReadiness, type MigrationReadinessInput } from "./readiness/migration-readiness.core";
import { assertMhJobAccess, resolveMhJobTenantId } from "./security/job-access.core";
import { assertCanMarkCompleted } from "./validation/completeness-gate.core";

/** Platform ops + migration specialists. Tenant clinic/finance admins are NOT global operators. */
const OPERATOR_ROLES: readonly string[] = [UserRole.SALES_REP, UserRole.GROUP_ADMIN];

export type CreateMhJobInput = {
  organizationName: string;
  vertical: string;
  sourceKind: string;
  tenantId?: string | null;
  switchProjectId?: string | null;
  scopeJson?: unknown;
  assessmentJson?: unknown;
};

/** Hub `metadata` from the Clinic job fields. Free-form `scopeJson` / `assessmentJson` never leave Clinic (no-PHI rule). */
function hubJobMetadata(organizationName: string, input: CreateMhJobInput): HubJobMetadata {
  return { organizationName: organizationName.trim(), vertical: input.vertical.trim(), sourceKind: input.sourceKind.trim() };
}

@Injectable()
export class MigrationHubService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly flags?: FeatureFlagsService,
    @Optional() @Inject(MIGRATION_HUB_JOB_CLIENT) private readonly hubClient?: HubJobApi | null,
    @Optional() @Inject(MIGRATION_HUB_JOB_REF_STORE) private readonly hubJobRefs?: HubJobRefStore | null,
  ) {}

  /**
   * Default OFF: no flag service (unit-built) or a non-effective flag (including the not-yet-registered key, which the
   * real FeatureFlagsService evaluates as `effective: false` without a DB read) keeps the legacy Clinic path.
   */
  private async delegateOn(user: JwtUser): Promise<boolean> {
    if (!this.flags) return false;
    return (await this.flags.evaluate(user.tenantId ?? null, MIGRATION_HUB_DELEGATE_FLAG)).effective;
  }

  requireOperator(user: JwtUser) {
    if (isPlatformSuperAdmin(user)) return;
    if (OPERATOR_ROLES.some((r) => hasRole(user, r as UserRole))) return;
    throw new ForbiddenException("Migration Hub operator role required");
  }

  assertNoPhiSurface(): { patientAccess: false; clinicalAccess: false; acceptsPatientDbUploads: false } {
    return { patientAccess: false, clinicalAccess: false, acceptsPatientDbUploads: false };
  }

  private accessSubject(user: JwtUser) {
    return {
      userId: user.userId,
      tenantId: user.tenantId,
      isPlatformSuperAdmin: isPlatformSuperAdmin(user),
    };
  }

  private async requireJob(user: JwtUser, jobId: string) {
    const job = await this.prisma.mhMigrationJob.findUnique({
      where: { id: jobId },
      include: { authorizations: true, reconciliationReports: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    if (!job) throw new NotFoundException("migration_job_not_found");
    const access = assertMhJobAccess(this.accessSubject(user), job);
    if (!access.ok) throw new NotFoundException("migration_job_not_found");
    return job;
  }

  async status(user: JwtUser) {
    this.requireOperator(user);
    const subject = this.accessSubject(user);
    const where = subject.isPlatformSuperAdmin
      ? { stage: { notIn: ["COMPLETED", "ARCHIVED", "FAILED", "CANCELLED", "ROLLED_BACK"] } }
      : subject.tenantId
        ? {
            tenantId: subject.tenantId,
            stage: { notIn: ["COMPLETED", "ARCHIVED", "FAILED", "CANCELLED", "ROLLED_BACK"] },
          }
        : {
            createdBy: user.userId,
            stage: { notIn: ["COMPLETED", "ARCHIVED", "FAILED", "CANCELLED", "ROLLED_BACK"] },
          };
    const open = await this.prisma.mhMigrationJob.count({ where });
    return {
      flag: MIGRATION_HUB_FLAG,
      platformFlag: MIGRATION_HUB_PLATFORM_FLAG,
      ownership: {
        durableOwnerRepo: MH_DURABLE_OWNER_REPO,
        clinicRole: MH_FACADE_ROLE,
        adr: "ADR-211" as const,
      },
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

    const tenant = resolveMhJobTenantId({
      isPlatformSuperAdmin: isPlatformSuperAdmin(user),
      jwtTenantId: user.tenantId,
      requestedTenantId: input.tenantId,
    });
    if (tenant.rejectedOverride) {
      throw new ForbiddenException("tenant_override_forbidden");
    }

    if (input.switchProjectId) {
      await this.assertSwitchProjectLinkable(user, input.switchProjectId);
    }

    if (await this.delegateOn(user)) {
      return this.createJobViaHub(user, {
        tenantId: tenant.tenantId,
        switchProjectId: input.switchProjectId?.trim() || null,
        metadata: hubJobMetadata(organizationName, input),
      });
    }

    const assessmentJson = stampFacadeOwnership(input.assessmentJson ?? {});

    const job = await this.prisma.mhMigrationJob.create({
      data: {
        organizationName,
        vertical: input.vertical.trim(),
        sourceKind: input.sourceKind.trim(),
        tenantId: tenant.tenantId,
        switchProjectId: input.switchProjectId ?? null,
        stage: "REQUESTED",
        scopeJson: (input.scopeJson as object) ?? {},
        assessmentJson: assessmentJson as object,
        marketplaceIndependent: true,
        reconciliationStatus: "NONE",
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

  /**
   * Hub handover step 2 (Q-332): the Hub creates and owns the job. The Clinic job id is minted once and is the
   * Idempotency-Key; the reference row is written PENDING before the call so a lost response is re-read by that key,
   * never re-minted. A final Hub refusal marks the reference REJECTED and is audited by code only (no request content).
   * Zero Clinic job-domain writes: the only Clinic write on this path is the ADR-025 audit helper.
   */
  private async createJobViaHub(
    user: JwtUser,
    input: { tenantId: string | null; switchProjectId: string | null; metadata: HubJobMetadata },
  ) {
    const hub = this.hubClient;
    if (!hub) throw new ServiceUnavailableException({ code: "MIGRATION_HUB_NOT_CONFIGURED" });
    const refStore = this.hubJobRefs;
    if (!refStore) throw new ServiceUnavailableException({ code: "MIGRATION_HUB_JOB_REF_STORE_NOT_CONFIGURED" });

    const clinicJobId = `mhc_${randomUUID()}`;
    await refStore.createPending({ clinicJobId, tenantId: input.tenantId, createdBy: user.userId });

    const outcome = await createHubJobIdempotent(
      hub,
      {
        projectId: input.switchProjectId ?? clinicJobId,
        residencyCell: hub.residencyCell,
        requestedTenantId: input.tenantId,
        metadata: input.metadata,
      },
      clinicJobId,
    );
    if (!outcome.ok && outcome.reason === "unavailable") {
      throw new ServiceUnavailableException({ code: "MIGRATION_HUB_UNAVAILABLE", clinicJobId });
    }
    if (!outcome.ok) {
      await refStore.markRejected(clinicJobId);
      await this.audit(user.userId, "DELEGATE_CREATE_JOB_REFUSED", "MhHubJobRef", clinicJobId, null, {
        reason: outcome.reason,
        hubStatus: outcome.status,
        hubCode: outcome.code,
      });
      const refusal = { clinicJobId, hubStatus: outcome.status, hubCode: outcome.code };
      if (outcome.reason === "idempotency_key_reused") {
        throw new ConflictException({ code: "MIGRATION_HUB_IDEMPOTENCY_KEY_REUSED", ...refusal });
      }
      if (outcome.reason === "duplicate_job_mismatch") {
        throw new ConflictException({ code: "MIGRATION_HUB_DUPLICATE_JOB_MISMATCH", ...refusal });
      }
      if (outcome.reason === "invalid_request") {
        throw new BadGatewayException({ code: "MIGRATION_HUB_REQUEST_INVALID", ...refusal });
      }
      throw new BadGatewayException({ code: "MIGRATION_HUB_REJECTED", ...refusal });
    }

    await refStore.link(clinicJobId, outcome.hubJobId);
    await this.audit(user.userId, "DELEGATE_CREATE_JOB", "MhHubJobRef", clinicJobId, null, {
      hubJobId: outcome.hubJobId,
      replayed: outcome.replayed,
    });
    return {
      delegated: true as const,
      clinicJobId,
      hubJobId: outcome.hubJobId,
      stage: "REQUESTED" as const,
      owner: MH_DURABLE_OWNER_REPO,
    };
  }

  /**
   * Q-332 IR finding 4 (PENDING recovery/reaper): a delegated create writes the ref PENDING before calling the Hub; after a 503 (ambiguous
   * POST) the row stays PENDING with no Hub job id. This bounded, idempotent maintenance path marks PENDING refs older than the window as
   * REJECTED so a later retry with a fresh Clinic job id is not blocked by an orphaned PENDING row. Platform super-admin only; no HTTP
   * route is added here (a future scheduler/operator calls it). Only PENDING rows move; LINKED/REJECTED rows are untouched.
   */
  async reapStalePendingRefs(user: JwtUser, opts: { olderThanMs?: number; limit?: number } = {}): Promise<{ reaped: number }> {
    this.requireOperator(user);
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException("platform_super_admin_required");
    const refStore = this.hubJobRefs;
    if (!refStore) throw new ServiceUnavailableException({ code: "MIGRATION_HUB_JOB_REF_STORE_NOT_CONFIGURED" });
    const olderThanMs = opts.olderThanMs ?? 24 * 60 * 60 * 1000;
    if (!Number.isFinite(olderThanMs) || olderThanMs < 60_000) throw new BadRequestException({ code: "MIGRATION_HUB_REAP_WINDOW_INVALID" });
    const limit = opts.limit ?? 100;
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new BadRequestException({ code: "MIGRATION_HUB_REAP_LIMIT_INVALID" });
    const reaped = await refStore.reapStalePending(new Date(Date.now() - olderThanMs), limit);
    await this.audit(user.userId, "DELEGATE_REAP_STALE_PENDING", "MhHubJobRef", "stale-pending", null, { reaped, olderThanMs, limit });
    return { reaped };
  }

  async listJobs(user: JwtUser, opts?: { stage?: string; tenantId?: string }) {
    this.requireOperator(user);
    const subject = this.accessSubject(user);
    if (opts?.tenantId && !subject.isPlatformSuperAdmin) {
      throw new ForbiddenException("tenant_filter_forbidden");
    }

    const where: Record<string, unknown> = {};
    if (opts?.stage) where.stage = opts.stage;
    if (subject.isPlatformSuperAdmin) {
      if (opts?.tenantId) where.tenantId = opts.tenantId;
    } else if (subject.tenantId) {
      where.tenantId = subject.tenantId;
    } else {
      where.createdBy = user.userId;
    }

    return this.prisma.mhMigrationJob.findMany({
      where,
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
    const job = await this.requireJob(user, jobId);

    const validated = validateTransition(job.stage, toStage);
    if (!validated.ok) {
      throw new BadRequestException({ code: "INVALID_STAGE_TRANSITION", ...validated });
    }

    // SEC-02: never stamp authorizedAt from a stage transition; require MhAuthorization.
    if (toStage === "SOURCE_DISCOVERY" || (job.stage === "PAUSED" && this.requiresAuthorization(toStage))) {
      const authCount = job.authorizations?.length ?? 0;
      if (!job.authorizedAt || authCount === 0) {
        throw new BadRequestException({
          code: "AUTHORIZATION_REQUIRED",
          message: "Verified MhAuthorization record required before source discovery",
        });
      }
    }

    if (toStage === "COMPLETED") {
      const verified =
        job.reconciliationStatus === "VERIFIED" ||
        (job.reconciliationReports ?? []).some((r) => r.status === "VERIFIED");
      const gate = assertCanMarkCompleted({
        stage: "COMPLETED",
        criticalClinicalFailures: job.criticalClinicalFailures,
        criticalFinancialFailures: job.criticalFinancialFailures,
        criticalInventoryFailures: job.criticalInventoryFailures,
        validationEvidencePresent: !!job.validationEvidenceAt,
        reconciliationVerified: verified,
        authorizationRecordPresent: (job.authorizations?.length ?? 0) > 0 && !!job.authorizedAt,
        providerAccepted: !!job.providerAcceptedAt,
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
        // Do NOT mutate authorizedAt here.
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

  private requiresAuthorization(toStage: string): boolean {
    const postAuth = new Set([
      "SOURCE_DISCOVERY",
      "COMPATIBILITY_ASSESSMENT",
      "SCOPE_DEFINED",
      "EXTRACTION_PLANNING",
      "CUSTOMER_APPROVED",
      "SOURCE_EXTRACTION",
      "SECURE_STAGING",
      "DATA_PROFILING",
      "SCHEMA_MAPPING",
      "TRANSFORMATION",
      "QUALITY_VALIDATION",
      "EXCEPTION_RESOLUTION",
      "DRY_RUN",
      "RECONCILIATION",
      "PROVIDER_REVIEW",
      "CUTOVER_PLANNING",
      "INITIAL_IMPORT",
      "DELTA_EXTRACTION",
      "FINAL_RECONCILIATION",
      "CUTOVER_APPROVAL",
      "GO_LIVE",
      "POST_VERIFICATION",
      "COMPLETED",
    ]);
    return postAuth.has(toStage);
  }

  async attestAuthorization(
    user: JwtUser,
    jobId: string,
    body: { lawfulBasis: string; attestationsJson?: unknown; artifactRef?: string },
  ) {
    this.requireOperator(user);
    const job = await this.requireJob(user, jobId);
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
    const job = await this.requireJob(user, jobId);
    const externalId = body.externalId.trim();

    if (body.kind === "SWITCH_PROJECT") {
      await this.assertSwitchProjectLinkable(user, externalId);
    }
    // ImportJob / OpsMigrationJob ownership validation is best-effort when models are available.
    if (body.kind === "IMPORT_JOB") {
      const imp = await this.prisma.importJob.findUnique({ where: { id: externalId } });
      if (!imp) throw new NotFoundException("import_job_not_found");
      if (job.tenantId && imp.tenantId !== job.tenantId) {
        throw new ForbiddenException("linked_job_tenant_mismatch");
      }
    }

    const link = await this.prisma.mhJobLink.create({
      data: {
        migrationJobId: jobId,
        kind: body.kind,
        externalId,
        role: body.role ?? "PRIMARY",
      },
    });

    if (body.kind === "SWITCH_PROJECT") {
      await this.prisma.mhMigrationJob.update({
        where: { id: jobId },
        data: { switchProjectId: externalId },
      });
    }

    await this.audit(user.userId, "LINK_JOB", "MhJobLink", link.id, null, link);
    return link;
  }

  private async assertSwitchProjectLinkable(user: JwtUser, switchProjectId: string) {
    const project = await this.prisma.bgSwitchProject.findUnique({ where: { id: switchProjectId } });
    if (!project) throw new NotFoundException("switch_project_not_found");
    if (isPlatformSuperAdmin(user)) return;
    // Non-platform: creator or same tenant only.
    if (project.createdBy === user.userId) return;
    if (user.tenantId && project.tenantId && project.tenantId === user.tenantId) return;
    throw new ForbiddenException("switch_project_not_in_portfolio");
  }

  async dryRunSummary(user: JwtUser, jobId: string) {
    this.requireOperator(user);
    const job = await this.requireJob(user, jobId);
    return {
      jobId: job.id,
      stage: job.stage,
      readinessScore: job.readinessScore,
      criticalFailures: {
        clinical: job.criticalClinicalFailures,
        financial: job.criticalFinancialFailures,
        inventory: job.criticalInventoryFailures,
      },
      links: await this.prisma.mhJobLink.findMany({ where: { migrationJobId: jobId } }),
      authorized: (job.authorizations?.length ?? 0) > 0 && !!job.authorizedAt,
      validationEvidencePresent: !!job.validationEvidenceAt,
      reconciliationStatus: job.reconciliationStatus,
      marketplaceIndependent: job.marketplaceIndependent,
      phiBoundary: this.assertNoPhiSurface(),
      note: "Dry-run summary only — no PHI payloads.",
    };
  }

  async reconciliationReport(user: JwtUser, jobId: string, reportJson?: unknown) {
    this.requireOperator(user);
    const job = await this.requireJob(user, jobId);

    if (reportJson != null) {
      // Caller JSON is DRAFT only — never completion evidence.
      const created = await this.prisma.mhReconciliationReport.create({
        data: {
          migrationJobId: jobId,
          reportJson: reportJson as object,
          status: "DRAFT",
        },
      });
      await this.prisma.mhMigrationJob.update({
        where: { id: jobId },
        data: { reconciliationJson: reportJson as object, reconciliationStatus: "DRAFT" },
      });
      await this.audit(user.userId, "CREATE_RECONCILIATION_DRAFT", "MhReconciliationReport", created.id, null, {
        status: "DRAFT",
      });
      return created;
    }

    const latest = await this.prisma.mhReconciliationReport.findFirst({
      where: { migrationJobId: jobId },
      orderBy: { createdAt: "desc" },
    });
    return latest ?? { migrationJobId: jobId, reportJson: job.reconciliationJson, status: job.reconciliationStatus || "EMPTY" };
  }

  /** Platform/specialist promotion of DRAFT → VERIFIED after trusted worker review. */
  async verifyReconciliation(user: JwtUser, jobId: string, reportId: string) {
    this.requireOperator(user);
    if (!isPlatformSuperAdmin(user) && !hasRole(user, UserRole.GROUP_ADMIN)) {
      throw new ForbiddenException("reconciliation_verify_requires_elevated_role");
    }
    const job = await this.requireJob(user, jobId);
    if (!job.validationEvidenceAt) {
      throw new BadRequestException("validation_evidence_required_before_verify");
    }
    const report = await this.prisma.mhReconciliationReport.findFirst({
      where: { id: reportId, migrationJobId: jobId },
    });
    if (!report) throw new NotFoundException("reconciliation_report_not_found");

    const updated = await this.prisma.mhReconciliationReport.update({
      where: { id: reportId },
      data: { status: "VERIFIED" },
    });
    await this.prisma.mhMigrationJob.update({
      where: { id: jobId },
      data: { reconciliationStatus: "VERIFIED" },
    });
    await this.audit(user.userId, "VERIFY_RECONCILIATION", "MhReconciliationReport", reportId, { status: report.status }, {
      status: "VERIFIED",
    });
    return updated;
  }

  /** Trusted worker stamp that validation ran (not a client boolean). */
  async recordValidationEvidence(
    user: JwtUser,
    jobId: string,
    body: { criticalClinicalFailures?: number; criticalFinancialFailures?: number; criticalInventoryFailures?: number },
  ) {
    this.requireOperator(user);
    if (!isPlatformSuperAdmin(user) && !hasRole(user, UserRole.GROUP_ADMIN)) {
      throw new ForbiddenException("validation_evidence_requires_elevated_role");
    }
    await this.requireJob(user, jobId);
    return this.prisma.mhMigrationJob.update({
      where: { id: jobId },
      data: {
        validationEvidenceAt: new Date(),
        criticalClinicalFailures: Math.max(0, Math.trunc(body.criticalClinicalFailures ?? 0)),
        criticalFinancialFailures: Math.max(0, Math.trunc(body.criticalFinancialFailures ?? 0)),
        criticalInventoryFailures: Math.max(0, Math.trunc(body.criticalInventoryFailures ?? 0)),
      },
    });
  }

  async recordProviderAcceptance(user: JwtUser, jobId: string) {
    this.requireOperator(user);
    await this.requireJob(user, jobId);
    return this.prisma.mhMigrationJob.update({
      where: { id: jobId },
      data: { providerAcceptedAt: new Date() },
    });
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
