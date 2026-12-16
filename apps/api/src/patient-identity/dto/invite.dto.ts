import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsEmail, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";
import { API_LOCALES, type ApiLocale } from "../../common/api-locale";

export class CreateRegistrationInviteDto {
  @ApiPropertyOptional({ description: "Send to the patient on this appointment (their phone and email are read server side)" }) @IsOptional() @IsString() @MaxLength(60) appointmentId?: string;
  @ApiPropertyOptional({ description: "Send to this existing patient (their phone and email are read server side and their messaging consent is checked)" }) @IsOptional() @IsString() @MaxLength(60) patientId?: string;
  @ApiPropertyOptional({ description: "Mobile number to send to when there is no appointment. Never stored in clear by the invite." }) @IsOptional() @IsString() @MinLength(5) @MaxLength(40) phone?: string;
  @ApiPropertyOptional({ description: "Optional email: used as the last step of the fallback chain, or when channel is EMAIL" }) @IsOptional() @IsEmail() @MaxLength(254) email?: string;
  @ApiPropertyOptional({ description: "Branch the patient will register at (required without appointmentId)" }) @IsOptional() @IsString() @IsNotEmpty() @MaxLength(60) clinicId?: string;
  @ApiProperty({ enum: ["WHATSAPP", "SMS", "EMAIL"], description: "First channel to try; the chain then continues WhatsApp, SMS, email" }) @IsIn(["WHATSAPP", "SMS", "EMAIL"]) channel!: "WHATSAPP" | "SMS" | "EMAIL";
  @ApiProperty({ enum: ["ar", "en", "fr", "es"], description: "Recipient language (independent of the staff member language). Wording exists in ar and en; fr and es are accepted and stored and the message uses the approved English source until a reviewed template exists." }) @IsIn(API_LOCALES as unknown as string[]) locale!: ApiLocale;
  @ApiProperty({ minimum: 1, maximum: 168, description: "How long the link stays valid" }) @IsInt() @Min(1) @Max(168) expiresInHours!: number;
}

export class ListInvitesQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) clinicId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) appointmentId?: string;
  @ApiPropertyOptional({ enum: ["QUEUED", "SENT", "DELIVERED", "FAILED", "OPENED", "COMPLETED", "EXPIRED"] }) @IsOptional() @IsIn(["QUEUED", "SENT", "DELIVERED", "FAILED", "OPENED", "COMPLETED", "EXPIRED"]) status?: string;
}

export class PutInviteTemplateDto {
  @ApiProperty({ enum: ["invite", "reminder", "completed"] }) @IsIn(["invite", "reminder", "completed"]) kind!: "invite" | "reminder" | "completed";
  @ApiProperty({ enum: ["WHATSAPP", "SMS", "EMAIL"] }) @IsIn(["WHATSAPP", "SMS", "EMAIL"]) channel!: "WHATSAPP" | "SMS" | "EMAIL";
  @ApiProperty({ description: "Only {{clinic}} and {{link}} are allowed; no medical, document or demographic wording" }) @IsString() @MinLength(3) @MaxLength(400) bodyEn!: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(400) bodyAr!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) subjectEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) subjectAr?: string;
}
