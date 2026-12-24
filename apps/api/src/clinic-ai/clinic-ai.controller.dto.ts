import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, Min } from "class-validator";
import { Lenient } from "../common/lenient-dto";

/** Body of `startScribe` (was an inline type, which class-validator cannot check). Unknown fields are ignored, as before. */
@Lenient()
export class ClinicAiStartScribeBodyDto {
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsBoolean()
  patientConsent?: boolean;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsBoolean()
  retainAudioAfterSignOff?: boolean;
}

/** Body of `uploadAudio` (was an inline type, which class-validator cannot check). Unknown fields are ignored, as before. */
@Lenient()
export class ClinicAiUploadAudioBodyDto {
  @ApiProperty({ type: Number })
  @Type(() => Number)
  @IsNumber()
  seq!: number;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiProperty({ type: String })
  @IsString()
  payloadB64!: string;
}

/** Body of `stopScribe` (was an inline type, which class-validator cannot check). Unknown fields are ignored, as before. */
@Lenient()
export class ClinicAiStopScribeBodyDto {
  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  audioSeconds?: number;

  /** How many audio chunks the client recorded; the server refuses to draft when it holds fewer. */
  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  expectedChunks?: number;

  /** The clinician accepted drafting from incomplete audio; the draft is permanently marked. */
  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsBoolean()
  acknowledgeIncomplete?: boolean;
}
