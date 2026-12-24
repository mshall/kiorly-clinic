import { FeatureGuard, FeatureFlagsService, RequiresFeature, specialtyTemplateFlagKey } from "../feature-flags/feature-flags-public";
import { isGatedTemplateSpecialty, specialtyTemplateCode } from "./launch-specialty-templates";
import { Body, Controller, Delete, Get, Optional, Param, Patch, Post, Put, Query, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import {
  ClinicalLetterType,
  ClinicalOrderKind,
  ClinicalOrderStatus,
  ClinicalShortcutType,
  ClinicalSpecialty,
} from "@prisma/client";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { EntitlementGuard } from "../entitlements/entitlement.guard";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { ClinicalService } from "./clinical.service";
import { ClinicalSafetyService } from "./clinical-safety.service";
import { RxSafetyCheckService } from "./rx-safety-check.service";
import { DrugCatalogService } from "./drug-catalog.service";
import { ClinicalOrdersService } from "./clinical-orders.service";
import { SpecialtyPacksService } from "./specialty-packs.service";
import { RequiresScope, ScopeGuard, ScopeOfPracticeService } from "../scope-of-practice/scope-of-practice-public";
import { ClinicalCreateShortcutBodyDto, ClinicalFavIcdBodyDto, ClinicalLetterBodyDto, ClinicalRxCheckBodyDto, ClinicalSafetyCheckBodyDto, ClinicalCreateOrderBodyDto, ClinicalPatchOrderBodyDto, ClinicalUpsertDentalToothBodyDto, ClinicalPhysioPlanBodyDto } from "./clinical.controller.dto";
import { ClinicalUpsertTemplateBodyDto } from "./clinical.free-form.dto";

@ApiTags("clinical")
@ApiBearerAuth("bearer")
@Controller("clinical")
@UseGuards(JwtAuthGuard, EntitlementGuard, FeatureGuard, ScopeGuard)
@RequiresEntitlement("mod_clinical")
export class ClinicalController {
  constructor(
    private readonly clinical: ClinicalService,
    private readonly safety: ClinicalSafetyService,
    private readonly rxSafety: RxSafetyCheckService,
    private readonly drugCatalog: DrugCatalogService,
    private readonly orders: ClinicalOrdersService,
    private readonly packs: SpecialtyPacksService,
    @Optional() private readonly flags?: FeatureFlagsService,
    @Optional() private readonly scope?: ScopeOfPracticeService,
  ) {}

  @Get("form-templates")
  async listTemplates(
    @CurrentUser() user: JwtUser,
    @Query("specialty") specialty?: ClinicalSpecialty,
    @Query("clinicId") clinicId?: string,
  ) {
    const tenantId = requireTenantId(user);
    const allRows = await this.clinical.listTemplates(tenantId, user, specialty, clinicId);
    // PRSOP02: only the templates the clinician's profession may document with (physio / nursing / dental / SOAP families)
    const rows = this.scope ? await this.scope.filterTemplatesForUser(user.userId, allRows) : allRows;
    // clinic.specialty_templates.<code> (launch-locked): built-in launch-specialty templates are hidden from new
    // encounters ONLY when a Kiorly snapshot exists AND marks them gate-unsatisfied (or switched OFF). No snapshot
    // (dev / fresh deploy) => they show. Custom and already-used templates are never hidden.
    if (!this.flags) return rows;
    const visible: typeof rows = [];
    for (const r of rows) {
      const gated = r.isSystemDefault && isGatedTemplateSpecialty(r.specialty);
      if (!gated || (await this.flags.isSpecialtyTemplateVisible(tenantId, specialtyTemplateFlagKey(specialtyTemplateCode(r.specialty))))) visible.push(r);
    }
    return visible;
  }

  @Post("form-templates")
  upsertTemplate(@CurrentUser() user: JwtUser, @Body() body: ClinicalUpsertTemplateBodyDto) {
    return this.clinical.upsertTemplate(requireTenantId(user), user, body);
  }

  @Delete("form-templates/:id")
  deleteTemplate(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.clinical.deleteClinicTemplate(requireTenantId(user), user, id);
  }

  @Get("shortcuts")
  shortcuts(@CurrentUser() user: JwtUser) {
    return this.clinical.listShortcuts(requireTenantId(user), user);
  }

  @Post("shortcuts")
  createShortcut(@CurrentUser() user: JwtUser, @Body() body: ClinicalCreateShortcutBodyDto) {
    return this.clinical.saveShortcut(requireTenantId(user), user, body);
  }

  @Delete("shortcuts/:id")
  deleteShortcut(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.clinical.deleteShortcut(requireTenantId(user), user, id);
  }

  @Get("icd10/search")
  searchIcd(@CurrentUser() user: JwtUser, @Query("q") q?: string) {
    return this.clinical.searchIcd10(requireTenantId(user), user, q ?? "");
  }

  @Post("icd10/favorites")
  favIcd(@CurrentUser() user: JwtUser, @Body() body: ClinicalFavIcdBodyDto) {
    return this.clinical.addDiagnosisFavorite(requireTenantId(user), user, body.icd10Code);
  }

  @Get("patients/:patientId/vitals-series")
  vitalsSeries(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    return this.clinical.patientVitalsSeries(requireTenantId(user), user, patientId);
  }

  @Get("patients/:patientId/last-visit")
  lastVisit(
    @CurrentUser() user: JwtUser,
    @Param("patientId") patientId: string,
    @Query("excludeEncounterId") excludeEncounterId?: string,
  ) {
    return this.clinical.lastVisitSnapshot(requireTenantId(user), user, patientId, excludeEncounterId);
  }

  @Post("letters")
  letter(@CurrentUser() user: JwtUser, @Body() body: ClinicalLetterBodyDto) {
    return this.clinical.generateLetter(requireTenantId(user), user, body);
  }

  @Get("drugs/search")
  searchDrugs(
    @CurrentUser() user: JwtUser,
    @Query("q") q?: string,
    @Query("limit") limit?: string,
  ) {
    const tenantId = requireTenantId(user);
    const lim = limit ? Number(limit) : 20;
    return this.drugCatalog.searchProducts(tenantId, user, q ?? "", Number.isFinite(lim) ? lim : 20);
  }

  @RequiresScope("rx.prescribe")
  @Post("rx/check")
  async rxCheck(
    @CurrentUser() user: JwtUser,
    @Body()
    body: ClinicalRxCheckBodyDto,
  ) {
    const tenantId = requireTenantId(user);
    await this.rxSafety.assertCheckable(tenantId, body.patientId, body.items ?? []);
    return this.rxSafety.checkRx(tenantId, body.patientId, body.items ?? []);
  }

  @RequiresScope("rx.prescribe")
  @Post("medications/safety-check")
  safetyCheck(
    @CurrentUser() user: JwtUser,
    @Body() body: ClinicalSafetyCheckBodyDto,
  ) {
    return this.safety.checkMedicationSafety(
      requireTenantId(user),
      body.patientId,
      body.drugName,
      body.existingDrugNames ?? [],
      { drugProductId: body.drugProductId },
    );
  }

  /** CL-06 — lab & imaging orders. */
  @Get("orders")
  listOrders(
    @CurrentUser() user: JwtUser,
    @Query("encounterId") encounterId?: string,
    @Query("patientId") patientId?: string,
  ) {
    return this.orders.list(requireTenantId(user), { encounterId, patientId });
  }

  @RequiresScope("orders.lab_radiology")
  @Post("orders")
  createOrder(
    @CurrentUser() user: JwtUser,
    @Body()
    body: ClinicalCreateOrderBodyDto,
  ) {
    return this.orders.create(requireTenantId(user), user.userId, body);
  }

  @RequiresScope("orders.lab_radiology")
  @Patch("orders/:id")
  patchOrder(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body()
    body: ClinicalPatchOrderBodyDto,
  ) {
    return this.orders.patch(requireTenantId(user), id, body);
  }

  /** CL-06 — results as a PDF (structured results stay on the items / resultsJson). */
  @RequiresScope("orders.lab_radiology")
  @Post("orders/:id/results-pdf")
  @UseInterceptors(FileInterceptor("file", { storage: memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } }))
  attachOrderResultsPdf(@CurrentUser() user: JwtUser, @Param("id") id: string, @UploadedFile() file?: Express.Multer.File) {
    return this.orders.attachResultsPdf(requireTenantId(user), id, file);
  }

  @Get("orders/:id/results-pdf")
  async downloadOrderResultsPdf(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    const { stream, filename } = await this.orders.openResultsPdf(requireTenantId(user), id);
    return new StreamableFile(stream, { type: "application/pdf", disposition: `inline; filename="${filename}"` });
  }

  /** KCV204 — lab order handoff to Kiorly Lab via Kiorly (LabOrderPlaced; patient consent token required). */
  @RequiresScope("orders.lab_radiology")
  @RequiresFeature("clinic.lab_order_handoff")
  @Post("orders/:id/handoff")
  handoffOrder(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.orders.handoffToLab(requireTenantId(user), id, user.userId);
  }

  /** CL-07 specialty packs */
  @Get("specialty-packs/addons")
  listSpecialtyAddons() {
    return this.packs.listAddons();
  }

  @Get("patients/:patientId/dental-chart")
  @RequiresEntitlement("pack_dental")
  dentalChart(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    return this.packs.getDentalChart(requireTenantId(user), patientId);
  }

  @Put("patients/:patientId/dental-chart")
  @RequiresEntitlement("pack_dental")
  upsertDentalTooth(
    @CurrentUser() user: JwtUser,
    @Param("patientId") patientId: string,
    @Body() body: ClinicalUpsertDentalToothBodyDto,
  ) {
    return this.packs.upsertDentalTooth(requireTenantId(user), patientId, body);
  }

  @Get("patients/:patientId/before-after")
  @RequiresEntitlement("pack_aesthetics")
  beforeAfter(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    return this.packs.listBeforeAfterPairs(requireTenantId(user), patientId);
  }

  @Post("physio-plans")
  @RequiresEntitlement("pack_physio")
  physioPlan(
    @CurrentUser() user: JwtUser,
    @Body()
    body: ClinicalPhysioPlanBodyDto,
  ) {
    return this.packs.createPhysioPlan(requireTenantId(user), body);
  }
}
