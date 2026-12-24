import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Allow, IsOptional, IsString } from "class-validator";
import { Lenient } from "../common/lenient-dto";

/** Body of `POST /direct/v1/holds`. The hold reference is the `Idempotency-Key` header, not a body field. */
@Lenient()
export class DirectSiteHoldBodyDto {
  @ApiProperty() @IsString() clinicId!: string;
  @ApiProperty() @IsString() clinicianId!: string;
  @ApiProperty() @IsString() typeId!: string;
  @ApiProperty({ description: "ISO 8601 start of the slot" }) @IsString() startsAt!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() endsAt?: string;
  @ApiPropertyOptional({ description: "Market code; a different one than the organisation's own is refused (409 CROSS_MARKET_BOOKING)" }) @IsOptional() @IsString() market?: string;
  @ApiPropertyOptional({ description: "Required for HOME visit types, ignored (never stored) for in-clinic types", type: Object }) @IsOptional() @Allow() visitAddress?: unknown;
}

/** Body of `POST /direct/v1/bookings/:externalRef/cancel`. */
@Lenient()
export class DirectSiteCancelBodyDto {
  @ApiPropertyOptional({ type: String }) @IsOptional() @IsString() reason?: string;
}

/** Body of `POST /direct/v1/bookings/:externalRef/reschedule`. Everything else a caller sends is ignored. */
@Lenient()
export class DirectSiteRescheduleBodyDto {
  @ApiProperty({ description: "ISO 8601 start of the new slot" }) @IsString() startsAt!: string;
  @ApiPropertyOptional({ type: String }) @IsOptional() @IsString() endsAt?: string;
  @ApiPropertyOptional({ type: String, description: "Optional hold id (from POST /direct/v1/holds) for the new slot" }) @IsOptional() @IsString() holdId?: string;
}
