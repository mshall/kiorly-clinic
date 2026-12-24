import { Controller, Get, Header, NotFoundException, Param, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { EntitlementGuard } from "../entitlements/entitlement.guard.contract";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator.contract";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FhirExportService, fhirExportEnabled } from "./fhir-export.service";

/** E12: read-only FHIR R4 export (GET only). ON by default, 404 only when FHIR_EXPORT_ENABLED=false (kill switch). */
@ApiTags("fhir")
@ApiBearerAuth("bearer")
@Controller("fhir/r4")
@UseGuards(JwtAuthGuard, EntitlementGuard)
@RequiresEntitlement("mod_clinical")
export class FhirController {
  constructor(private readonly svc: FhirExportService) {}

  @Get("patients/:patientId/bundle")
  @Header("Content-Type", "application/fhir+json; charset=utf-8")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "E12: one patient as a FHIR R4 collection Bundle (read-only; finalized encounters only; audited)" })
  bundle(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    if (!fhirExportEnabled()) throw new NotFoundException();
    return this.svc.patientBundle(user, patientId);
  }
}
