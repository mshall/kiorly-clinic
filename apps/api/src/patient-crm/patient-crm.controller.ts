import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { EntitlementGuard } from "../entitlements/entitlement.guard";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { PATIENT_CRM_FLAG } from "./patient-crm.constants";
import { PatientCrmService } from "./patient-crm.service";

/** Patient CRM: Enterprise plan entitlement (same as enterprise-org); reads need clinic.patient_crm_v1 (OFF => 403 FEATURE_DISABLED). */
@ApiTags("patient-crm")
@ApiBearerAuth("bearer")
@Controller("patient-crm")
@UseGuards(JwtAuthGuard, EntitlementGuard, FeatureGuard)
@RequiresEntitlement("enterprise_org")
export class PatientCrmController {
  constructor(private readonly crm: PatientCrmService) {}

  @Get("segments/summary")
  @RequiresFeature(PATIENT_CRM_FLAG)
  @ApiOperation({ summary: "Privacy-safe patient lifecycle × acquisition segment counts (no clinical fields)" })
  summary(@CurrentUser() user: JwtUser) {
    const tenantId = requireTenantId(user);
    return this.crm.segmentSummary(tenantId, user);
  }
}