import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { VisitCollectionDto } from "../../common/dto/visit-collection.dto";

export class UpdateEncounterDto {
  /**
   * Slice C T12 (opt-in): the `updatedAt` of the draft this edit was made against (an offline client sends the value it last saw). When the draft has moved on since, the write is refused with 409
   * ENCOUNTER_CONFLICT and the server's current values, so nothing is overwritten silently; the same edit sent again after it was applied is answered 200 and applied once. Absent: the previous
   * last-write-wins behaviour, unchanged.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  baseUpdatedAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  visitType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  chiefComplaint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subjective?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  objective?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assessment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  plan?: string;

  @ApiPropertyOptional({ type: Object, description: "Optional legacy vitals map" })
  @IsOptional()
  @IsObject()
  vitalsJson?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(400)
  heartRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  spo2?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(300)
  bpSystolic?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  bpDiastolic?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(30)
  @Max(45)
  temperature?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(500)
  weightKg?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(280)
  heightCm?: number;

  @ApiPropertyOptional({ description: "True when clinician confirms no medications prescribed" })
  @IsOptional()
  @IsBoolean()
  noMedications?: boolean;

  @ApiPropertyOptional({ description: "Visit fee amount (editable while encounter is draft)" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  visitFeeAmount?: number;

  @ApiPropertyOptional({ description: "Visit fee currency; defaults to clinic default currency" })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  visitFeeCurrency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clinicalTemplateId?: string;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  specialtyFormResponses?: Record<string, unknown>;

  @ApiPropertyOptional({ description: "Schedule follow-up N weeks after finalize (e.g. 2)" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  followUpWeeks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  followUpNote?: string;

  @ApiPropertyOptional({
    type: VisitCollectionDto,
    description: "How the visit fee was collected (when updating fee or payment method)",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => VisitCollectionDto)
  visitCollection?: VisitCollectionDto;
}
