import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { ASSET_KINDS } from "./guest-claim.core";
import { CHANNELS, SERVICES } from "./registration-context.core";

export class IssueGuestClaimDto {
  @ApiProperty({ enum: ASSET_KINDS }) @IsIn(ASSET_KINDS as unknown as string[]) assetKind!: (typeof ASSET_KINDS)[number];
  @ApiProperty({ description: "Only INVOICE is resolvable today; medical kinds need a release-status adapter (BLOCKED)." }) @IsString() @MaxLength(40) sourceType!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) sourceId!: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(24 * 90) ttlHours?: number;
}
export class AttemptGuestClaimDto {
  @ApiProperty({ description: "Opaque person or account reference of the claimant." }) @IsString() @IsNotEmpty() @MaxLength(80) claimantRef!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) claimId!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() contactOtpVerified?: boolean;
  @ApiPropertyOptional({ enum: ["IA0", "IA1", "IA2", "IA3"] }) @IsOptional() @IsIn(["IA0", "IA1", "IA2", "IA3"]) claimantAssurance?: "IA0" | "IA1" | "IA2" | "IA3";
  @ApiPropertyOptional({ description: "Presented once, compared on the server, never stored." }) @IsOptional() @IsString() @MaxLength(10) dob?: string;
  @ApiPropertyOptional({ description: "Presented once, compared on the server, never stored." }) @IsOptional() @IsString() @MaxLength(32) nationalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() presentedReceiptPhoto?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() presentedInvoiceNumber?: boolean;
}
export class ReverseGuestClaimDto {
  @ApiProperty() @IsString() @MaxLength(300) reason!: string;
  @ApiProperty({ description: "A different reviewer in the same organisation (two-person rule)." }) @IsString() @IsNotEmpty() @MaxLength(80) secondReviewer!: string;
}
export class RegTimingDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) sessionId!: string;
  @ApiProperty({ enum: SERVICES }) @IsIn(SERVICES as unknown as string[]) product!: string;
  @ApiProperty({ enum: ["EXISTING_UNCOMPLICATED", "FIRST_VISIT", "RECEIPT_LINK", "FAMILY_SELECTION", "MANUAL"] }) @IsIn(["EXISTING_UNCOMPLICATED", "FIRST_VISIT", "RECEIPT_LINK", "FAMILY_SELECTION", "MANUAL"]) cohort!: string;
  @ApiProperty({ enum: ["CONFIRMED", "REFUSED", "DUPLICATE_SUBMISSION", "ABANDONED", "BLOCKED"] }) @IsIn(["CONFIRMED", "REFUSED", "DUPLICATE_SUBMISSION", "ABANDONED", "BLOCKED"]) outcome!: string;
  @ApiPropertyOptional({ description: "First action to confirmed registration, milliseconds." }) @IsOptional() @IsInt() @Min(0) @Max(3_600_000) totalMs?: number;
  @ApiPropertyOptional({ description: "Time spent waiting on verification (OTP, document), milliseconds. Active time = total - verification." }) @IsOptional() @IsInt() @Min(0) @Max(3_600_000) verificationMs?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) blocker?: string;
}
export class RegRequirementsDto {
  @ApiProperty() @IsString() @MaxLength(8) market!: string;
  @ApiProperty({ enum: SERVICES }) @IsIn(SERVICES as unknown as string[]) service!: (typeof SERVICES)[number];
  @ApiProperty({ enum: CHANNELS }) @IsIn(CHANNELS as unknown as string[]) channel!: (typeof CHANNELS)[number];
  @ApiProperty({ enum: ["IA0", "IA1", "IA2", "IA3"] }) @IsIn(["IA0", "IA1", "IA2", "IA3"]) assurance!: "IA0" | "IA1" | "IA2" | "IA3";
}

export class AssetReleaseDto {
  @ApiProperty({ enum: ["INVOICE", "APPOINTMENT", "CLINICAL_ORDER", "CARE_PLAN"] }) @IsIn(["INVOICE", "APPOINTMENT", "CLINICAL_ORDER", "CARE_PLAN"]) sourceType!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) sourceId!: string;
  @ApiProperty({ enum: ["RELEASED", "REVOKED", "WITHDRAWN"] }) @IsIn(["RELEASED", "REVOKED", "WITHDRAWN"]) status!: "RELEASED" | "REVOKED" | "WITHDRAWN";
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
}
export class ClaimAccessDto { @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) claimantRef!: string }

