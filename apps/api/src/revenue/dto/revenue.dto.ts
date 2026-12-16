import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class RevenueEntryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  clinicId!: string;

  @ApiPropertyOptional({ nullable: true, description: "Clinic display name (English)" })
  clinicNameEn!: string | null;

  @ApiPropertyOptional({ nullable: true, description: "Clinic display name (Arabic)" })
  clinicNameAr!: string | null;

  @ApiProperty()
  category!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiPropertyOptional({ nullable: true, enum: ["OPERATION_DOWN_PAYMENT"], description: "Stable language-neutral code (W2-CL-API); clients must use this, never the description text, to classify a row" })
  paymentKind?: "OPERATION_DOWN_PAYMENT" | null;

  @ApiProperty()
  grossAmount!: number;

  @ApiProperty()
  taxAmount!: number;

  @ApiProperty()
  netAmount!: number;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  postedAt!: string;

  @ApiProperty()
  status!: string;

  @ApiPropertyOptional({ nullable: true, description: "B2B counterparty legal name for B2B revenue" })
  counterpartyName?: string | null;

  @ApiPropertyOptional({ nullable: true, description: "B2B counterparty tax registration for B2B revenue" })
  counterpartyTaxNumber?: string | null;
}
