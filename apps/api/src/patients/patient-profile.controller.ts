import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsBoolean, IsObject, IsOptional, IsString, MaxLength } from "class-validator";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { Lenient } from "../common/lenient-dto";
import { PatientProfileService } from "./patient-profile.service";

@Lenient()
export class PatientProfileDetailsDto {
  @ApiPropertyOptional({ type: Object, nullable: true, description: "{line1, district, city, governorate, postalCode, landmark}; null clears" }) @IsOptional() @IsObject() address?: Record<string, unknown> | null;
  @ApiPropertyOptional({ type: Object, nullable: true, description: "{name, phone, relation}; null clears" }) @IsOptional() @IsObject() emergencyContact?: Record<string, unknown> | null;
  @ApiPropertyOptional({ enum: ["ar", "en", "fr", "es"], nullable: true }) @IsOptional() @IsString() preferredLanguage?: string | null;
  @ApiPropertyOptional({ enum: ["WHATSAPP", "SMS", "EMAIL", "PHONE_CALL"], nullable: true }) @IsOptional() @IsString() preferredChannel?: string | null;
}

@Lenient()
export class PatientInsuranceMembershipDto {
  @ApiPropertyOptional({ type: String }) @IsOptional() @IsString() payerCompanyId?: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: "plan reference (CM06 plan registry)" }) @IsOptional() @IsString() @MaxLength(64) planRef?: string | null;
  @ApiPropertyOptional({ type: String }) @IsOptional() @IsString() @MaxLength(64) memberNumber?: string;
  @ApiPropertyOptional({ type: String, format: "date", nullable: true }) @IsOptional() @IsString() validFrom?: string | null;
  @ApiPropertyOptional({ type: String, format: "date", nullable: true }) @IsOptional() @IsString() validUntil?: string | null;
  @ApiPropertyOptional({ type: Boolean }) @IsOptional() @IsBoolean() isPrimary?: boolean;
}

/** CM04 (clinic.patient_profile_v2, OFF): optional patient details and insurance memberships. New routes only; the patient routes are unchanged. */
@ApiTags("patients")
@ApiBearerAuth("bearer")
@Controller("patients/:patientId/profile-details")
@UseGuards(JwtAuthGuard)
export class PatientProfileController {
  constructor(private readonly profile: PatientProfileService) {}

  @Get()
  @ApiOperation({ summary: "CM04: address, emergency contact, preferred language and channel, insurance memberships" })
  get(@CurrentUser() u: JwtUser, @Param("patientId") patientId: string) {
    return this.profile.get(requireTenantId(u), u, patientId);
  }

  @Put()
  @ApiOperation({ summary: "CM04: update the optional details (a field left out stays; null clears)" })
  update(@CurrentUser() u: JwtUser, @Param("patientId") patientId: string, @Body() body: PatientProfileDetailsDto) {
    return this.profile.updateDetails(requireTenantId(u), u, patientId, body);
  }

  @Post("memberships")
  @ApiOperation({ summary: "CM04: add an insurance membership (the first one is primary)" })
  addMembership(@CurrentUser() u: JwtUser, @Param("patientId") patientId: string, @Body() body: PatientInsuranceMembershipDto) {
    return this.profile.addMembership(requireTenantId(u), u, patientId, body);
  }

  @Patch("memberships/:id")
  @ApiOperation({ summary: "CM04: change an active membership" })
  updateMembership(@CurrentUser() u: JwtUser, @Param("patientId") patientId: string, @Param("id") id: string, @Body() body: PatientInsuranceMembershipDto) {
    return this.profile.updateMembership(requireTenantId(u), u, patientId, id, body);
  }

  @Post("memberships/:id/end")
  @HttpCode(200)
  @ApiOperation({ summary: "CM04: end a membership (kept as history)" })
  endMembership(@CurrentUser() u: JwtUser, @Param("patientId") patientId: string, @Param("id") id: string) {
    return this.profile.endMembership(requireTenantId(u), u, patientId, id);
  }
}
