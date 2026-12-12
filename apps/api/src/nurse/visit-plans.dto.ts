import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { Allow, ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, Min, ValidateNested } from "class-validator";
import { Lenient } from "../common/lenient-dto";
import { PLAN_KINDS, type PlanKind } from "./visit-plan";

/** The plan a patient chooses: one visit, 1-3 weeks, a monthly subscription or a number of sessions (rules in visit-plan.ts). */
export class VisitPlanSpecDto {
  @ApiProperty({ enum: PLAN_KINDS }) @IsIn(PLAN_KINDS as unknown as string[]) kind!: PlanKind;
  @ApiProperty({ example: "2027-01-02" }) @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate!: string;
  @ApiPropertyOptional({ enum: [1, 2, 3] }) @IsOptional() @IsInt() @Min(1) @Max(3) weeks?: number;
  @ApiPropertyOptional({ minimum: 1, maximum: 7 }) @IsOptional() @IsInt() @Min(1) @Max(7) visitsPerWeek?: number;
  @ApiPropertyOptional({ minimum: 1, maximum: 60 }) @IsOptional() @IsInt() @Min(1) @Max(60) sessions?: number;
  @ApiPropertyOptional({ type: [Number], description: "Preferred ISO weekdays, 1 = Monday .. 7 = Sunday" }) @IsOptional() @IsArray() @ArrayMaxSize(7) @IsInt({ each: true }) @Min(1, { each: true }) @Max(7, { each: true }) weekdays?: number[];
  @ApiPropertyOptional({ example: "10:00" }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) timeOfDay?: string;
}

export class VisitPlanAvailabilityBodyDto {
  @ApiProperty() @IsString() clinicId!: string;
  @ApiProperty() @IsString() clinicianId!: string;
  @ApiProperty() @IsString() typeId!: string;
  @ApiProperty({ type: VisitPlanSpecDto }) @ValidateNested() @Type(() => VisitPlanSpecDto) plan!: VisitPlanSpecDto;
}

export class VisitPlanBookBodyDto extends VisitPlanAvailabilityBodyDto {
  @ApiProperty() @IsString() patientId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() title?: string;
  @ApiProperty({ type: [String], description: "Start times picked from the availability (ISO)" }) @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) starts!: string[];
  @ApiPropertyOptional({ type: Object, description: "Required for a home service" }) @IsOptional() @Allow() visitAddress?: unknown;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() addressConfirmed?: boolean;
  @ApiPropertyOptional({ description: "Monthly subscription: renew period after period (default true)" }) @IsOptional() @IsBoolean() autoRenew?: boolean;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() servicePackageId?: string | null;
}

/** N09 — pause a visit plan. */
@Lenient()
export class VisitPlanPauseBodyDto {
  @ApiPropertyOptional({ type: String, maxLength: 200 })
  @IsOptional()
  @IsString()
  reason?: string;
}

/** N09 — resume a paused plan from a date (clinic-local YYYY-MM-DD). */
@Lenient()
export class VisitPlanResumeBodyDto {
  @ApiProperty({ type: String, example: "2026-12-20" })
  @IsString()
  startDate!: string;
}

/** Pin who serves the plan after a pause: the primary nurse, the nurse most recently assigned, or null to clear. */
@Lenient()
export class VisitPlanPinBodyDto {
  @ApiProperty({ enum: ["PRIMARY", "LAST"], nullable: true })
  pin!: "PRIMARY" | "LAST" | null;
  @ApiPropertyOptional({ type: String, example: "2026-12-20", description: "Clinic-local day the availability check starts from; default tomorrow" })
  @IsOptional()
  @IsString()
  startDate?: string;
}

/** N09 — extend an active plan: weeks (WEEKS plans) or sessions (SESSIONS and one-visit plans). */
@Lenient()
export class VisitPlanExtendBodyDto {
  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  weeks?: number;

  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sessions?: number;
}

