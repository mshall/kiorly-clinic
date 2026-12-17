import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { QR_TYPES } from "./qr-policy.core";

export class IssueReceiptDto {
  @ApiProperty() @IsString() @MaxLength(60) invoiceId!: string;
  @ApiPropertyOptional({ enum: ["PAYMENT", "REFUND"] }) @IsOptional() @IsIn(["PAYMENT", "REFUND"]) kind?: "PAYMENT" | "REFUND";
  @ApiPropertyOptional({ description: "Required for REFUND: the BillingRefund id this receipt reports" }) @IsOptional() @IsString() @MaxLength(60) refundId?: string;
  @ApiPropertyOptional({ description: "Payer view for a family payer or company: generic wording, no record number" }) @IsOptional() @IsBoolean() payerView?: boolean;
}
export class RenderReceiptDto {
  @ApiProperty({ enum: ["html", "text", "pdf"] }) @IsIn(["html", "text", "pdf"]) format!: "html" | "text" | "pdf";
  @ApiProperty({ enum: ["A4", "T58", "T80"] }) @IsIn(["A4", "T58", "T80"]) paper!: "A4" | "T58" | "T80";
  @ApiProperty({ enum: ["ar", "en", "fr", "es"] }) @IsIn(["ar", "en", "fr", "es"]) locale!: "ar" | "en" | "fr" | "es";
  @ApiProperty({ enum: ["PATIENT", "PAYER"] }) @IsIn(["PATIENT", "PAYER"]) view!: "PATIENT" | "PAYER";
  @ApiProperty({ description: "Client print job key: a retry of an interrupted print reuses it" }) @IsString() @IsNotEmpty() @MaxLength(80) jobKey!: string;
  @ApiPropertyOptional({ description: "Mint a new claim QR (revokes the previous one). Never implied by a reprint." }) @IsOptional() @IsBoolean() reissueClaim?: boolean;
}
export class PrintOutcomeDto { @ApiProperty({ enum: ["COMPLETED", "INTERRUPTED"] }) @IsIn(["COMPLETED", "INTERRUPTED"]) outcome!: "COMPLETED" | "INTERRUPTED" }
export class IssueQrDto {
  @ApiProperty({ enum: QR_TYPES }) @IsIn([...QR_TYPES]) type!: (typeof QR_TYPES)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) resourceRef?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) clinicId?: string;
  @ApiPropertyOptional({ description: "Recipient the code is bound to (phone, email or account ref). Stored only as a keyed digest." }) @IsOptional() @IsString() @MaxLength(120) recipient?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(60) @Max(90 * 86400) ttlSeconds?: number;
}
export class QrSecretDto { @ApiProperty() @IsString() @MaxLength(80) secret!: string }
export class RedeemQrDto {
  @ApiProperty() @IsString() @MaxLength(80) secret!: string;
  @ApiProperty({ enum: QR_TYPES }) @IsIn([...QR_TYPES]) expectedType!: (typeof QR_TYPES)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) recipient?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) clinicId?: string;
  @ApiPropertyOptional({ description: "Explicit confirmation by the person. Required for every state changing type." }) @IsBoolean() confirm!: boolean;
}
export class DefinitionDto {
  @ApiProperty() @IsString() @MaxLength(60) key!: string;
  @ApiProperty({ description: "{ar,en,fr,es}" }) @IsObject() names!: Record<string, string>;
  @ApiProperty() @IsInt() @Min(1) @Max(1000) totalUnits!: number;
  @ApiProperty({ description: "Minor units" }) @IsInt() @Min(0) priceMinor!: number;
  @ApiProperty() @IsString() @MaxLength(3) currency!: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() services?: string[];
  @ApiPropertyOptional() @IsOptional() @IsArray() branches?: string[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(3650) validityDays?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() transferable?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() familyAllowed?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() publicationConsent?: boolean;
}
export class SellDto {
  @ApiProperty() @IsString() definitionId!: string;
  @ApiProperty() @IsString() ownerPatientId!: string;
  @ApiProperty() @IsString() clinicId!: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() familyPatientIds?: string[];
  @ApiPropertyOptional({ description: "Reference to the payment or invoice that carries the money. The ledger never holds cash." }) @IsOptional() @IsString() @MaxLength(80) payRef?: string;
  @ApiProperty({ description: "Minor units confirmed paid by Pay" }) @IsInt() @Min(0) paidMinor!: number;
  @ApiProperty() @IsString() @MaxLength(80) idempotencyKey!: string;
}
export class UseUnitsDto {
  @ApiProperty() @IsString() @MaxLength(80) idempotencyKey!: string;
  @ApiProperty() @IsString() clinicId!: string;
  @ApiProperty() @IsString() patientId!: string;
  @ApiProperty() @IsString() serviceId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) appointmentRef?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(20) units?: number;
  @ApiPropertyOptional({ description: "Redeem a unit that was held earlier" }) @IsOptional() @IsString() holdId?: string;
}
export class UnitsMoveDto { @ApiProperty() @IsString() @MaxLength(80) idempotencyKey!: string; @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) reason?: string }
export class RefundNoticeDto {
  @ApiProperty({ description: "Pay's refund reference. A repeated notice is answered, never applied twice." }) @IsString() @MaxLength(80) payRefundRef!: string;
  @ApiProperty() @IsInt() @Min(1) amountMinor!: number;
}
export class PaymentNoticeDto { @ApiProperty() @IsString() @MaxLength(80) payRef!: string; @ApiProperty() @IsInt() @Min(0) paidMinor!: number }
export class CardsQueryDto { @ApiPropertyOptional() @IsOptional() @IsString() sharedDevice?: string }
