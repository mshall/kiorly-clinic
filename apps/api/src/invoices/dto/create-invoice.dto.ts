import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

export class CreateInvoiceLineDto {
  @ApiProperty({ description: "Purpose / service description" })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  purpose!: string;

  @ApiProperty({ description: "Amount paid for this line" })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amountPaid!: number;
}

export class CreateInvoiceDto {
  @ApiPropertyOptional({ description: "Link invoice to an encounter" })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  encounterId?: string;

  @ApiPropertyOptional({ description: "Link invoice to an operation" })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  operationId?: string;

  @ApiProperty({ type: [CreateInvoiceLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceLineDto)
  lines!: CreateInvoiceLineDto[];

  @ApiPropertyOptional({ description: "Invoice currency; defaults to linked encounter/operation or clinic default" })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency?: string;

  @ApiPropertyOptional({ description: "Payment due date (YYYY-MM-DD). Aging uses it when present; otherwise the issue date. Must not be before the issue date." })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  dueDate?: string;

  @ApiPropertyOptional({ description: "Payment terms in days (0-365). When no dueDate is given the due date is the issue date plus this many days." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  paymentTermsDays?: number;
}