export class CreateRelationshipDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) fromPatientId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) toPatientId!: string;
  @ApiProperty({ enum: ["SELF", "PARENT_OF", "GUARDIAN_OF", "SPOUSE_OF", "CAREGIVER_OF", "PROVIDER_PATIENT", "REFERRER_OF"] }) @IsIn(["SELF", "PARENT_OF", "GUARDIAN_OF", "SPOUSE_OF", "CAREGIVER_OF", "PROVIDER_PATIENT", "REFERRER_OF"]) type!: string;
  @ApiProperty({ enum: ["PATIENT_DECLARED", "STAFF_REGISTERED", "IMPORTED", "CLAIM", "REFERRAL"] }) @IsIn(["PATIENT_DECLARED", "STAFF_REGISTERED", "IMPORTED", "CLAIM", "REFERRAL"]) origin!: "PATIENT_DECLARED" | "STAFF_REGISTERED" | "IMPORTED" | "CLAIM" | "REFERRAL";
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) purpose!: string;
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) scope!: string[];
  @ApiPropertyOptional({ type: [String], description: "Ids of real consent grants about the subject. A relationship is not consent." }) @IsOptional() @IsArray() @IsString({ each: true }) grantRefs?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) effectiveTo?: string;
}
export class RevokeRelationshipDto { @ApiProperty() @IsString() @MaxLength(300) reason!: string }
export class RelationshipAccessDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) actor!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) subject!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(40) scope!: string;
}

export class FieldRuleDto {
  @ApiProperty() @IsString() @MaxLength(8) market!: string;
  @ApiProperty({ enum: SERVICES }) @IsIn(SERVICES as unknown as string[]) service!: (typeof SERVICES)[number];
  @ApiPropertyOptional({ enum: CHANNELS }) @IsOptional() @IsIn(CHANNELS as unknown as string[]) channel?: string;
  @ApiPropertyOptional({ enum: ["IA0", "IA1", "IA2", "IA3"] }) @IsOptional() @IsIn(["IA0", "IA1", "IA2", "IA3"]) assurance?: string;
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) add!: string[];
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) remove!: string[];
}

export class ProposeChangeDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) subjectPatientId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(60) field!: string;
  @ApiProperty({ enum: ["PHONE", "EMAIL", "IDENTITY_NAME", "ADDRESS", "INSURANCE", "ALLERGY", "OTHER_CLINICAL"] }) @IsIn(["PHONE", "EMAIL", "IDENTITY_NAME", "ADDRESS", "INSURANCE", "ALLERGY", "OTHER_CLINICAL"]) fieldClass!: "PHONE" | "EMAIL" | "IDENTITY_NAME" | "ADDRESS" | "INSURANCE" | "ALLERGY" | "OTHER_CLINICAL";
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) newValue!: string;
  @ApiProperty() @IsInt() @Min(0) baseRevision!: number;
  @ApiProperty({ description: "Clinic id that holds the source of truth." }) @IsString() @IsNotEmpty() @MaxLength(80) sourceOfTruth!: string;
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) selectedRecipients!: string[];
  @ApiProperty({ type: [String], description: "Recipients the patient explicitly authorized. Selected but not authorized recipients are dropped." }) @IsArray() @IsString({ each: true }) patientAuthorizedRecipients!: string[];
}
export class ReviewChangeDto {
  @ApiProperty() @IsBoolean() approve!: boolean;
  @ApiPropertyOptional({ description: "Front-desk assisted confirmation by the patient (address, insurance)." }) @IsOptional() @IsBoolean() patientConfirmed?: boolean;
  @ApiPropertyOptional({ description: "The new phone or email was re-verified." }) @IsOptional() @IsBoolean() contactReverified?: boolean;
}
export class ChangeRecipientDto { @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) recipient!: string }
export class ResolveConflictDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) recipient!: string;
  @ApiProperty({ enum: ["INCOMING", "RECIPIENT"] }) @IsIn(["INCOMING", "RECIPIENT"]) keep!: "INCOMING" | "RECIPIENT";
}
