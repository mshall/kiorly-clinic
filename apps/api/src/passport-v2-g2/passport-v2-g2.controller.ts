import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { PASSPORT_V2_G2_FLAG } from "./passport-v2-g2.constants";
import { AssetReleaseDto, AttemptGuestClaimDto, ChangeRecipientDto, FieldRuleDto, ProposeChangeDto, ResolveConflictDto, ReviewChangeDto, ClaimAccessDto, CreateRelationshipDto, RelationshipAccessDto, RevokeRelationshipDto, IssueGuestClaimDto, RegRequirementsDto, RegTimingDto, ReverseGuestClaimDto } from "./passport-v2-g2.dto";
import { PassportV2G2Service } from "./passport-v2-g2.service";
import { PassportV2G2ChangesService } from "./passport-v2-g2-changes.service";
import { PassportV2G2PatientService } from "./passport-v2-g2-360.service";
import { PassportV2G2RelationshipsService } from "./passport-v2-g2-relationships.service";

/** Passport V2 g2. Every action needs clinic.passport_v2_g2 (OFF => 403 FEATURE_DISABLED). */
@ApiTags("passport-v2-g2")
@ApiBearerAuth("bearer")
@Controller("passport-v2-g2")
@UseGuards(JwtAuthGuard, FeatureGuard)
@RequiresFeature(PASSPORT_V2_G2_FLAG)
export class PassportV2G2Controller {
  constructor(private readonly svc: PassportV2G2Service, private readonly rel: PassportV2G2RelationshipsService, private readonly p360: PassportV2G2PatientService, private readonly chg: PassportV2G2ChangesService) {}

  @Post("guest-claims") @HttpCode(201) @ApiOperation({ summary: "Issue a claim record for a guest asset (staff)" })
  issue(@CurrentUser() u: JwtUser, @Body() b: IssueGuestClaimDto): Promise<unknown> { return this.svc.issue(requireTenantId(u), u, b); }

  @Post("guest-claims/attempt") @HttpCode(200) @ApiOperation({ summary: "Attempt a claim. Always the same neutral body, whatever the outcome" })
  attempt(@CurrentUser() u: JwtUser, @Body() b: AttemptGuestClaimDto): Promise<unknown> { return this.svc.attempt(requireTenantId(u), u, b); }

  @Get("guest-claims/:id") status(@CurrentUser() u: JwtUser, @Param("id") id: string): Promise<unknown> { return this.svc.status(requireTenantId(u), u, id); }

  @Post("guest-claims/:id/reverse") @HttpCode(200) @ApiOperation({ summary: "Mistaken link correction by two distinct reviewers" })
  reverse(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ReverseGuestClaimDto): Promise<unknown> { return this.svc.reverse(requireTenantId(u), u, id, b.secondReviewer); }

  @Post("asset-releases") @HttpCode(200) @ApiOperation({ summary: "Clinician releases, revokes or withdraws a medical asset; claimed records are rechecked at once" })
  release(@CurrentUser() u: JwtUser, @Body() b: AssetReleaseDto): Promise<unknown> { return this.svc.setRelease(requireTenantId(u), u, b); }

  @Post("guest-claims/:id/access") @HttpCode(200) @ApiOperation({ summary: "Is the claimant's access still valid? Recomputed from the live source; one answer for every refusal reason" })
  access(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ClaimAccessDto): Promise<unknown> { return this.svc.accessFor(requireTenantId(u), id, b.claimantRef); }

  @Post("registration/requirements") @HttpCode(200) @ApiOperation({ summary: "Minimum fields for a market, service, channel and assurance level" })
  requirements(@CurrentUser() u: JwtUser, @Body() b: RegRequirementsDto): Promise<unknown> { return this.svc.requirementsFor(requireTenantId(u), b); }

  @Post("registration/field-rules") @HttpCode(200) @ApiOperation({ summary: "Admin-editable minimum field override; floors (name, clinical identifiers) cannot be removed" })
  setRule(@CurrentUser() u: JwtUser, @Body() b: FieldRuleDto): Promise<unknown> { return this.svc.setFieldRule(requireTenantId(u), u, b); }
  @Get("registration/field-rules") listRules(@CurrentUser() u: JwtUser): Promise<unknown> { return this.svc.listFieldRules(requireTenantId(u), u); }
  @Post("registration/modeled-timing") @HttpCode(200) @ApiOperation({ summary: "MODELED (not measured) timing per product from the real requirement matrix" })
  modeled(@Body() b: RegRequirementsDto): unknown { return this.svc.modeled(b); }

  @Post("registration/timings") @HttpCode(201) timing(@CurrentUser() u: JwtUser, @Body() b: RegTimingDto): Promise<unknown> { return this.svc.recordTiming(requireTenantId(u), u, b); }
  @Get("registration/timings/report") timingReport(@CurrentUser() u: JwtUser, @Query("since") since?: string): Promise<unknown> { return this.svc.timingReport(requireTenantId(u), u, since); }

