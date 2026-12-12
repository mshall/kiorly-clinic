import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";

export class CheckInPlanDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(60) clinicId!: string;
  @ApiProperty({ description: "The patient the person at the desk is identified as" }) @IsString() @IsNotEmpty() @MaxLength(60) patientId!: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) intakeFieldsMissing?: string[];
}
export class ConsentDto {
  @ApiProperty() @IsBoolean() treatment!: boolean;
  @ApiProperty() @IsBoolean() dataSharing!: boolean;
  @ApiProperty() @IsBoolean() messaging!: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() revoked?: boolean;
}
export class RegistrationPlanDto {
  @ApiProperty({ enum: ["SELF", "PASSPORT", "QR", "KIOSK", "MOBILE", "ASSISTED"] }) @IsIn(["SELF", "PASSPORT", "QR", "KIOSK", "MOBILE", "ASSISTED"]) channel!: "SELF" | "PASSPORT" | "QR" | "KIOSK" | "MOBILE" | "ASSISTED";
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) nationalId?: string;
  @ApiPropertyOptional({ description: "Staff looked at the identity document" }) @IsOptional() @IsBoolean() nationalIdSeenByStaff?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() contactOtpVerified?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() subjectIsMinorOrIncapable?: boolean;
  @ApiProperty({ type: ConsentDto }) @ValidateNested() @Type(() => ConsentDto) consent!: ConsentDto;
  @ApiProperty({ type: [String], description: "Names of the fields already collected (not their values)" }) @IsArray() @IsString({ each: true }) provided!: string[];
}
export class DocumentIntakeDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200) filename!: string;
  @ApiProperty() @IsString() @MaxLength(100) mime!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(25_000_000) sizeBytes!: number;
  @ApiProperty({ description: "SHA-256 of the file, 64 hex characters" }) @Matches(/^[a-f0-9]{64}$/) sha256!: string;
}
