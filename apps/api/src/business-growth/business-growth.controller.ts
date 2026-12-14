import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { BgAcquisitionPriority, BgHealthcareVertical, BgLeadStatus } from "@prisma/client";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { BUSINESS_GROWTH_FLAG } from "./business-growth.constants";
import { BusinessGrowthService, type CreateLeadInput } from "./business-growth.service";
import type { ClinicBusinessRoiInput, PharmacyBusinessRoiInput } from "./analytics/business-roi.core";
import type { CustomerHealthInput } from "./success/customer-health.core";
import type { SwitchAssessmentInput } from "./switch/migration-assessment.core";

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

  @Post("programs/publish")
  @HttpCode(200)
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  publishPrograms(@CurrentUser() user: JwtUser, @Body() body: { marketId?: string | null; payload?: unknown }) {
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
  createLead(@CurrentUser() user: JwtUser, @Body() body: CreateLeadInput) {
    return this.svc.createLead(user, body);
  }

  @Patch("leads/:id/status")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  updateStatus(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: { status: BgLeadStatus; lostReason?: string },
  ) {
    return this.svc.updateLeadStatus(user, id, body.status, body.lostReason);
  }

  @Post("leads/:id/activities")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  addActivity(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: { kind: string; subject?: string; body?: string; outcome?: string; scheduledAt?: string },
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
  switchAssess(
    @CurrentUser() user: JwtUser,
    @Body() body: SwitchAssessmentInput & { organizationName: string; vertical: BgHealthcareVertical; leadId?: string; connectorId?: string },
  ) {
    return this.svc.createSwitchAssessment(user, body);
  }

  @Post("switch/projects/:id/complete")
  @HttpCode(200)
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  switchComplete(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: { providerAccepted: boolean }) {
    return this.svc.markSwitchSuccess(user, id, !!body.providerAccepted);
  }

  @Post("roi/clinic")
  @HttpCode(200)
  clinicRoi(@CurrentUser() user: JwtUser, @Body() body: ClinicBusinessRoiInput) {
    this.svc.requireCommercialOperator(user);
    return this.svc.clinicRoi(body);
  }

  @Post("roi/pharmacy")
  @HttpCode(200)
  pharmacyRoi(@CurrentUser() user: JwtUser, @Body() body: PharmacyBusinessRoiInput) {
    this.svc.requireCommercialOperator(user);
    return this.svc.pharmacyRoi(body);
  }

  @Post("partners")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  createPartner(
    @CurrentUser() user: JwtUser,
    @Body() body: { legalName: string; displayName: string; category: string; contactEmail?: string; territoryId?: string },
  ) {
    return this.svc.createPartner(user, body);
  }

  @Post("ambassadors")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  createAmbassador(
    @CurrentUser() user: JwtUser,
    @Body() body: { fullName: string; profession: string; territoryId?: string; tenantId?: string },
  ) {
    return this.svc.createAmbassador(user, body);
  }

  @Post("referrals/attribute")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  attributeReferral(
    @CurrentUser() user: JwtUser,
    @Body() body: { referrerCode: string; referredOrgName: string; referrerTenantId?: string; referredLeadId?: string },
  ) {
    return this.svc.attributeAcquisitionReferral(user, body);
  }

  @Post("referrals/:id/activate")
  @HttpCode(200)
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  activateReferral(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: { activatedCountForReferrer: number },
  ) {
    return this.svc.activateAcquisitionReferral(user, id, body.activatedCountForReferrer);
  }

  @Post("commissions/plan")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  planCommission(
    @CurrentUser() user: JwtUser,
    @Body()
    body: {
      totalCommissionMinor: number;
      opportunityId?: string;
      tenantId?: string;
      beneficiarySalesRepId?: string;
      events?: { key: "FIRST_PAYMENT" | "ACTIVATION" | "DAY_90_RETAINED"; occurredAt: string }[];
    },
  ) {
    return this.svc.planCommission(user, body);
  }

  @Post("customer-success/:tenantId")
  @RequiresFeature(BUSINESS_GROWTH_FLAG)
  upsertCs(
    @CurrentUser() user: JwtUser,
    @Param("tenantId") tenantId: string,
    @Body() body: { health: CustomerHealthInput; csmUserId?: string },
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
  qualify(
    @Body()
    body: {
      organizationName: string;
      vertical: BgHealthcareVertical;
      city?: string;
      contactName?: string;
      contactPhone?: string;
      existingSystem?: string;
    },
  ) {
    return this.svc.publicQualification(body);
  }

  @Post("roi/clinic")
  @HttpCode(200)
  clinicRoi(@Body() body: ClinicBusinessRoiInput) {
    return this.svc.clinicRoi(body);
  }
}