  @Post("relationships") @HttpCode(201) @ApiOperation({ summary: "Record a relationship between two patients. It grants nothing by itself" })
  createRel(@CurrentUser() u: JwtUser, @Body() b: CreateRelationshipDto): Promise<unknown> { return this.rel.create(requireTenantId(u), u, b); }
  @Get("relationships/patient/:patientId") listRel(@CurrentUser() u: JwtUser, @Param("patientId") p: string): Promise<unknown> { return this.rel.list(requireTenantId(u), u, p); }
  @Post("relationships/:id/revoke") @HttpCode(200) revokeRel(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: RevokeRelationshipDto): Promise<unknown> { return this.rel.revoke(requireTenantId(u), u, id, b.reason); }
  @Post("relationships/access") @HttpCode(200) @ApiOperation({ summary: "Would this actor be allowed this scope on this subject? Relationship and live grant are both required" })
  relAccess(@CurrentUser() u: JwtUser, @Body() b: RelationshipAccessDto): Promise<unknown> { return this.rel.mayAccess(requireTenantId(u), b.actor, b.subject, b.scope); }
  @Post("relationships/reconcile-mpi") @HttpCode(200) @ApiOperation({ summary: "Apply real MPI merges and unmerges to relationships and grants (idempotent per lineage)" })
  reconcile(@CurrentUser() u: JwtUser): Promise<unknown> { return this.rel.reconcileMpi(requireTenantId(u), u); }

  @Post("changes") @HttpCode(201) @ApiOperation({ summary: "Propose a patient data change for selected, patient-authorized recipients" })
  propose(@CurrentUser() u: JwtUser, @Body() b: ProposeChangeDto): Promise<unknown> { return this.chg.propose(requireTenantId(u), u, b); }
  @Get("changes/patient/:patientId") changeList(@CurrentUser() u: JwtUser, @Param("patientId") p: string): Promise<unknown> { return this.chg.list(requireTenantId(u), u, p); }
  @Get("changes/:id") changeGet(@CurrentUser() u: JwtUser, @Param("id") id: string): Promise<unknown> { return this.chg.get(requireTenantId(u), u, id); }
  @Post("changes/:id/review") @HttpCode(200) changeReview(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ReviewChangeDto): Promise<unknown> { return this.chg.review(requireTenantId(u), u, id, b); }
  @Post("changes/:id/dispatch") @HttpCode(200) @ApiOperation({ summary: "Deliver to each authorized recipient; consent is rechecked first; each outcome is reported separately" })
  changeDispatch(@CurrentUser() u: JwtUser, @Param("id") id: string): Promise<unknown> { return this.chg.dispatch(requireTenantId(u), u, id); }
  @Post("changes/:id/retry") @HttpCode(200) changeRetry(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ChangeRecipientDto): Promise<unknown> { return this.chg.retry(requireTenantId(u), u, id, b.recipient); }
  @Post("changes/:id/resolve-conflict") @HttpCode(200) changeResolve(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ResolveConflictDto): Promise<unknown> { return this.chg.resolve(requireTenantId(u), u, id, b.recipient, b.keep); }

  @Get("patient360/:patientId") @ApiOperation({ summary: "Role-aware Patient 360 for one facility context. Same projection for api, export and print" })
  p360api(@CurrentUser() u: JwtUser, @Param("patientId") p: string, @Query("clinicId") clinicId?: string): Promise<unknown> { return this.p360.overview(requireTenantId(u), u, p, clinicId, "API"); }
  @Get("patient360/:patientId/export") @Header("Content-Disposition", "attachment; filename=\"patient-360.json\"") @Header("Cache-Control", "no-store")
  p360export(@CurrentUser() u: JwtUser, @Param("patientId") p: string, @Query("clinicId") clinicId?: string): Promise<unknown> { return this.p360.overview(requireTenantId(u), u, p, clinicId, "EXPORT"); }
  @Get("patient360/:patientId/print") @Header("Content-Type", "text/html; charset=utf-8") @Header("Cache-Control", "no-store")
  async p360print(@CurrentUser() u: JwtUser, @Param("patientId") p: string, @Query("clinicId") clinicId?: string): Promise<string> { return renderPrint(await this.p360.overview(requireTenantId(u), u, p, clinicId, "PRINT")); }
}

const esc = (v: unknown): string => String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
/** Printable page built only from the already-filtered overview: nothing is read twice. */
export function renderPrint(r: { overview: { sections: Record<string, { items: Record<string, unknown>[] } | undefined>; navigation: string[]; roleGroup: string }; patient: { mrn: string; name: string } }): string {
  const body = r.overview.navigation.map((s) => `<section><h2>${esc(s)}</h2><ul>${(r.overview.sections[s]?.items ?? []).map((i) => `<li>${esc(Object.entries(i).filter(([k]) => k !== "id").map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join("; ") : v}`).join(" | "))}</li>`).join("")}</ul></section>`).join("");
  return `<!doctype html><html lang="en" dir="auto"><meta charset="utf-8"><title>Patient 360</title><body><h1>${esc(r.patient.name)} (${esc(r.patient.mrn)})</h1><p>${esc(r.overview.roleGroup)}</p>${body}</body></html>`;
}
