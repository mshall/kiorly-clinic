import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { EntitlementGuard } from "../entitlements/entitlement.guard";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator";
import { CurrentUser } from "../auth/current-user.decorator";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { FeatureGuard, RequiresFeature } from "../feature-flags/feature-flags-public";
import { ClinicAiService } from "./clinic-ai.service";
import { ClinicAiStartScribeBodyDto, ClinicAiUploadAudioBodyDto, ClinicAiStopScribeBodyDto } from "./clinic-ai.controller.dto";

@ApiTags("clinic-ai")
@ApiBearerAuth("bearer")
@UseGuards(JwtAuthGuard, EntitlementGuard, FeatureGuard)
@Controller("clinic-ai")
export class ClinicAiController {
  constructor(private readonly clinicAi: ClinicAiService) {}

  @RequiresEntitlement("ai_assistant")
  @Get("patients/:patientId/pre-visit-summary")
  preVisit(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    return this.clinicAi.preVisitSummary(requireTenantId(user), patientId);
  }

  @RequiresEntitlement("mod_front_desk")
  @RequiresFeature("clinic.no_show_risk")
  @Post("appointments/refresh-no-show-risk")
  refreshRisk(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId?: string) {
    return this.clinicAi.refreshAppointmentNoShowRisks(requireTenantId(user), clinicId);
  }

  @RequiresEntitlement("ai_scribe")
  @RequiresFeature("clinic.ai_scribe")
  @Post("encounters/:encounterId/scribe/start")
  startScribe(
    @CurrentUser() user: JwtUser,
    @Param("encounterId") encounterId: string,
    @Body() body: ClinicAiStartScribeBodyDto,
  ) {
    return this.clinicAi.startScribeSession(requireTenantId(user), encounterId, {
      patientConsent: Boolean(body?.patientConsent),
      retainAudioAfterSignOff: Boolean(body?.retainAudioAfterSignOff),
    });
  }

  @RequiresEntitlement("ai_scribe")
  @RequiresFeature("clinic.ai_scribe")
  @Get("encounters/:encounterId/scribe/provenance")
  scribeProvenance(@CurrentUser() user: JwtUser, @Param("encounterId") encounterId: string) {
    return this.clinicAi.scribeProvenanceForEncounter(requireTenantId(user), encounterId);
  }

  @RequiresEntitlement("ai_scribe")
  @Get("scribe/:sessionId")
  getScribe(@CurrentUser() user: JwtUser, @Param("sessionId") sessionId: string) {
    return this.clinicAi.getScribeSession(requireTenantId(user), sessionId);
  }

  @RequiresEntitlement("ai_scribe")
  @RequiresFeature("clinic.ai_scribe")
  @Post("scribe/:sessionId/audio")
  uploadAudio(
    @CurrentUser() user: JwtUser,
    @Param("sessionId") sessionId: string,
    @Body() body: ClinicAiUploadAudioBodyDto,
  ) {
    return this.clinicAi.uploadAudioChunk(requireTenantId(user), sessionId, body);
  }

  @RequiresEntitlement("ai_scribe")
  @RequiresFeature("clinic.ai_scribe")
  @Post("scribe/:sessionId/stop")
  stopScribe(
    @CurrentUser() user: JwtUser,
    @Param("sessionId") sessionId: string,
    @Body() body?: ClinicAiStopScribeBodyDto,
  ) {
    return this.clinicAi.stopScribeSession(requireTenantId(user), sessionId, body);
  }

  @RequiresEntitlement("ai_scribe")
  @Post("scribe/:sessionId/approve")
  approveScribe(
    @CurrentUser() user: JwtUser,
    @Param("sessionId") sessionId: string,
    @Body() body: Record<string, string>,
  ) {
    return this.clinicAi.approveScribeDraft(requireTenantId(user), sessionId, body);
  }
}
