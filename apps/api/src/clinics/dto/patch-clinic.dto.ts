import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { Allow, IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { BASE_CURRENCIES } from "../../common/base-currencies";
import { DEFAULT_CLINIC_CLOSING_TIME, DEFAULT_CLINIC_OPENING_TIME } from "../../common/clinic-hours";
import { API_LOCALES } from "../../common/api-locale";

const CLINIC_TIME_HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class PatchClinicDto {
  @ApiPropertyOptional({
    description: "Parent clinic id; set null to make a root-level clinic, or a root clinic id to attach as branch",
    nullable: true,
  })
  @Transform(({ value }) => {
    if (value === null) return null;
    if (value === undefined) return undefined;
    if (typeof value === "string" && !value.trim()) return null;
    return typeof value === "string" ? value.trim() : value;
  })
  @Allow()
  parentClinicId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  nameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  addressEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  addressAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  locationUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(200)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  licenseNumber?: string;

  @ApiPropertyOptional({ description: "Tax authority registration number for this clinic (market-specific label in UI)" })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  taxRegistrationNumber?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  logoUrl?: string;

  @ApiPropertyOptional({ enum: BASE_CURRENCIES, description: "Default currency for fees at this clinic" })
  @IsOptional()
  @IsString()
  @IsIn(BASE_CURRENCIES)
  defaultCurrency?: string;

  @ApiPropertyOptional({ enum: ["ar", "en", "fr", "es"], description: "Default locale for this clinic (fr and es are accepted additively; the app offers them only while their flags are ON)" })
  @IsOptional()
  @IsString()
  @IsIn(API_LOCALES as unknown as string[])
  defaultLanguage?: string;

  @ApiPropertyOptional({ description: "Daily opening time (HH:mm)" })
  @IsOptional()
  @IsString()
  @Matches(CLINIC_TIME_HHMM)
  openingTime?: string;

  @ApiPropertyOptional({ description: "Daily closing time (HH:mm). Use 00:00 for midnight (end of day)." })
  @IsOptional()
  @IsString()
  @Matches(CLINIC_TIME_HHMM)
  closingTime?: string;

  @ApiPropertyOptional({
    type: [String],
    description: "Exam/consultation room labels for the front-desk live board",
    example: ["Room 1", "Room 2", "Room 3"],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  frontDeskRoomLabels?: string[];

  @ApiPropertyOptional({
    description:
      "When true, this branch is excluded from the Kiorly marketplace listing (online booking). Stored in clinic providerSettings; can be reversed later in clinic settings.",
  })
  @IsOptional()
  @IsBoolean()
  kiorexExcludedFromMarketplace?: boolean;
}
