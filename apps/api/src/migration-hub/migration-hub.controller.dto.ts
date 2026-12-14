import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from "class-validator";
import { Lenient } from "../common/lenient-dto";
import type { MhJobLinkKind } from "./migration-hub.constants";

@Lenient()
export class CreateMhJobBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(300)
  organizationName!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(80)
  vertical!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(80)
  sourceKind!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  tenantId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  switchProjectId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  scopeJson?: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  assessmentJson?: unknown;
}

@Lenient()
export class TransitionStageBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(80)
  toStage!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @ApiPropertyOptional()
  @IsOptional()
  blockersJson?: unknown;
}

@Lenient()
export class AttestAuthorizationBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(200)
  lawfulBasis!: string;

  @ApiPropertyOptional()
  @IsOptional()
  attestationsJson?: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  artifactRef?: string;
}

@Lenient()
export class LinkImportJobBodyDto {
  @ApiProperty()
  @IsString()
  kind!: MhJobLinkKind;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  externalId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  role?: string;
}

@Lenient()
export class ReconciliationReportBodyDto {
  @ApiProperty()
  reportJson!: unknown;
}

@Lenient()
export class MappingSuggestBodyDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  sourceFields!: string[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  targetFields!: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  useAiStub?: boolean;
}

@Lenient()
export class MigrationReadinessBodyDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  compatibilityScore?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  estimatedRecordCount?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  connectorMaturity?: string | null;

  @ApiProperty()
  @IsBoolean()
  authorizedAccessConfirmed!: boolean;

  @ApiProperty()
  @IsBoolean()
  hasLawfulExportPath!: boolean;
}

@Lenient()
export class PortabilityEntityBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(80)
  entity!: string;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  recordCount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  checksum?: string;
}

@Lenient()
export class ValidationEvidenceBodyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  criticalClinicalFailures?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  criticalFinancialFailures?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  criticalInventoryFailures?: number;
}

@Lenient()
export class PortabilityManifestBodyDto {
  @ApiProperty({ enum: ["JSON", "CSV_ZIP", "FHIR_BUNDLE"] })
  @IsString()
  format!: "JSON" | "CSV_ZIP" | "FHIR_BUNDLE";

  @ApiProperty({ type: [PortabilityEntityBodyDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PortabilityEntityBodyDto)
  entities!: PortabilityEntityBodyDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeAttachments?: boolean;
}
