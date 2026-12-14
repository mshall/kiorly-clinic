import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { PatientCrmService } from "./patient-crm.service";

@ApiTags("patient-crm")
@ApiBearerAuth("bearer")
@Controller("patient-crm")
@UseGuards(JwtAuthGuard, FeatureGuard)
export class PatientCrmController {
  constructor(private readonly crm: PatientCrmService) {}

  @Get("segments/summary")
  @RequiresFeature("clinic.patient_crm_v1")
  @ApiOperation({ summary: "Privacy-safe patient lifecycle × acquisition segment counts (no clinical fields)" })
  summary(@CurrentUser() user: JwtUser) {
    const tenantId = requireTenantId(user);
    return this.crm.segmentSummary(tenantId);
  }
}