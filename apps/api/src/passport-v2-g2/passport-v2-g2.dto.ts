import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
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
