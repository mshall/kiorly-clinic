import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { Equals, IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { RegistrationFieldsDto } from "../patient-identity/registration.dto.contract";

export class CreateKioskSessionDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(60) clinicId!: string;
  @ApiPropertyOptional({ maxLength: 60 }) @IsOptional() @IsString() @MaxLength(60) label?: string;
  @ApiPropertyOptional({ description: "Hours the session stays valid (default 12, max 24)" }) @IsOptional() @IsInt() @Min(1) @Max(24) hours?: number;
}

const KEY = { minLength: 8, maxLength: 80 } as const;

export class KioskNewPatientDto {
  @ApiProperty({ type: RegistrationFieldsDto }) @ValidateNested() @Type(() => RegistrationFieldsDto) fields!: RegistrationFieldsDto;
  @ApiProperty({ description: "Must be true: the patient accepted the privacy notice shown on the kiosk" }) @IsBoolean() @Equals(true) consentAccepted!: boolean;
  @ApiProperty(KEY) @IsString() @MinLength(8) @MaxLength(80) @Matches(/^[A-Za-z0-9_-]+$/) idempotencyKey!: string;
}

/** Confirm-your-identity step: at least two of these must agree on the SAME person. Nothing else is accepted. */
export class KioskIdentifyDto {
  @ApiPropertyOptional({ maxLength: 40 }) @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @ApiPropertyOptional({ example: "1990-01-31" }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) dob?: string;
  @ApiPropertyOptional({ maxLength: 40 }) @IsOptional() @IsString() @MaxLength(40) nationalId?: string;
  @ApiPropertyOptional({ maxLength: 40, description: "Booking reference (only together with the date of birth)" }) @IsOptional() @IsString() @MaxLength(40) bookingRef?: string;
}

export class KioskCheckInDto extends KioskIdentifyDto {
  @ApiProperty(KEY) @IsString() @MinLength(8) @MaxLength(80) @Matches(/^[A-Za-z0-9_-]+$/) idempotencyKey!: string;
}

export class KioskPassportRedeemDto {
  @ApiProperty({ maxLength: 2000 }) @IsString() @MinLength(8) @MaxLength(2000) token!: string;
  @ApiProperty({ description: "Must be true: the patient accepted the privacy notice shown on the kiosk" }) @IsBoolean() @Equals(true) consentAccepted!: boolean;
  @ApiProperty(KEY) @IsString() @MinLength(8) @MaxLength(80) @Matches(/^[A-Za-z0-9_-]+$/) idempotencyKey!: string;
}

/** Receptionist at the kiosk (V5.1): one short free-text message. Nothing else is accepted and nothing about a person is returned. */
export class KioskAssistDto {
  @ApiProperty({ maxLength: 500 }) @IsString() @IsNotEmpty() @MaxLength(500) text!: string;
}
