import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { BgAcquisitionPriority, BgLeadStatus } from "@prisma/client";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { BUSINESS_GROWTH_FLAG } from "./business-growth.constants";
import {
  ActivateReferralBodyDto,
  AddLeadActivityBodyDto,
  AttributeReferralBodyDto,
  ClinicRoiBodyDto,
  CreateAmbassadorBodyDto,
  CreateLeadBodyDto,
  CreatePartnerBodyDto,
  PharmacyRoiBodyDto,
  PlanCommissionBodyDto,
  PublicSwitchQualifyBodyDto,
  PublishProgramsBodyDto,
  SwitchAssessmentBodyDto,
  SwitchCompleteBodyDto,
  SwitchValidationEvidenceBodyDto,
  UpdateLeadStatusBodyDto,
  UpsertCustomerSuccessBodyDto,
} from "./business-growth.controller.dto";
import { BusinessGrowthService } from "./business-growth.service";

@ApiTags("business-growth")
@ApiBearerAuth("bearer")
@Controller("business-growth")
@UseGuards(JwtAuthGuard, FeatureGuard)
export class BusinessGrowthController {
  constructor(private readonly svc: BusinessGrowthService) {}

  @Get("status")
  @ApiOperation({ summary: "Commercial ecosystem status (no PHI)" })
  status(@CurrentUser() user: JwtUser) {
    return this.svc.status(user);
  }

  @Get("programs/defaults")
  @ApiOperation({ summary: "Configurable commercial program templates (not live pricing overrides)" })
  programDefaults(@CurrentUser() user: JwtUser) {
    this.svc.requireCommercialOperator(user);
    return this.svc.programDefaults();
  }

  @Get("egypt/undercut-matrix")
  @ApiOperation({ summary: "§08A TEST_EG_UNDERCUT_20 matrix (read-only; does not publish PlanPrice)" })
  egyptUndercut(@CurrentUser() user: JwtUser) {
    this.svc.requireCommercialOperator(user);
    return this.svc.egyptUndercutMatrix();
  }

  @Post("programs/publish")
  @HttpCode(200)
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  publishPrograms(@CurrentUser() user: JwtUser, @Body() body: PublishProgramsBodyDto) {
    return this.svc.publishProgramConfig(user, body.marketId ?? null, body.payload);
  }

  @Get("leads")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  listLeads(
    @CurrentUser() user: JwtUser,
    @Query("status") status?: BgLeadStatus,
    @Query("priority") priority?: BgAcquisitionPriority,
    @Query("mine") mine?: string,
  ) {
    return this.svc.listLeads(user, { status, priority, mine: mine === "1" || mine === "true" });
  }

  @Post("leads")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  createLead(@CurrentUser() user: JwtUser, @Body() body: CreateLeadBodyDto) {
    return this.svc.createLead(user, body);
  }

  @Patch("leads/:id/status")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  updateStatus(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: UpdateLeadStatusBodyDto,
  ) {
    return this.svc.updateLeadStatus(user, id, body.status, body.lostReason);
  }

  @Post("leads/:id/activities")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  addActivity(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: AddLeadActivityBodyDto,
  ) {
    return this.svc.addActivity(user, id, body);
  }

  @Get("territories")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  territories(@CurrentUser() user: JwtUser) {
    return this.svc.listTerritories(user);
  }

  @Post("territories/egypt-templates")
  @HttpCode(200)
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  egyptTemplates(@CurrentUser() user: JwtUser) {
    return this.svc.ensureEgyptTerritoryTemplates(user);
  }

  @Get("switch/connectors")
  connectors(@CurrentUser() user: JwtUser, @Query("vertical") vertical?: string, @Query("sourceKind") sourceKind?: string) {
    this.svc.requireCommercialOperator(user);
    return this.svc.listConnectors(vertical, sourceKind);
  }

  @Get("switch/projects")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  switchProjects(@CurrentUser() user: JwtUser) {
    return this.svc.listSwitchProjects(user);
  }

  @Post("switch/assessments")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  switchAssess(@CurrentUser() user: JwtUser, @Body() body: SwitchAssessmentBodyDto) {
    return this.svc.createSwitchAssessment(user, body);
  }

  @Post("switch/projects/:id/authorize")
  @HttpCode(200)
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  switchAuthorize(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.svc.attestSwitchAuthorization(user, id);
  }

