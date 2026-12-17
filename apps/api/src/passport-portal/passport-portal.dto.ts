import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { INBOX_KINDS } from "./inbox.core";
import { TOUCHPOINTS } from "./touchpoints.core";

export class IssueCheckinCodeDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(60) appointmentId!: string;
}

export class RedeemCheckinCodeDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(20) code!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(60) clinicId!: string;
}

export class PortalServiceDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsInt() @Min(0) @Max(100_000_000) priceMinor!: number | null;
  @ApiProperty() @IsString() @MaxLength(3) currency!: string;
}

export class UpsertPortalDto {
  @ApiProperty({ description: "3-40 chars, lower-case letters, digits and single hyphens; reserved words are refused" }) @IsString() @MaxLength(40) slug!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) displayName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(7) primaryColor?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(300) logoAssetPath?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(300) hours?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(500) directions?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(120) publicContact?: string | null;
  @ApiPropertyOptional({ type: [PortalServiceDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => PortalServiceDto) services?: PortalServiceDto[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) allowedWidgetOrigins?: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) returnHosts?: string[];
  @ApiPropertyOptional({ description: "Up to 20 public physicians: name, specialty, optional clinicianId (server side only, never published)" }) @IsOptional() @IsArray() physicians?: unknown[];
  @ApiPropertyOptional({ type: [String], description: "Branch ids of this organisation to list publicly" }) @IsOptional() @IsArray() @IsString({ each: true }) locationClinicIds?: string[];
  @ApiPropertyOptional({ description: "whatsapp number plus https links for instagram, facebook, x, youtube, tiktok, linkedin" }) @IsOptional() @IsObject() social?: Record<string, unknown>;
  @ApiPropertyOptional({ description: "enabled, url (relative or on a registered return host), clinicId, clinicianId, typeId" }) @IsOptional() @IsObject() booking?: Record<string, unknown>;
}

export class RecordInviteDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(60) patientId!: string;
  @ApiProperty({ enum: TOUCHPOINTS }) @IsIn([...TOUCHPOINTS]) touchpoint!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(30) channel!: string;
  @ApiPropertyOptional({ description: "campaign, channel, branchId and locale only; anything else is refused" }) @IsOptional() @IsObject() source?: Record<string, unknown>;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() accountActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() suppressed?: boolean;
}

export { INBOX_KINDS };
