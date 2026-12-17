import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { PASSPORT_V2_G2_FLAG } from "./passport-v2-g2.constants";
import { AssetReleaseDto, AttemptGuestClaimDto, ClaimAccessDto, CreateRelationshipDto, RelationshipAccessDto, RevokeRelationshipDto, IssueGuestClaimDto, RegRequirementsDto, RegTimingDto, ReverseGuestClaimDto } from "./passport-v2-g2.dto";
import { PassportV2G2Service } from "./passport-v2-g2.service";
import { PassportV2G2RelationshipsService } from "./passport-v2-g2-relationships.service";

/** Passport V2 g2. Every action needs clinic.passport_v2_g2 (OFF => 403 FEATURE_DISABLED). */
@ApiTags("passport-v2-g2")
@ApiBearerAuth("bearer")
@Controller("passport-v2-g2")
@UseGuards(JwtAuthGuard, FeatureGuard)
@RequiresFeature(PASSPORT_V2_G2_FLAG)
export class PassportV2G2Controller {
  constructor(private readonly svc: PassportV2G2Service, private readonly rel: PassportV2G2RelationshipsService) {}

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
  requirements(@Body() b: RegRequirementsDto): unknown { return this.svc.requirementsFor(b); }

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
}
