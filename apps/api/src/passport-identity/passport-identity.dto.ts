import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from "class-validator";

export const CLAIM_METHOD_VALUES = ["INVITATION", "VISIT_QR", "INVOICE_LINK", "RECEPTION_CODE", "PORTAL_REQUEST", "MANUAL_REVIEW"] as const;
export const ASSURANCE_VALUES = ["IA0", "IA1", "IA2", "IA3", "IA4"] as const;
export const RECOVERY_KIND_VALUES = ["CHANGED_PHONE", "REASSIGNED_SIM", "INACCESSIBLE_EMAIL", "SHARED_CONTACT", "DUPLICATE_ACCOUNT", "WRONG_LINKAGE", "NAME_CHANGE", "RELOCATION", "AGE_TRANSITION", "CONTESTED_REPRESENTATION", "DECEASED_REQUEST"] as const;

export class PresentedFactorsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) localNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) nationalId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) mobile?: string;
  @ApiPropertyOptional({ description: "YYYY-MM-DD" }) @IsOptional() @IsString() @MaxLength(10) dob?: string;
}

export class SubmitClaimDto {
  @ApiProperty({ description: "Opaque reference of the claimant's account or person. Never a national id or phone." }) @IsString() @IsNotEmpty() @MaxLength(80) claimantRef!: string;
  @ApiProperty({ enum: ASSURANCE_VALUES }) @IsIn(ASSURANCE_VALUES as unknown as string[]) claimantAssurance!: (typeof ASSURANCE_VALUES)[number];
  @ApiProperty({ enum: CLAIM_METHOD_VALUES }) @IsIn(CLAIM_METHOD_VALUES as unknown as string[]) method!: (typeof CLAIM_METHOD_VALUES)[number];
  @ApiProperty({ description: "The claimant proved possession of the invitation, QR, link or code. Never counted as a knowledge factor." }) @IsBoolean() possessionVerified!: boolean;
  @ApiPropertyOptional({ description: "Staff verified an identity document (needed for sensitive records)" }) @IsOptional() @IsBoolean() documentVerified?: boolean;
  @ApiPropertyOptional({ description: "Retry key. A retried submit with the same key returns the first claim and stores nothing new." }) @IsOptional() @IsString() @MinLength(8) @MaxLength(80) idempotencyKey?: string;
  @ApiProperty({ type: PresentedFactorsDto }) @ValidateNested() @Type(() => PresentedFactorsDto) presented!: PresentedFactorsDto;
}

export class ConfirmClaimDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) claimantRef!: string;
  @ApiProperty({ description: "Only an explicit true links the record" }) @IsBoolean() affirmative!: boolean;
}

export class ReviewVoteDto {
  @ApiProperty() @IsBoolean() approve!: boolean;
}

export class OpenRecoveryCaseDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) accountRef!: string;
  @ApiProperty({ enum: RECOVERY_KIND_VALUES }) @IsIn(RECOVERY_KIND_VALUES as unknown as string[]) kind!: (typeof RECOVERY_KIND_VALUES)[number];
}

export class VerifyRecoveryDto {
  @ApiProperty({ enum: ASSURANCE_VALUES }) @IsIn(ASSURANCE_VALUES as unknown as string[]) evidenceAssurance!: (typeof ASSURANCE_VALUES)[number];
  @ApiProperty({ description: "The evidence does not come from the contact being replaced" }) @IsBoolean() independentOfContact!: boolean;
  @ApiPropertyOptional({ description: "New contact, kept only as a keyed hash. A change starts a cooling period." }) @IsOptional() @IsString() @MaxLength(120) newContact?: string;
}

export class AccountRefDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) accountRef!: string;
  @ApiPropertyOptional({ description: "Completed recovery case required to unfreeze" }) @IsOptional() @IsString() @MaxLength(80) caseId?: string;
}
