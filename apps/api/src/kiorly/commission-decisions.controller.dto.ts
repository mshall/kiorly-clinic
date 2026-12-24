import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsOptional, IsString } from "class-validator";
import { Lenient } from "../common/lenient-dto";

/** Body of `override` (was an inline type, which class-validator cannot check). Unknown fields are ignored, as before. */
@Lenient()
export class CommissionDecisionsOverrideBodyDto {
  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  appointmentId?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  note?: string;
}

/** D-AP: audited attribution correction (platform super admin only). */
@Lenient()
export class AttributionCorrectionBodyDto {
  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  appointmentId?: string;

  @ApiPropertyOptional({ type: String, description: "PROVIDER_LED | MARKETPLACE | UNATTRIBUTED" })
  @IsOptional()
  @IsString()
  toOrigin?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ type: String, description: "Opaque reference to the evidence that supports the correction (required)" })
  @IsOptional()
  @IsString()
  evidenceRef?: string;

  @ApiPropertyOptional({ type: String, description: "Reference to the recorded approval of a retroactive charge" })
  @IsOptional()
  @IsString()
  authorizationRef?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @IsBoolean()
  retroactiveCharge?: boolean;
}
