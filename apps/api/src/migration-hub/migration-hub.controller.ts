/**
 * TEMPORARY_FACADE (ADR-211): Nest HTTP surface for Clinic soft-links.
 * Durable ownership → mshall/kiorly-migration-hub. Do not expand routes for new Hub engines here.
 */
import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { MIGRATION_HUB_FLAG } from "./migration-hub.constants";
import {
  AttestAuthorizationBodyDto,
  CreateMhJobBodyDto,
  LinkImportJobBodyDto,
  MappingSuggestBodyDto,
  MigrationReadinessBodyDto,
  PortabilityManifestBodyDto,
  ReconciliationReportBodyDto,
  TransitionStageBodyDto,
  ValidationEvidenceBodyDto,
} from "./migration-hub.controller.dto";
import { MigrationHubService } from "./migration-hub.service";
import type { MigrationReadinessInput } from "./readiness/migration-readiness.core";

@ApiTags("migration-hub")
@ApiBearerAuth("bearer")
@Controller("migration-hub")
@UseGuards(JwtAuthGuard, FeatureGuard)
export class MigrationHubController {
  constructor(private readonly svc: MigrationHubService) {}

  @Get("status")
  @ApiOperation({ summary: "Migration Hub status (no PHI)" })
  status(@CurrentUser() user: JwtUser) {
    return this.svc.status(user);
  }

  @Post("jobs")
  @RequiresFeature(MIGRATION_HUB_FLAG)
  createJob(@CurrentUser() user: JwtUser, @Body() body: CreateMhJobBodyDto) {
    return this.svc.createJob(user, body);
  }

  @Get("jobs")
  @RequiresFeature(MIGRATION_HUB_FLAG)
  listJobs(
    @CurrentUser() user: JwtUser,
    @Query("stage") stage?: string,
    @Query("tenantId") tenantId?: string,
  ) {
    return this.svc.listJobs(user, { stage, tenantId });
  }

  @Post("jobs/:id/transition")
  @HttpCode(200)
  @RequiresFeature(MIGRATION_HUB_FLAG)
  transitionStage(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: TransitionStageBodyDto,
  ) {
    return this.svc.transitionStage(user, id, body.toStage, body);
  }

  @Post("jobs/:id/authorization")
  @RequiresFeature(MIGRATION_HUB_FLAG)
  attestAuthorization(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: AttestAuthorizationBodyDto,
  ) {
    return this.svc.attestAuthorization(user, id, body);
  }

  @Post("jobs/:id/links")
  @RequiresFeature(MIGRATION_HUB_FLAG)
  linkImportJob(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: LinkImportJobBodyDto,
  ) {
    return this.svc.linkImportJob(user, id, body);
  }

  @Get("jobs/:id/dry-run")
  @RequiresFeature(MIGRATION_HUB_FLAG)
  dryRunSummary(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.svc.dryRunSummary(user, id);
  }

  @Get("jobs/:id/reconciliation")
  @RequiresFeature(MIGRATION_HUB_FLAG)
  getReconciliation(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.svc.reconciliationReport(user, id);
  }

  @Post("jobs/:id/reconciliation")
  @RequiresFeature(MIGRATION_HUB_FLAG)
  postReconciliation(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: ReconciliationReportBodyDto,
  ) {
    return this.svc.reconciliationReport(user, id, body.reportJson);
  }

  @Post("jobs/:id/reconciliation/:reportId/verify")
  @HttpCode(200)
  @RequiresFeature(MIGRATION_HUB_FLAG)
  verifyReconciliation(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Param("reportId") reportId: string,
  ) {
    return this.svc.verifyReconciliation(user, id, reportId);
  }

  @Post("jobs/:id/validation-evidence")
  @HttpCode(200)
  @RequiresFeature(MIGRATION_HUB_FLAG)
  recordValidationEvidence(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: ValidationEvidenceBodyDto,
  ) {
    return this.svc.recordValidationEvidence(user, id, body);
  }

  @Post("jobs/:id/provider-acceptance")
  @HttpCode(200)
  @RequiresFeature(MIGRATION_HUB_FLAG)
  recordProviderAcceptance(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.svc.recordProviderAcceptance(user, id);
  }

  @Get("connectors")
  @ApiOperation({ summary: "Connector catalog (no false EG support claims)" })
  connectors(
    @CurrentUser() user: JwtUser,
    @Query("vertical") vertical?: string,
    @Query("extractionMethod") extractionMethod?: string,
  ) {
    this.svc.requireOperator(user);
    return this.svc.connectors(vertical, extractionMethod);
  }

  @Post("mapping/suggest")
  @HttpCode(200)
  @RequiresFeature(MIGRATION_HUB_FLAG)
  mappingSuggest(@CurrentUser() user: JwtUser, @Body() body: MappingSuggestBodyDto) {
    this.svc.requireOperator(user);
    return this.svc.mappingSuggest(body);
  }

  @Post("readiness")
  @HttpCode(200)
  @RequiresFeature(MIGRATION_HUB_FLAG)
  readinessScore(@CurrentUser() user: JwtUser, @Body() body: MigrationReadinessBodyDto) {
    this.svc.requireOperator(user);
    return this.svc.readinessScore(body as MigrationReadinessInput);
  }

  @Post("portability/manifest")
  @HttpCode(200)
  @RequiresFeature(MIGRATION_HUB_FLAG)
  portabilityManifest(@CurrentUser() user: JwtUser, @Body() body: PortabilityManifestBodyDto) {
    return this.svc.portabilityManifest(user, body);
  }
}
