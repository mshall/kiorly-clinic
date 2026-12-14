import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from "class-validator";

/** One clinician-approved follow-up row for recall-queue preview (no inventing). */
export class RecallQueueItemDto {
  @IsString()
  id!: string;

  @IsString()
  patientId!: string;

  /** Null when not clinician-approved — queue skips those rows. */
  @IsOptional()
  @IsString()
  approvedByClinicianId!: string | null;

  @IsOptional()
  @IsISO8601()
  dueOn?: string | null;

  @IsIn(["ROUTINE", "SOON", "URGENT"])
  urgency!: "ROUTINE" | "SOON" | "URGENT";

  @IsIn(["OPEN", "BOOKED", "DONE", "CANCELLED", "DECLINED"])
  status!: "OPEN" | "BOOKED" | "DONE" | "CANCELLED" | "DECLINED";

  @IsOptional()
  @IsBoolean()
  contactAllowed?: boolean | null;

  @IsOptional()
  @IsISO8601()
  lastAttemptAt?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  attempts?: number;
}

export class RecallQueuePreviewDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecallQueueItemDto)
  items!: RecallQueueItemDto[];

  @IsOptional()
  @IsISO8601()
  now?: string;
}
