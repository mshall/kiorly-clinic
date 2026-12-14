import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import type { MhJobLinkKind } from "./migration-hub.constants";
import { MIGRATION_HUB_FLAG } from "./migration-hub.constants";
import { MigrationHubService, type CreateMhJobInput } from "./migration-hub.service";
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
  createJob(@CurrentUser() user: JwtUser, @Body() body: CreateMhJobInput) {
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
    @Body() body: { toStage: string; note?: string; blockersJson?: unknown },
  ) {
    return this.svc.transitionStage(user, id, body.toStage, body);
  }

  @Post("jobs/:id/authorization")
  @RequiresFeature(MIGRATION_HUB_FLAG)
  attestAuthorization(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: { lawfulBasis: string; attestationsJson?: unknown; artifactRef?: string },
  ) {
    return this.svc.attestAuthorization(user, id, body);
  }

  @Post("jobs/:id/links")
  @RequiresFeature(MIGRATION_HUB_FLAG)
  linkImportJob(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: { kind: MhJobLinkKind; externalId: string; role?: string },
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
    @Body() body: { reportJson: unknown },
  ) {
    return this.svc.reconciliationReport(user, id, body.reportJson);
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
  mappingSuggest(
    @CurrentUser() user: JwtUser,
    @Body() body: { sourceFields: string[]; targetFields: string[]; useAiStub?: boolean },
  ) {
    this.svc.requireOperator(user);
    return this.svc.mappingSuggest(body);
  }

  @Post("readiness")
  @HttpCode(200)
  @RequiresFeature(MIGRATION_HUB_FLAG)
  readinessScore(@CurrentUser() user: JwtUser, @Body() body: MigrationReadinessInput) {
    this.svc.requireOperator(user);
    return this.svc.readinessScore(body);
  }

  @Post("portability/manifest")
  @HttpCode(200)
  @RequiresFeature(MIGRATION_HUB_FLAG)
  portabilityManifest(
    @CurrentUser() user: JwtUser,
    @Body()
    body: {
      format: "JSON" | "CSV_ZIP" | "FHIR_BUNDLE";
      entities: Array<{ entity: string; recordCount: number; checksum?: string }>;
      includeAttachments?: boolean;
    },
  ) {
    return this.svc.portabilityManifest(user, body);
  }
}
