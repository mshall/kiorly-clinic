import { Body, Controller, ForbiddenException, Get, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { hasRole } from "../common/effective-roles";
import { EnterpriseInteropService } from "./enterprise-interop.service";
import { ENTERPRISE_INTEROP_FLAG } from "./enterprise-interop.constants";
import type { IntegrationPartnerKind } from "./integration-contracts.core";
@ApiTags("enterprise-interop") @ApiBearerAuth("bearer") @Controller("enterprise/interop") @UseGuards(JwtAuthGuard, FeatureGuard)
export class EnterpriseInteropController {
  constructor(private readonly interop: EnterpriseInteropService) {}
  @Get("status") status(@CurrentUser() user: JwtUser) { return this.interop.status(user); }
  @Get("integration-contracts") contracts(@CurrentUser() user: JwtUser, @Query("kind") kind?: IntegrationPartnerKind) { if (!hasRole(user, UserRole.GROUP_ADMIN)) throw new ForbiddenException(); return this.interop.integrationContracts(kind); }
  @Post("preview/hl7-adt") @RequiresFeature(ENTERPRISE_INTEROP_FLAG) hl7(@CurrentUser() user: JwtUser, @Body() body: Record<string, unknown>) { if (!hasRole(user, UserRole.GROUP_ADMIN)) throw new ForbiddenException(); return this.interop.previewHl7Adt({ id:String(body.id??"syn"), mrn:String(body.mrn??"MRN"), firstNameEn:String(body.firstNameEn??"Synthetic"), lastNameEn:String(body.lastNameEn??"Patient"), firstNameAr:null, lastNameAr:null, dob: body.dob?new Date(String(body.dob)):null, gender:(body.gender as "M"|"F"|"OTHER"|"UNKNOWN")??"UNKNOWN", phone:String(body.phone??""), email: body.email?String(body.email):null }); }
  @Post("preview/dicom-mwl") @RequiresFeature(ENTERPRISE_INTEROP_FLAG) dicom(@CurrentUser() user: JwtUser, @Body() body: Parameters<EnterpriseInteropService["previewDicomMwl"]>[0]) { if (!hasRole(user, UserRole.GROUP_ADMIN)) throw new ForbiddenException(); return this.interop.previewDicomMwl(body); }
  @Get("customer-export-manifest/preview") @RequiresFeature(ENTERPRISE_INTEROP_FLAG) manifest(@CurrentUser() user: JwtUser, @Query("residencyCell") residencyCell="eu-central-1") { if (!hasRole(user, UserRole.GROUP_ADMIN)) throw new ForbiddenException(); return this.interop.customerExportManifestPreview(user, residencyCell); }
}
