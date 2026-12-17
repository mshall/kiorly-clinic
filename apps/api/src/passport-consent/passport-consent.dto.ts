import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { ACTIONS, CHANNELS, DURATIONS, PURPOSES } from "./passport-consent.constants";
import { VAULT_CATEGORIES } from "./vault.core";

const S = (n = 200) => MaxLength(n);
export class DelegationRequestDto {
  @ApiProperty() @IsString() @IsNotEmpty() @S(80) holderAccountRef!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @S(60) subjectPatientId!: string;
  @ApiProperty() @IsString() @S(30) relationship!: string;
  @ApiProperty({ description: "Explicit: BOOK, PAY, VIEW, UPLOAD, SHARE, MANAGE. The relationship alone grants nothing." }) @IsArray() permissions!: string[];
  @ApiPropertyOptional() @IsOptional() @IsArray() viewScopes?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() temporary?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(90) validDays?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(40) validFrom?: string;
}
export class VerifyAuthorityDto { @ApiProperty() @IsString() @S(60) authorityKind!: string }
export class ReasonDto { @ApiPropertyOptional() @IsOptional() @IsString() @S(300) reason?: string }
export class ResolveDisputeDto { @ApiProperty() @IsArray() keepDelegationIds!: string[] }
export class ChangeGuardianDto {
  @ApiProperty() @IsString() @S(80) holderAccountRef!: string;
  @ApiProperty() @IsString() @S(30) relationship!: string;
  @ApiProperty() @IsArray() permissions!: string[];
  @ApiPropertyOptional() @IsOptional() @IsArray() viewScopes?: string[];
}
export class ReverifyDto { @ApiProperty() @IsBoolean() keep!: boolean }
export class SwitchContextDto { @ApiProperty() @IsString() @S(60) subjectPatientId!: string }

export class CreateConsentRequestDto {
  @ApiProperty() @IsString() @S(60) subjectPatientId!: string;
  @ApiProperty({ enum: PURPOSES }) @IsIn(PURPOSES as unknown as string[]) purpose!: (typeof PURPOSES)[number];
  @ApiProperty({ description: "[{ resource, fields?, actions[] }] with resource like DEMOGRAPHICS, REPORT:<id>, VAULT_ITEM:<id>" }) @IsArray() items!: { resource: string; fields?: string[]; actions: (typeof ACTIONS)[number][] }[];
  @ApiProperty({ description: "Durations offered to the patient; none is preselected" }) @IsArray() durations!: (typeof DURATIONS)[number][];
  @ApiPropertyOptional() @IsOptional() @IsString() @S(60) facilityId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(80) visitRef?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(40) visitEndsAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(500) impact?: string;
}
export class DecideDto {
  @ApiProperty({ enum: ["APPROVE", "DENY"] }) @IsIn(["APPROVE", "DENY"]) decision!: "APPROVE" | "DENY";
  @ApiPropertyOptional({ enum: DURATIONS }) @IsOptional() @IsIn(DURATIONS as unknown as string[]) duration?: (typeof DURATIONS)[number];
  @ApiPropertyOptional({ description: "[{ itemIndex, actions[], fields? }]. Only what is listed is granted." }) @IsOptional() @IsArray() approvals?: { itemIndex: number; actions: (typeof ACTIONS)[number][]; fields?: string[] }[];
}
export class EvaluateAccessDto {
  @ApiProperty() @IsString() @S(60) subjectPatientId!: string;
  @ApiProperty() @IsString() @S(120) resource!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(40) field?: string;
  @ApiProperty({ enum: ACTIONS }) @IsIn(ACTIONS as unknown as string[]) action!: (typeof ACTIONS)[number];
  @ApiProperty({ enum: PURPOSES }) @IsIn(PURPOSES as unknown as string[]) purpose!: (typeof PURPOSES)[number];
  @ApiProperty({ enum: CHANNELS }) @IsIn(CHANNELS as unknown as string[]) channel!: (typeof CHANNELS)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @S(60) facilityId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(80) visitRef?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() visitOpen?: boolean;
}
export class IssueChallengeDto {
  @ApiProperty() @IsString() @S(60) subjectPatientId!: string;
  @ApiProperty() @IsString() @S(60) recipientUserId!: string;
  @ApiProperty({ enum: PURPOSES }) @IsIn(PURPOSES as unknown as string[]) purpose!: (typeof PURPOSES)[number];
  @ApiProperty() @IsArray() items!: { resource: string; fields?: string[]; actions: (typeof ACTIONS)[number][] }[];
  @ApiProperty({ enum: DURATIONS }) @IsIn(DURATIONS as unknown as string[]) duration!: (typeof DURATIONS)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @S(80) visitRef?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(40) visitEndsAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(30) @Max(300) ttlSeconds?: number;
}
export class RedeemChallengeDto { @ApiProperty() @IsString() @IsNotEmpty() @S(120) secret!: string }

