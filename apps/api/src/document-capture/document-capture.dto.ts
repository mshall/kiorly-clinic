import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsArray, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { ALL_CAPTURE_MODES, CAPTURE_MIME_ALLOWLIST, PART_ROLES } from "./capture-modes";

const SHA = /^[a-f0-9]{64}$/;
const KEY = /^[A-Za-z0-9_-]{8,128}$/;

/** Multipart text fields that accompany one chunk (the `file` field carries the bytes). Numbers arrive as strings and are converted. */
export class CaptureChunkFieldsDto {
  @ApiProperty({ enum: ALL_CAPTURE_MODES }) @IsString() mode!: string;
  @ApiProperty({ minimum: 1, maximum: 100 }) @Type(() => Number) @IsInt() @Min(1) @Max(100) partCount!: number;
  @ApiProperty({ enum: PART_ROLES }) @IsIn([...PART_ROLES]) role!: string;
  @ApiProperty({ enum: CAPTURE_MIME_ALLOWLIST }) @IsString() @MaxLength(40) mime!: string;
  @ApiProperty({ description: "Declared size of the whole part in bytes" }) @Type(() => Number) @IsInt() @Min(1) byteSize!: number;
  @ApiProperty({ description: "SHA-256 of the whole part (hex). A hint: the server recomputes it." }) @Matches(SHA) sha256!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(1000) chunkCount!: number;
  @ApiProperty({ description: "Byte offset of this chunk inside the part" }) @Type(() => Number) @IsInt() @Min(0) chunkOffset!: number;
  @ApiPropertyOptional({ description: "Optional patient of this organisation the document belongs to" }) @IsOptional() @IsString() @MaxLength(64) patientId?: string;
}

export class CapturePartDeclarationDto {
  @ApiProperty({ enum: CAPTURE_MIME_ALLOWLIST }) @IsString() @MaxLength(40) mime!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) byteSize!: number;
  @ApiProperty() @Matches(SHA) sha256!: string;
  @ApiProperty({ enum: PART_ROLES }) @IsIn([...PART_ROLES]) role!: string;
}

export class CaptureCompleteBodyDto {
  @ApiProperty({ enum: ALL_CAPTURE_MODES }) @IsString() mode!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) patientId?: string;
  @ApiProperty({ type: [CapturePartDeclarationDto] }) @IsArray() @ValidateNested({ each: true }) @Type(() => CapturePartDeclarationDto) parts!: CapturePartDeclarationDto[];
  @ApiPropertyOptional({ description: "SDK ProcessingMetadata (allowlisted server side; unknown fields are dropped)" }) @IsOptional() @IsObject() metadata?: Record<string, unknown>;
}

/** Single-request upload (web and small files): multipart `file` plus these text fields. */
export class CaptureSingleUploadFieldsDto {
  @ApiProperty({ enum: ALL_CAPTURE_MODES }) @IsString() mode!: string;
  @ApiProperty({ description: "8 to 128 characters of A-Z a-z 0-9 _ -" }) @Matches(KEY) idempotencyKey!: string;
  @ApiPropertyOptional() @IsOptional() @Matches(SHA) sha256?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) patientId?: string;
  @ApiPropertyOptional({ description: "JSON text of the SDK ProcessingMetadata" }) @IsOptional() @IsString() @MaxLength(4000) metadata?: string;
}
