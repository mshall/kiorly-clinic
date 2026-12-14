import { EnterpriseApprovalKind, EnterprisePolicyKind, OrgStructureNodeType } from "@prisma/client";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsEnum, IsIn, IsInt, IsISO8601, IsObject, IsOptional, IsString, MaxLength, Min, MinLength } from "class-validator";

export class CreateOrgNodeDto {
  @ApiProperty({ enum: OrgStructureNodeType }) @IsEnum(OrgStructureNodeType) nodeType!: OrgStructureNodeType;
  @ApiPropertyOptional() @IsOptional() @IsString() parentId?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) nameEn!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() clinicId?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpsertPolicyDto {
  @ApiProperty({ enum: EnterprisePolicyKind }) @IsEnum(EnterprisePolicyKind) kind!: EnterprisePolicyKind;
  @ApiPropertyOptional() @IsOptional() @IsString() scopeNodeId?: string;
  @ApiProperty({ type: Object }) @IsObject() rules!: Record<string, unknown>;
  @ApiProperty() @IsISO8601() effectiveFrom!: string;
}

export class CreateApprovalDto {
  @ApiProperty({ enum: EnterpriseApprovalKind }) @IsEnum(EnterpriseApprovalKind) kind!: EnterpriseApprovalKind;
  @ApiProperty() @IsString() @MinLength(8) @MaxLength(200) idempotencyKey!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) subjectRef!: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) amountMinor?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(8) currency?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() clinicId?: string;
  @ApiPropertyOptional() @IsOptional() amountPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() workflowExecutionId?: string;
}

export class ResolveApprovalDto {
  @ApiProperty({ enum: ["APPROVED", "REJECTED"] }) @IsIn(["APPROVED", "REJECTED"]) decision!: "APPROVED" | "REJECTED";
}