export class UploadVaultDto {
  @ApiProperty() @IsString() @S(60) subjectPatientId!: string;
  @ApiProperty({ enum: VAULT_CATEGORIES }) @IsIn(VAULT_CATEGORIES as unknown as string[]) category!: (typeof VAULT_CATEGORIES)[number];
  @ApiProperty() @IsString() @S(160) title!: string;
  @ApiProperty() @IsString() @S(60) mimeType!: string;
  @ApiProperty({ description: "Base64 content, at most 5 MB decoded" }) @IsString() @MaxLength(8_000_000) contentBase64!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(64) claimedSha256?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(10) documentDate?: string;
}
export class IssueVaultDto {
  @ApiProperty() @IsString() @S(60) subjectPatientId!: string;
  @ApiProperty({ enum: VAULT_CATEGORIES }) @IsIn(VAULT_CATEGORIES as unknown as string[]) category!: (typeof VAULT_CATEGORIES)[number];
  @ApiProperty() @IsString() @S(160) title!: string;
  @ApiProperty() @IsString() @S(120) issuerName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(10) documentDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(60) mimeType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(8_000_000) contentBase64?: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() structured?: Record<string, unknown>;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(60) sourceSystem?: string;
}
export class VaultChangeRequestDto {
  @ApiProperty() @IsString() @S(60) subjectPatientId!: string;
  @ApiProperty({ enum: ["RELEASE", "CORRECTION"] }) @IsIn(["RELEASE", "CORRECTION"]) kind!: "RELEASE" | "CORRECTION";
  @ApiPropertyOptional() @IsOptional() @IsString() @S(60) itemId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(40) category?: string;
  @ApiProperty() @IsString() @S(1000) note!: string;
}
export class ResolveVaultRequestDto {
  @ApiProperty() @IsBoolean() approve!: boolean;
  @ApiProperty() @IsString() @S(1000) resolutionNote!: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() replacement?: Record<string, unknown>;
}
export class ReplaceUploadDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @S(160) title?: string;
  @ApiProperty() @IsString() @S(60) mimeType!: string;
  @ApiProperty() @IsString() @MaxLength(8_000_000) contentBase64!: string;
  @ApiProperty() @IsString() @S(500) note!: string;
}
export class EmergencyCardDto { @ApiProperty() @IsString() @S(60) subjectPatientId!: string; @ApiProperty() @IsObject() card!: Record<string, unknown> }
export class ReviewDto { @ApiProperty() @IsBoolean() approve!: boolean }
export class StaffReadDto {
  @ApiProperty({ enum: PURPOSES }) @IsIn(PURPOSES as unknown as string[]) purpose!: (typeof PURPOSES)[number];
  @ApiProperty({ enum: ["VIEW", "DOWNLOAD"] }) @IsIn(["VIEW", "DOWNLOAD"]) action!: "VIEW" | "DOWNLOAD";
  @ApiProperty({ enum: ["API", "IMAGE", "JOB", "EXPORT"] }) @IsIn(["API", "IMAGE", "JOB", "EXPORT"]) channel!: "API" | "IMAGE" | "JOB" | "EXPORT";
  @ApiPropertyOptional() @IsOptional() @IsString() @S(60) facilityId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(80) visitRef?: string;
}
export class ExportRequestDto {
  @ApiProperty() @IsString() @S(60) subjectPatientId!: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() itemIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @S(10) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(10) to?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @S(120) issuer?: string;
  @ApiProperty({ description: "ORIGINAL_FILES, STRUCTURED_JSON. PDF_SUMMARY, FHIR_R4 and DICOM are refused (documented gaps)." }) @IsArray() formats!: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @S(60) recipientUserId?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(168) ttlHours?: number;
  @ApiPropertyOptional({ enum: ["en", "ar"] }) @IsOptional() @IsIn(["en", "ar"]) locale?: "en" | "ar";
}
