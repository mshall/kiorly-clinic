import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { BgHealthcareVertical, BgLeadStatus, BgMigrationComplexity } from "@prisma/client";
import { Transform, Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { Lenient } from "../common/lenient-dto";

@Lenient()
export class PublishProgramsBodyDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  marketId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  payload?: unknown;
}

@Lenient()
export class UpdateLeadStatusBodyDto {
  @ApiProperty({ enum: BgLeadStatus })
  @IsEnum(BgLeadStatus)
  status!: BgLeadStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  lostReason?: string;
}

@Lenient()
export class AddLeadActivityBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(80)
  kind!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  outcome?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduledAt?: string;
}

@Lenient()
export class LeadContactBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(200)
  fullName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(320)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDecisionMaker?: boolean;
}

@Lenient()
export class CreateLeadBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  organizationName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  organizationNameAr?: string;

  @ApiProperty({ enum: BgHealthcareVertical })
  @IsEnum(BgHealthcareVertical)
  vertical!: BgHealthcareVertical;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  specialty?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  district?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  branchCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  employeeCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  doctorCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  estimatedPatientVolume?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  businessMaturity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  existingSystem?: string;

  @ApiPropertyOptional({ enum: ["PAPER", "EXCEL", "DESKTOP_LEGACY", "MODERN_SAAS", "UNKNOWN"] })
  @IsOptional()
  @IsString()
  digitalReadiness?: "PAPER" | "EXCEL" | "DESKTOP_LEGACY" | "MODERN_SAAS" | "UNKNOWN";

  @ApiPropertyOptional({ enum: BgMigrationComplexity })
  @IsOptional()
  @IsEnum(BgMigrationComplexity)
  migrationComplexity?: BgMigrationComplexity;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  estimatedRevenuePotential?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  marketplaceReadiness?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sourceCampaign?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  territoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ownerSalesRepId?: string;

  @ApiPropertyOptional({ type: LeadContactBodyDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LeadContactBodyDto)
  contact?: LeadContactBodyDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  decisionMakerReached?: boolean;
}

@Lenient()
export class SwitchAssessmentBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  organizationName!: string;

  @ApiProperty({ enum: BgHealthcareVertical })
  @IsEnum(BgHealthcareVertical)
  vertical!: BgHealthcareVertical;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  leadId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  connectorId?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(200)
  existingSoftware!: string;

  @ApiProperty({ enum: ["ON_PREM", "DESKTOP", "CLOUD", "HYBRID", "PAPER", "UNKNOWN"] })
  @IsString()
  deploymentType!: "ON_PREM" | "DESKTOP" | "CLOUD" | "HYBRID" | "PAPER" | "UNKNOWN";

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  databaseTechnology!: string;

  @ApiProperty()
  @IsBoolean()
  exportAvailable!: boolean;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  estimatedRecordCount!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  branchCount!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  activeUsers!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  criticalWorkflows!: number;

  @ApiProperty()
  @IsBoolean()
  hasOfficialApi!: boolean;

  @ApiProperty()
  @IsBoolean()
  proprietaryLocked!: boolean;

  @ApiProperty()
  @IsBoolean()
  authorizedAccessConfirmed!: boolean;
}

@Lenient()
export class SwitchCompleteBodyDto {
  @ApiProperty()
  @IsBoolean()
  providerAccepted!: boolean;
}

@Lenient()
export class SwitchValidationEvidenceBodyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  criticalValidationFailures?: number;
}

@Lenient()
export class ClinicRoiBodyDto {
  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  monthlyAppointmentVolume!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  averageConsultationPrice!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  noShowRate!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  estimatedNoShowReduction!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  currentSoftwareMonthlyCost!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  adminHoursSavedPerWeek!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  adminHourlyCost!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  kiorlySubscriptionMonthly!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  migrationCostOneTime!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  marketplacePatientsPerMonth!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  contributionPerMarketplacePatient!: number;

  @ApiPropertyOptional({ enum: ["CONSERVATIVE", "BASE", "OPTIMISTIC"] })
  @IsOptional()
  @IsString()
  scenario?: "CONSERVATIVE" | "BASE" | "OPTIMISTIC";
}

@Lenient()
export class PharmacyRoiBodyDto {
  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  monthlySales!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  averageInventoryValue!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  expirationLossRate!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  estimatedExpirationReduction!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  shrinkageRate!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  estimatedShrinkageReduction!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  currentSoftwareMonthlyCost!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  kiorlySubscriptionMonthly!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  migrationCostOneTime!: number;

  @ApiPropertyOptional({ enum: ["CONSERVATIVE", "BASE", "OPTIMISTIC"] })
  @IsOptional()
  @IsString()
  scenario?: "CONSERVATIVE" | "BASE" | "OPTIMISTIC";
}

@Lenient()
export class CreatePartnerBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  legalName!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(300)
  displayName!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(80)
  category!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(320)
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  territoryId?: string;
}

@Lenient()
export class CreateAmbassadorBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(200)
  fullName!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  profession!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  territoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tenantId?: string;
}

@Lenient()
export class AttributeReferralBodyDto {
  @ApiProperty({ description: "Partner/ambassador referral code (required; empty rejected; normalized server-side)" })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: "referrer_code_required" })
  @MaxLength(80)
  referrerCode!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  referredOrgName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referrerTenantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referredLeadId?: string;
}

@Lenient()
export class ActivateReferralBodyDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  activatedCountForReferrer!: number;
}

@Lenient()
export class CommissionEventBodyDto {
  @ApiProperty({ enum: ["FIRST_PAYMENT", "ACTIVATION", "DAY_90_RETAINED"] })
  @IsString()
  key!: "FIRST_PAYMENT" | "ACTIVATION" | "DAY_90_RETAINED";

  @ApiProperty()
  @IsString()
  occurredAt!: string;
}

@Lenient()
export class PlanCommissionBodyDto {
  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  totalCommissionMinor!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  opportunityId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tenantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  beneficiarySalesRepId?: string;

  @ApiPropertyOptional({ type: [CommissionEventBodyDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommissionEventBodyDto)
  events?: CommissionEventBodyDto[];
}

@Lenient()
export class CustomerHealthBodyDto {
  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  productUsageFrequency!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  activeEmployeeRatio!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  featureAdoption!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  operationalActivity!: number;

  @ApiProperty({ enum: ["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED", "PAUSED"] })
  @IsString()
  subscriptionStatus!: "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "PAUSED";

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  openPaymentIssues!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  openSupportIncidents!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  unresolvedMigrationIssues!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  trainingCompletion!: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  satisfactionScore!: number | null;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  accountEngagement!: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  daysToRenewal!: number | null;
}

@Lenient()
export class UpsertCustomerSuccessBodyDto {
  @ApiProperty({ type: CustomerHealthBodyDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => CustomerHealthBodyDto)
  health!: CustomerHealthBodyDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  csmUserId?: string;
}

@Lenient()
export class PublicSwitchQualifyBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  organizationName!: string;

  @ApiProperty({ enum: BgHealthcareVertical })
  @IsEnum(BgHealthcareVertical)
  vertical!: BgHealthcareVertical;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  contactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  existingSystem?: string;

  /** §08G migration assessment — approximate branch count (business only, no PHI). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  branchCount?: number;

  /** Approximate records / patient charts (order-of-magnitude; never upload data here). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  approxRecordCount?: number;

  @ApiPropertyOptional({ enum: ["YES", "NO", "UNKNOWN", "PARTIAL"] })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  exportAvailable?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  proposedWindow?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  callbackPreference?: string;
}
