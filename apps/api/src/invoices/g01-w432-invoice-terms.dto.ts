import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from "class-validator";

export class UpdateInvoiceTermsDto {
  @ApiPropertyOptional({ nullable: true, description: "Payment due date (YYYY-MM-DD); null clears it (aging then uses the issue date)" })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(32)
  dueDate?: string | null;

  @ApiPropertyOptional({ nullable: true, description: "Payment terms in days (0-365); null clears them. With no dueDate in the same call, the due date is recomputed from the issue date" })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  paymentTermsDays?: number | null;
}
