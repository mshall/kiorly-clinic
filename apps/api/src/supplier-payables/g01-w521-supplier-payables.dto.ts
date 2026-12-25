import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsDefined, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { PAYMENT_METHODS, REVERSAL_REASON_CODES, VOID_REASON_CODES } from "./g01-w521-supplier-payables.core";

/** Amounts are a decimal string or a number with at most two decimals; the strict parse (and the 400 code AMOUNT_INVALID) lives in the core, not here. */
export class CreateSupplierBillDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(64) clinicId!: string;
  @ApiProperty({ description: "Supplier name as printed on the bill (free text; the same name typed twice is one supplier)" }) @IsString() @MaxLength(400) supplierName!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) billNumber!: string;
  @ApiProperty({ description: "Bill date (YYYY-MM-DD)" }) @IsString() @MaxLength(40) billDate!: string;
  @ApiPropertyOptional({ description: "Payment due date (YYYY-MM-DD); aging uses it, else the bill date" }) @IsOptional() @IsString() @MaxLength(40) dueDate?: string;
  @ApiProperty({ description: "Currency code of the bill; never converted" }) @IsString() @MaxLength(8) currency!: string;
  @ApiProperty({ type: String, description: "Total of the bill, a positive decimal string or number, at most two decimals" }) @IsDefined() totalAmount!: unknown;
  @ApiPropertyOptional({ description: "Optional link to the Expense that records the cost, so the cost is counted once" }) @IsOptional() @IsString() @MaxLength(64) expenseId?: string;
}

export class PaySupplierBillDto {
  @ApiProperty({ type: String, description: "Amount paid, a positive decimal string or number, at most two decimals, never above the open balance" }) @IsDefined() amount!: unknown;
  @ApiPropertyOptional({ description: "When it was paid (ISO date or timestamp); default now" }) @IsOptional() @IsString() @MaxLength(40) paidAt?: string;
  @ApiProperty({ enum: PAYMENT_METHODS }) @IsIn([...PAYMENT_METHODS]) method!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) reference?: string;
  @ApiPropertyOptional({ description: "Client-chosen unique key: a retried request with the same key records the payment once" }) @IsOptional() @IsString() @MinLength(8) @MaxLength(100) idempotencyKey?: string;
}

export class VoidSupplierBillDto {
  @ApiProperty({ enum: VOID_REASON_CODES }) @IsIn([...VOID_REASON_CODES]) reasonCode!: string;
}

export class ReverseSupplierPaymentDto {
  @ApiProperty({ enum: REVERSAL_REASON_CODES }) @IsIn([...REVERSAL_REASON_CODES]) reasonCode!: string;
  @ApiPropertyOptional({ description: "Client-chosen unique key: a retried reversal with the same key returns the original reversal (each payment can be reversed at most once)" }) @IsOptional() @IsString() @MinLength(8) @MaxLength(100) idempotencyKey?: string;
}
