import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsArray, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from "class-validator";
import { Lenient } from "../common/lenient-dto";

const STEPS = ["APPLY_PAY", "APPLY_BOOKING", "QUERY_STATUS", "COMPENSATE", "RETRY_SECOND_GATEWAY"] as const;
const PAY = ["SUCCEEDED", "FAILED", "PENDING", "AMBIGUOUS_TIMEOUT", "NONE"] as const;

@Lenient()
export class PayBookingSimulateBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(80)
  scenarioId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  intentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  billedMinor?: number;

  @ApiPropertyOptional({ isArray: true, enum: STEPS })
  @IsOptional()
  @IsArray()
  @IsIn(STEPS, { each: true })
  steps?: Array<(typeof STEPS)[number]>;

  @ApiPropertyOptional({ enum: PAY })
  @IsOptional()
  @IsIn(PAY)
  ambiguousAs?: (typeof PAY)[number];
}
