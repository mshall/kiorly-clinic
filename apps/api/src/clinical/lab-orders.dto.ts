import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDefined, IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from "class-validator";
import { Lenient } from "../common/lenient-dto";

export class LabTestDto {
  @ApiPropertyOptional({ description: "Id of a service-catalogue item (preferred: brings the LOINC / lab-code mapping)" }) @IsOptional() @IsString() catalogItemId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) code?: string;
  @ApiPropertyOptional({ description: "Required for a free-text test; it is then flagged unmapped" }) @IsOptional() @IsString() @MaxLength(200) nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) nameAr?: string;
  @ApiPropertyOptional({ example: "2345-7" }) @IsOptional() @IsString() @MaxLength(16) loincNum?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) labTestCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) specimenType?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() fasting?: boolean;
}

export class CreateLabOrderDto {
  @ApiProperty() @IsString() clinicId!: string;
  @ApiProperty() @IsString() patientId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() encounterId?: string;
  @ApiPropertyOptional({ enum: ["ROUTINE", "URGENT", "STAT"] }) @IsOptional() @IsIn(["ROUTINE", "URGENT", "STAT"]) priority?: "ROUTINE" | "URGENT" | "STAT";
  @ApiPropertyOptional({ enum: ["LAB_VISIT", "HOME", "EITHER"] }) @IsOptional() @IsIn(["LAB_VISIT", "HOME", "EITHER"]) collectionType?: "LAB_VISIT" | "HOME" | "EITHER";
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) clinicalInfo?: string;
  @ApiPropertyOptional({ nullable: true, description: "Eligible laboratory id, or null/omitted to leave the choice to the patient" }) @IsOptional() @IsString() preferredLabId?: string | null;
  @ApiProperty({ type: [LabTestDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(80) @ValidateNested({ each: true }) @Type(() => LabTestDto) tests!: LabTestDto[];
}

export class CreateTelehealthLabOrderDto {
  @ApiPropertyOptional({ enum: ["ROUTINE", "URGENT", "STAT"] }) @IsOptional() @IsIn(["ROUTINE", "URGENT", "STAT"]) priority?: "ROUTINE" | "URGENT" | "STAT";
  @ApiPropertyOptional({ enum: ["LAB_VISIT", "HOME", "EITHER"] }) @IsOptional() @IsIn(["LAB_VISIT", "HOME", "EITHER"]) collectionType?: "LAB_VISIT" | "HOME" | "EITHER";
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) clinicalInfo?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() preferredLabId?: string | null;
  @ApiProperty({ type: [LabTestDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(80) @ValidateNested({ each: true }) @Type(() => LabTestDto) tests!: LabTestDto[];
}

export class UpdateLabOrderDto {
  @ApiPropertyOptional({ enum: ["ROUTINE", "URGENT", "STAT"] }) @IsOptional() @IsIn(["ROUTINE", "URGENT", "STAT"]) priority?: "ROUTINE" | "URGENT" | "STAT";
  @ApiPropertyOptional({ enum: ["LAB_VISIT", "HOME", "EITHER"] }) @IsOptional() @IsIn(["LAB_VISIT", "HOME", "EITHER"]) collectionType?: "LAB_VISIT" | "HOME" | "EITHER";
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) clinicalInfo?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() preferredLabId?: string | null;
  @ApiPropertyOptional({ type: [LabTestDto] }) @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(80) @ValidateNested({ each: true }) @Type(() => LabTestDto) tests?: LabTestDto[];
}

export class IssueLabOrderDto {
  @ApiPropertyOptional({ description: "Set true to issue although the patient has an open order for some of the same tests (audited)" }) @IsOptional() @IsBoolean() acknowledgeDuplicates?: boolean;
}

export class AmendLabOrderDto extends UpdateLabOrderDto {
  @ApiPropertyOptional({ enum: ["AMENDED", "TESTS_ADDED", "TESTS_REMOVED", "CORRECTED", "OTHER"] }) @IsOptional() @IsIn(["AMENDED", "TESTS_ADDED", "TESTS_REMOVED", "CORRECTED", "OTHER"]) reasonCode?: "AMENDED" | "TESTS_ADDED" | "TESTS_REMOVED" | "CORRECTED" | "OTHER";
  @ApiPropertyOptional() @IsOptional() @IsBoolean() acknowledgeDuplicates?: boolean;
}

export class CancelLabOrderDto {
  @ApiPropertyOptional({ enum: ["ISSUED_IN_ERROR", "CLINICAL_CHANGE", "PATIENT_REQUEST", "DUPLICATE", "OTHER"] }) @IsOptional() @IsIn(["ISSUED_IN_ERROR", "CLINICAL_CHANGE", "PATIENT_REQUEST", "DUPLICATE", "OTHER"]) reasonCode?: "ISSUED_IN_ERROR" | "CLINICAL_CHANGE" | "PATIENT_REQUEST" | "DUPLICATE" | "OTHER";
  @ApiProperty({ minLength: 3, maxLength: 500 }) @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}

export class DuplicateCheckDto {
  @ApiProperty() @IsString() patientId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() excludeOrderId?: string;
  @ApiProperty({ type: [LabTestDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(80) @ValidateNested({ each: true }) @Type(() => LabTestDto) tests!: LabTestDto[];
}

export class LabMappingDto {
  @ApiPropertyOptional({ nullable: true, example: "2345-7" }) @IsOptional() @IsString() @MaxLength(16) loincNum?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(64) labTestCode?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(80) specimenType?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsBoolean() fasting?: boolean | null;
  @ApiPropertyOptional({ nullable: true, description: "Where the code came from (e.g. the LOINC release under the organisation's licence)" }) @IsOptional() @IsString() @MaxLength(200) source?: string | null;
}

export class AckCriticalDto {
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ReviewResultDto {
  @ApiPropertyOptional({ enum: ["NO_ACTION", "FOLLOW_UP_NEEDED", "PATIENT_CONTACTED", "ESCALATED"] }) @IsOptional() @IsString() outcomeCode?: string;
}

export class LinkFollowUpDto {
  @ApiProperty() @IsString() appointmentId!: string;
}

/** Kiorly envelope for an inbound lab event. Lenient: envelope fields we do not use (aggregateType, occurredAt, target ...) are dropped, never a 400. */
@Lenient()
export class LabInboundEventDto {
  @ApiProperty({ enum: ["LabOrderStatusChanged", "LabResultReleased", "LabStructuredResultsShared", "LabCriticalEscalated", "LabReportRevoked", "LabReportCorrected"] }) @IsString() @MaxLength(60) type!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) eventId?: string;
  @ApiProperty({ type: Object, description: "The event data exactly as in kiorly-contracts 1.17.0" }) @IsDefined() @IsObject() data!: Record<string, unknown>;
}

@Lenient()
export class LabDirectoryEntryDto {
  @ApiProperty() @IsString() @MaxLength(120) labId!: string;
  @ApiProperty() @IsString() @MaxLength(200) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() verifiedByKiorly?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() acceptsHome?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}

@Lenient()
export class LabDirectoryDto {
  @ApiProperty({ type: [LabDirectoryEntryDto] }) @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => LabDirectoryEntryDto) labs!: LabDirectoryEntryDto[];
}

export class ClaimCodeDto {
  @ApiProperty() @IsString() patientId!: string;
  @ApiPropertyOptional({ minimum: 1, maximum: 168, description: "Hours the code stays valid (default 72)" }) @IsOptional() ttlHours?: number;
}

export class RejectExternalOrderDto {
  @ApiProperty({ minLength: 3, maxLength: 500 }) @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}

export class AdoptExternalOrderDto {
  @ApiProperty({ description: "The clinic that will issue the order" }) @IsString() clinicId!: string;
  @ApiPropertyOptional({ enum: ["ROUTINE", "URGENT", "STAT"] }) @IsOptional() @IsIn(["ROUTINE", "URGENT", "STAT"]) priority?: "ROUTINE" | "URGENT" | "STAT";
  @ApiPropertyOptional({ maxLength: 500 }) @IsOptional() @IsString() @MaxLength(500) clinicalInfo?: string;
  @ApiPropertyOptional({ type: [LabTestDto], description: "Tests typed by the doctor from the document (replaces the claimed tests)" }) @IsOptional() @IsArray() @ArrayMaxSize(80) @ValidateNested({ each: true }) @Type(() => LabTestDto) tests?: LabTestDto[];
}

export class UpsertLabPolicyDto {
  @ApiProperty({ enum: ["LOINC", "CODE", "NAME"] }) @IsIn(["LOINC", "CODE", "NAME"]) matchKind!: "LOINC" | "CODE" | "NAME";
  @ApiProperty({ minLength: 2, maxLength: 120 }) @IsString() @MinLength(2) @MaxLength(120) matchValue!: string;
  @ApiProperty({ enum: ["RESTRICTED", "CONTROLLED"] }) @IsIn(["RESTRICTED", "CONTROLLED"]) classification!: "RESTRICTED" | "CONTROLLED";
  @ApiProperty({ enum: ["BLOCK", "ALLOW"], description: "BLOCK refuses the test for electronic ordering; ALLOW (organisation owner only) permits a test the platform list blocks and needs a reason of 10+ characters" }) @IsIn(["BLOCK", "ALLOW"]) effect!: "BLOCK" | "ALLOW";
  @ApiProperty({ minLength: 3, maxLength: 300 }) @IsString() @MinLength(3) @MaxLength(300) reason!: string;
}