  @Post("switch/projects/:id/validation-evidence")
  @HttpCode(200)
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  switchValidationEvidence(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: SwitchValidationEvidenceBodyDto,
  ) {
    return this.svc.recordSwitchValidationEvidence(user, id, body);
  }

  @Post("switch/projects/:id/complete")
  @HttpCode(200)
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  switchComplete(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: SwitchCompleteBodyDto) {
    return this.svc.markSwitchSuccess(user, id, !!body.providerAccepted);
  }

  @Post("roi/clinic")
  @HttpCode(200)
  clinicRoi(@CurrentUser() user: JwtUser, @Body() body: ClinicRoiBodyDto) {
    this.svc.requireCommercialOperator(user);
    return this.svc.clinicRoi(body);
  }

  @Post("roi/pharmacy")
  @HttpCode(200)
  pharmacyRoi(@CurrentUser() user: JwtUser, @Body() body: PharmacyRoiBodyDto) {
    this.svc.requireCommercialOperator(user);
    return this.svc.pharmacyRoi(body);
  }

  @Get("partners")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  @ApiOperation({ summary: "List partner orgs (platform/sales commercial operators; no PHI)" })
  listPartners(@CurrentUser() user: JwtUser) {
    return this.svc.listPartners(user);
  }

  @Post("partners")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  createPartner(@CurrentUser() user: JwtUser, @Body() body: CreatePartnerBodyDto) {
    return this.svc.createPartner(user, body);
  }

  @Get("ambassadors")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  @ApiOperation({ summary: "List ambassadors (platform/sales commercial operators; no PHI)" })
  listAmbassadors(@CurrentUser() user: JwtUser) {
    return this.svc.listAmbassadors(user);
  }

  @Post("ambassadors")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  createAmbassador(@CurrentUser() user: JwtUser, @Body() body: CreateAmbassadorBodyDto) {
    return this.svc.createAmbassador(user, body);
  }

  @Post("referrals/attribute")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  @ApiOperation({
    summary: "Attribute B2B acquisition referral (empty referrerCode rejected; code normalized; anti-self-referral enforced)",
  })
  attributeReferral(@CurrentUser() user: JwtUser, @Body() body: AttributeReferralBodyDto) {
    return this.svc.attributeAcquisitionReferral(user, body);
  }

  @Post("referrals/:id/activate")
  @HttpCode(200)
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  activateReferral(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: ActivateReferralBodyDto,
  ) {
    return this.svc.activateAcquisitionReferral(user, id, body.activatedCountForReferrer);
  }

  @Post("commissions/plan")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  planCommission(@CurrentUser() user: JwtUser, @Body() body: PlanCommissionBodyDto) {
    return this.svc.planCommission(user, body);
  }

  @Get("customer-success")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  @ApiOperation({ summary: "List CS health accounts by band (platform admin)" })
  listCs(@CurrentUser() user: JwtUser) {
    return this.svc.listCustomerSuccessAccounts(user);
  }

  @Post("customer-success/:tenantId")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  upsertCs(
    @CurrentUser() user: JwtUser,
    @Param("tenantId") tenantId: string,
    @Body() body: UpsertCustomerSuccessBodyDto,
  ) {
    return this.svc.upsertCustomerSuccess(user, tenantId, body.health, body.csmUserId);
  }

  @Get("analytics/summary")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  analytics(@CurrentUser() user: JwtUser) {
    return this.svc.analyticsSummary(user);
  }
}

@ApiTags("public-business-growth")
@Controller("public/business-growth")
export class PublicBusinessGrowthController {
  constructor(private readonly svc: BusinessGrowthService) {}

  @Get("switch")
  @ApiOperation({ summary: "Kiorly Switch public landing copy (EN/AR)" })
  switchLanding() {
    return this.svc.publicSwitchLandingCopy();
  }

  @Get("connectors")
  connectors(@Query("vertical") vertical?: string) {
    return this.svc.listConnectors(vertical);
  }

  @Post("switch/qualify")
  @HttpCode(200)
  @ApiOperation({ summary: "Minimal Switch qualification form — no patient DB uploads" })
  qualify(@Body() body: PublicSwitchQualifyBodyDto) {
    return this.svc.publicQualification(body);
  }

  @Post("roi/clinic")
  @HttpCode(200)
  clinicRoi(@Body() body: ClinicRoiBodyDto) {
    return this.svc.clinicRoi(body);
  }
}
