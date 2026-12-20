import { HOLD_CHANNEL_KIORLY_APP } from "../common/contract-wire";
import { Body, Controller, Get, Headers, HttpCode, Optional, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiProperty, ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { Allow, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { MarketplaceClient } from "../marketplace/marketplace-client.decorator.contract";
import type { PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import { Lenient } from "../common/lenient-dto";
import { MarketplaceAuthGuard } from "../marketplace/marketplace-auth.guard.contract";
import { VerticalV1Service } from "./vertical-v1.service";
import { WcSharedRowsService } from "./wc-shared-rows.service";

/** contracts 1.63.0 survey answer from the shared Kiorly survey page. */
@Lenient()
export class VerticalSurveyResponseBodyDto {
  @ApiProperty({ type: String, minLength: 8, maxLength: 64 }) @IsString() @MaxLength(64) responseId!: string;
  @ApiProperty({ type: Number, minimum: 0, maximum: 10 }) @Type(() => Number) @IsInt() @Min(0) @Max(10) nps!: number;
  @ApiProperty({ type: String, required: false, maxLength: 1000 }) @IsOptional() @IsString() @MaxLength(1000) comment?: string;
  @ApiProperty({ type: String, format: "date-time" }) @IsString() answeredAt!: string;
}

@Lenient()
export class VerticalAdherenceBodyDto {
  @ApiProperty({ type: String, maxLength: 128 }) @IsString() @MaxLength(128) patientRef!: string;
  @ApiProperty({ type: String, format: "date" }) @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @ApiProperty({ type: String, maxLength: 80 }) @IsString() @MaxLength(80) exerciseRef!: string;
  @ApiProperty({ type: Number, minimum: 1, maximum: 10 }) @Type(() => Number) @IsInt() @Min(1) @Max(10) done!: number;
  @ApiProperty({ type: String, maxLength: 128 }) @IsString() @MaxLength(128) tickRef!: string;
}

@Lenient()
export class VerticalHoldBodyDto {
  @ApiProperty({ type: String }) @IsString() @MaxLength(128) holdRef!: string;
  @ApiProperty({ enum: ["NURSE", "PHYSIO"] }) @IsString() product!: string;
  @ApiProperty({ type: String }) @IsString() @MaxLength(80) orgRef!: string;
  @ApiProperty({ type: String, required: false }) @IsOptional() @IsString() clinicianRef?: string;
  @ApiProperty({ type: String }) @IsString() serviceRef!: string;
  @ApiProperty({ type: String }) @IsString() startsAt!: string;
  @ApiProperty({ type: String }) @IsString() endsAt!: string;
  @ApiProperty({ enum: [HOLD_CHANNEL_KIORLY_APP, "WEB_WIDGET"] }) @IsIn([HOLD_CHANNEL_KIORLY_APP, "WEB_WIDGET"]) channel!: string;
  @ApiProperty({ type: String, required: false }) @IsOptional() @IsString() @MaxLength(128) patientRef?: string;
}

@Lenient()
export class VerticalConfirmHoldBodyDto {
  @ApiProperty({ type: String, required: false }) @IsOptional() @IsString() @MaxLength(128) patientRef?: string;
}

@Lenient()
export class VerticalFormSubmissionBodyDto {
  @ApiProperty({ type: String }) @IsString() @MaxLength(128) submissionId!: string;
  @ApiProperty({ type: String }) @IsString() templateRef!: string;
  @ApiProperty({ type: Number }) @Type(() => Number) @IsInt() templateVersion!: number;
  @ApiProperty({ type: String }) @IsString() orgRef!: string;
  @ApiProperty({ type: String }) @IsString() @MaxLength(128) patientRef!: string;
  @ApiProperty({ enum: ["PATIENT_APP", "KIOSK", "STAFF"] }) @IsIn(["PATIENT_APP", "KIOSK", "STAFF"]) channel!: string;
  @ApiProperty({ type: Object }) @IsObject() answers!: Record<string, unknown>;
  @ApiProperty({ type: String }) @IsString() @Matches(/^[a-f0-9]{64}$/) answersSha256!: string;
  @ApiProperty({ type: String }) @IsString() submittedAt!: string;
  @ApiProperty({ type: Object, required: false }) @IsOptional() @Allow() signature?: unknown;
}

@Lenient()
export class VerticalPlanAcceptanceBodyDto {
  @ApiProperty({ type: Number }) @Type(() => Number) @IsInt() @Min(1) planVersion!: number;
  @ApiProperty({ type: String }) @IsString() @Matches(/^[a-f0-9]{64}$/) estimateSha256!: string;
  @ApiProperty({ type: String }) @IsString() acceptedAt!: string;
  @ApiProperty({ type: String, required: false }) @IsOptional() @IsString() @MaxLength(128) patientRef?: string;
}

/**
 * contracts 1.57.0 `/vertical/v1` patient-side reads that Kiorly calls on Kiorly Clinic (NURSE-edition and pack_physio organisations only; a general clinic
 * is never listed and answers 404). Signed like the marketplace API. Organisation-local patient keys only (Kiorly pseudonym), never names or contacts.
 */
@ApiTags("vertical")
@Controller("vertical/v1")
@UseGuards(MarketplaceAuthGuard)
@ApiHeader({ name: "X-Kiorly-Client-Key", required: true })
@ApiHeader({ name: "X-Kiorly-Timestamp", required: true })
@ApiHeader({ name: "X-Kiorly-Nonce", required: true })
@ApiHeader({ name: "X-Kiorly-Signature", required: true })
export class VerticalV1Controller {
  constructor(private readonly v: VerticalV1Service, @Optional() private readonly shared?: WcSharedRowsService) {}

  @Get("providers")
  @ApiOperation({ summary: "S01: Nurse or physiotherapy providers with online booking on" })
  providers(@Query("product") product: string) {
    return this.v.providers(product);
  }

  @Get("services")
  services(@Headers("x-kiorly-org-ref") org: string) {
    return this.v.services(org);
  }

  @Get("slots")
  slots(@Headers("x-kiorly-org-ref") org: string, @Query("serviceRef") serviceRef: string, @Query("from") from: string, @Query("to") to: string, @Query("clinicianRef") clinicianRef?: string) {
    return this.v.freeSlots(org, { serviceRef, from, to, clinicianRef });
  }

  @Get("patients/:patientRef/forms-due")
  formsDue(@Headers("x-kiorly-org-ref") org: string, @Param("patientRef") patientRef: string) {
    return this.v.formsDue(org, patientRef);
  }

  @Get("patients/:patientRef/plans")
  plans(@Headers("x-kiorly-org-ref") org: string, @Param("patientRef") patientRef: string) {
    return this.v.plans(org, patientRef);
  }

  @Get("patients/:patientRef/programmes")
  programmes(@Headers("x-kiorly-org-ref") org: string, @Param("patientRef") patientRef: string) {
    return this.v.programmes(org, patientRef);
  }

  @Post("programmes/:programmeRef/adherence")
  @HttpCode(200)
  adherence(@Headers("x-kiorly-org-ref") org: string, @Headers("idempotency-key") idem: string, @Param("programmeRef") programmeRef: string, @Body() b: VerticalAdherenceBodyDto) {
    return this.v.logAdherence(org, programmeRef, idem, b);
  }

  @Get("patients/:patientRef/family-view")
  @ApiOperation({ summary: "N04: the family view under a Kiorly family grant (409 GRANT_NOT_ACTIVE otherwise); every read audited" })
  familyView(@Headers("x-kiorly-org-ref") org: string, @Param("patientRef") patientRef: string, @Query("grantRef") grantRef: string) {
    return this.v.familyView(org, patientRef, grantRef);
  }

  @Post("holds")
  @HttpCode(201)
  @ApiOperation({ summary: "S01: hold a free time of a Nurse or physiotherapy service (409 SLOT_UNAVAILABLE)" })
  createHold(@MarketplaceClient() client: PlatformIntegrationPrincipal, @Headers("x-kiorly-org-ref") org: string | undefined, @Body() b: VerticalHoldBodyDto) {
    return this.v.createHold(client, org, b);
  }

  @Post("holds/:holdId/confirm")
  @HttpCode(200)
  @ApiOperation({ summary: "S01: confirm a hold into a booking for the linked patient (409 HOLD_EXPIRED or SLOT_UNAVAILABLE)" })
  confirmHold(@MarketplaceClient() client: PlatformIntegrationPrincipal, @Headers("x-kiorly-org-ref") org: string, @Param("holdId") holdId: string, @Body() b: VerticalConfirmHoldBodyDto) {
    return this.v.confirmHold(client, org, holdId, b?.patientRef);
  }

  @Get("forms/templates/:templateRef")
  formTemplate(@Headers("x-kiorly-org-ref") org: string, @Param("templateRef") templateRef: string) {
    return this.v.formTemplate(org, templateRef);
  }

  @Post("forms/templates/:templateRef/submissions")
  @HttpCode(201)
  submitForm(@Headers("x-kiorly-org-ref") org: string, @Param("templateRef") templateRef: string, @Body() b: VerticalFormSubmissionBodyDto) {
    return this.v.submitForm(org, templateRef, b);
  }

  @Post("surveys/:surveyRef/responses")
  @HttpCode(200)
  @ApiOperation({ summary: "S08 (contracts 1.63.0): the patient's answer from the shared Kiorly survey page; idempotent on responseId, 409 ALREADY_ANSWERED; every clinic (FC-WC)" })
  surveyResponse(@Headers("x-kiorly-org-ref") org: string | undefined, @Param("surveyRef") surveyRef: string, @Body() b: VerticalSurveyResponseBodyDto) {
    if (!this.shared) throw new Error("survey intake is not configured");
    return this.shared.surveyResponseForOrg(org, surveyRef, b);
  }

  @Post("plans/:planRef/acceptance")
  @HttpCode(200)
  @ApiOperation({ summary: "S16: the patient accepted the plan they read (409 PLAN_CHANGED when the plan or estimate moved)" })
  acceptPlan(@Headers("x-kiorly-org-ref") org: string, @Param("planRef") planRef: string, @Body() b: VerticalPlanAcceptanceBodyDto) {
    return this.v.acceptPlan(org, planRef, b);
  }
}

