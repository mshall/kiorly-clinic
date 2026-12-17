import { applyDecorators, Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Res, UseGuards, BadRequestException } from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { ChangeGuardianDto, CreateConsentRequestDto, DecideDto, DelegationRequestDto, EmergencyCardDto, EvaluateAccessDto, ExportRequestDto, IssueChallengeDto, IssueVaultDto, ReasonDto, RedeemChallengeDto, ReplaceUploadDto, ResolveDisputeDto, ResolveVaultRequestDto, ReverifyDto, ReviewDto, StaffReadDto, SwitchContextDto, UploadVaultDto, VaultChangeRequestDto, VerifyAuthorityDto } from "./passport-consent.dto";
import { PASSPORT_CONSENT_FLAG } from "./passport-consent.constants";
import { PassportConsentService } from "./passport-consent.service";
import { PassportFamilyService, type PatientActor } from "./passport-family.service";
import { PassportVaultService } from "./passport-vault.service";

const Actor = () => applyDecorators(ApiHeader({ name: "x-passport-account", description: "Opaque account reference the staff-assisted or patient-app gateway acts for" }), ApiHeader({ name: "x-passport-session", description: "Client session id of that account" }));
const actorOf = (account?: string, session?: string): PatientActor => {
  if (!account || !session || account.length > 80 || session.length > 120) throw new BadRequestException("x-passport-account and x-passport-session are required");
  return { accountRef: account, sessionId: session };
};

/**
 * Family workspace, consent center, QR sharing, Health Vault and export (PASSPORT_SCALE_01, ps-04). Every action needs clinic.passport_consent_v1
 * (launch-locked, OFF => 403 FEATURE_DISABLED). There is no patient session in this API yet: patient-side calls carry the account and session headers and are
 * made by authorised staff or the patient-app gateway; the staff user is recorded as `assistedBy`.
 */
@ApiTags("passport-consent")
@ApiBearerAuth("bearer")
@Controller("passport-consent")
@UseGuards(JwtAuthGuard, FeatureGuard)
@RequiresFeature(PASSPORT_CONSENT_FLAG)
export class PassportConsentController {
  constructor(private readonly family: PassportFamilyService, private readonly consent: PassportConsentService, private readonly vault: PassportVaultService) {}

  // ---- family (P17)
  @Post("family/delegations") @HttpCode(201) @ApiOperation({ summary: "Ask for access to another person's record: starts unverified, grants nothing" })
  requestDelegation(@CurrentUser() u: JwtUser, @Body() b: DelegationRequestDto) { return this.family.requestDelegation(requireTenantId(u), u, b); }
  @Post("family/delegations/:id/verify") @HttpCode(200) @ApiOperation({ summary: "Reviewer confirms the authority document (a different person than the one who recorded the request)" })
  verify(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: VerifyAuthorityDto) { return this.family.verifyAuthority(requireTenantId(u), u, id, b.authorityKind); }
  @Post("family/delegations/:id/revoke") @HttpCode(200) revoke(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ReasonDto) { return this.family.revokeDelegation(requireTenantId(u), u, id, b.reason ?? "revoked"); }
  @Post("family/delegations/:id/withdraw") @HttpCode(200) @Actor()
  withdraw(@CurrentUser() u: JwtUser, @Param("id") id: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.family.withdraw(requireTenantId(u), u, actorOf(a, s), id); }
  @Post("family/delegations/:id/change-guardian") @HttpCode(200) changeGuardian(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ChangeGuardianDto) { return this.family.changeGuardian(requireTenantId(u), u, id, b); }
  @Post("family/delegations/:id/reverify") @HttpCode(200) @Actor()
  reverify(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ReverifyDto, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.family.reverify(requireTenantId(u), u, actorOf(a, s), id, b.keep); }
  @Post("family/subjects/:id/dispute") @HttpCode(200) dispute(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ReasonDto) { return this.family.openDispute(requireTenantId(u), u, id, b.reason ?? "dispute"); }
  @Post("family/subjects/:id/dispute/resolve") @HttpCode(200) resolveDispute(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ResolveDisputeDto) { return this.family.resolveDispute(requireTenantId(u), u, id, b.keepDelegationIds); }
  @Get("family/subjects/:id/delegations") listForSubject(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.family.listForSubject(requireTenantId(u), u, id); }
  @Get("family/delegations") @Actor() mine(@CurrentUser() u: JwtUser, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.family.listForHolder(requireTenantId(u), u, actorOf(a, s)); }
  @Post("family/age-transitions/run") @HttpCode(200) @ApiOperation({ summary: "Move guardian delegations of people who reached the age of majority to re-verification (idempotent)" })
  ageRun(@CurrentUser() u: JwtUser) { this.family.assertRole(u, ["CLINIC_ADMIN", "GROUP_ADMIN", "BRANCH_MANAGER"] as never); return this.family.processAgeTransitions(requireTenantId(u)); }
  @Post("family/context/switch") @HttpCode(200) @Actor() @ApiOperation({ summary: "Explicitly start acting for another person" })
  switchContext(@CurrentUser() u: JwtUser, @Body() b: SwitchContextDto, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.family.switchContext(requireTenantId(u), u, actorOf(a, s), b.subjectPatientId); }
  @Get("family/context") @Actor() context(@CurrentUser() u: JwtUser, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.family.currentContext(requireTenantId(u), actorOf(a, s)); }
  @Post("family/context/end") @HttpCode(200) @Actor() endSession(@CurrentUser() u: JwtUser, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.family.endSession(requireTenantId(u), u, actorOf(a, s)); }
  @Get("family/calendar") @Actor() calendar(@CurrentUser() u: JwtUser, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.family.familyCalendar(requireTenantId(u), u, actorOf(a, s)); }

  // ---- consent (P20)
  @Post("requests") @HttpCode(201) @ApiOperation({ summary: "A clinician asks the patient for access (requester, facility, role, purpose, fields, actions, durations)" })
  createRequest(@CurrentUser() u: JwtUser, @Body() b: CreateConsentRequestDto) { return this.consent.createRequest(requireTenantId(u), u, b); }
  @Get("requests/:id") @Actor() @ApiOperation({ summary: "What the patient sees, in English or Arabic, nothing preselected" })
  viewRequest(@CurrentUser() u: JwtUser, @Param("id") id: string, @Query("locale") locale?: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.consent.viewRequest(requireTenantId(u), u, actorOf(a, s), id, locale === "ar" ? "ar" : "en"); }
  @Get("subjects/:id/requests") @Actor() listRequests(@CurrentUser() u: JwtUser, @Param("id") id: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.consent.listRequests(requireTenantId(u), u, actorOf(a, s), id); }
  @Post("requests/:id/decision") @HttpCode(200) @Actor() @ApiOperation({ summary: "Approve selected items and actions, or deny" })
  decide(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: DecideDto, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.consent.decide(requireTenantId(u), u, actorOf(a, s), id, b); }
  @Post("evaluate") @HttpCode(200) @ApiOperation({ summary: "Server-side decision for one access (any channel). Always recorded in the access history" })
  evaluate(@CurrentUser() u: JwtUser, @Body() b: EvaluateAccessDto) { return this.consent.evaluate(requireTenantId(u), u, b); }
  @Post("grants/:id/revoke") @HttpCode(200) @Actor() revokeGrant(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ReasonDto, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.consent.revokeGrant(requireTenantId(u), u, actorOf(a, s), id, b.reason); }
  @Post("subjects/:id/withdraw-all") @HttpCode(200) @Actor() withdrawAll(@CurrentUser() u: JwtUser, @Param("id") id: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.consent.withdrawAll(requireTenantId(u), u, actorOf(a, s), id); }
  @Get("subjects/:id/grants") @Actor() grants(@CurrentUser() u: JwtUser, @Param("id") id: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.consent.listGrants(requireTenantId(u), u, actorOf(a, s), id); }
  @Get("subjects/:id/history") @Actor() history(@CurrentUser() u: JwtUser, @Param("id") id: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.consent.accessHistory(requireTenantId(u), u, actorOf(a, s), id); }
  @Get("subjects/:id/receipts") @Actor() receipts(@CurrentUser() u: JwtUser, @Param("id") id: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.consent.receipts(requireTenantId(u), u, actorOf(a, s), id); }
  @Get("subjects/:id/epoch") @ApiOperation({ summary: "Consent epoch: any cache of a decision must be keyed on it" }) epoch(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.consent.epoch(requireTenantId(u), id); }
  @Post("challenges") @HttpCode(201) @Actor() @ApiOperation({ summary: "Issue an opaque, short-lived QR secret (shown once)" })
  issueChallenge(@CurrentUser() u: JwtUser, @Body() b: IssueChallengeDto, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.consent.issueChallenge(requireTenantId(u), u, actorOf(a, s), b); }
  @Post("challenges/redeem") @HttpCode(200) @ApiOperation({ summary: "Recipient scans the QR: one atomic redemption creates the grant; every failure is the same neutral 400" })
  redeem(@CurrentUser() u: JwtUser, @Body() b: RedeemChallengeDto) { return this.consent.redeemChallenge(requireTenantId(u), u, b.secret); }
  @Post("maintenance/identity-orders") @HttpCode(200) @ApiOperation({ summary: "Apply unapplied identity revocation orders from ps-02 (idempotent)" })
  identityOrders(@CurrentUser() u: JwtUser) { this.family.assertRole(u, ["CLINIC_ADMIN", "GROUP_ADMIN", "BRANCH_MANAGER"] as never); return this.consent.applyIdentityRevocationOrders(requireTenantId(u)); }
  @Post("maintenance/cleanup") @HttpCode(200) cleanup(@CurrentUser() u: JwtUser) { this.family.assertRole(u, ["CLINIC_ADMIN", "GROUP_ADMIN", "BRANCH_MANAGER"] as never); return this.vault.cleanupExpired(requireTenantId(u)); }

  // ---- vault (P19)
  @Post("vault/uploads") @HttpCode(201) @Actor() upload(@CurrentUser() u: JwtUser, @Body() b: UploadVaultDto, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.vault.upload(requireTenantId(u), u, actorOf(a, s), b); }
  @Post("vault/issue") @HttpCode(201) @ApiOperation({ summary: "Provider-issued evidence (issuer and source recorded)" }) issue(@CurrentUser() u: JwtUser, @Body() b: IssueVaultDto) { return this.vault.issue(requireTenantId(u), u, b); }
  @Get("vault/subjects/:id/items") @Actor() list(@CurrentUser() u: JwtUser, @Param("id") id: string, @Query("category") category?: string, @Query("history") history?: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.vault.list(requireTenantId(u), u, actorOf(a, s), id, { category, includeHistory: history === "1" }); }
  @Get("vault/items/:id/content") @Actor() @ApiOperation({ summary: "Protected preview or download for the patient or a delegate" })
  async content(@CurrentUser() u: JwtUser, @Param("id") id: string, @Res({ passthrough: true }) res: Response, @Query("mode") mode?: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) {
    const r = await this.vault.read(requireTenantId(u), u, actorOf(a, s), id, mode === "preview" ? "preview" : "download");
    for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
    return r.bytes;
  }
  @Post("vault/items/:id/staff-read") @HttpCode(200) @ApiOperation({ summary: "Staff read of a Vault item, only through the consent decision" })
  async staffRead(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: StaffReadDto, @Res({ passthrough: true }) res: Response) {
    const r = await this.vault.staffRead(requireTenantId(u), u, id, b);
    for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
    return r.bytes;
  }
  @Post("vault/requests") @HttpCode(201) @Actor() requestChange(@CurrentUser() u: JwtUser, @Body() b: VaultChangeRequestDto, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.vault.requestChange(requireTenantId(u), u, actorOf(a, s), b); }
  @Get("vault/requests/open") openRequests(@CurrentUser() u: JwtUser) { return this.vault.openRequests(requireTenantId(u), u); }
  @Post("vault/requests/:id/resolve") @HttpCode(200) resolveRequest(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ResolveVaultRequestDto) { return this.vault.resolveRequest(requireTenantId(u), u, id, b as never); }
  @Post("vault/items/:id/replace") @HttpCode(200) @Actor() replace(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ReplaceUploadDto, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.vault.replaceOwnUpload(requireTenantId(u), u, actorOf(a, s), id, b); }
  @Post("vault/emergency-card") @HttpCode(201) @Actor() @ApiOperation({ summary: "Optional, minimized; not displayable until a qualified reviewer approves" })
  card(@CurrentUser() u: JwtUser, @Body() b: EmergencyCardDto, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.vault.saveEmergencyCard(requireTenantId(u), u, actorOf(a, s), b.subjectPatientId, b.card); }
  @Post("vault/emergency-card/:id/review") @HttpCode(200) reviewCard(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ReviewDto) { return this.vault.reviewEmergencyCard(requireTenantId(u), u, id, b.approve); }
  @Post("vault/exports") @HttpCode(201) @Actor() @ApiOperation({ summary: "Create an encrypted export; the passcode is returned once. Unsupported formats are refused with the documented gaps" })
  exportRequest(@CurrentUser() u: JwtUser, @Body() b: ExportRequestDto, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.vault.requestExport(requireTenantId(u), u, actorOf(a, s), b); }
  @Get("vault/exports/:id") @Actor() exportStatus(@CurrentUser() u: JwtUser, @Param("id") id: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) { return this.vault.exportStatus(requireTenantId(u), u, actorOf(a, s), id); }
  @Get("vault/exports/:id/download") @Actor() @ApiOperation({ summary: "Resumable range download (offset, length). Identity, authority, expiry and staleness are checked on every call" })
  async download(@CurrentUser() u: JwtUser, @Param("id") id: string, @Res({ passthrough: true }) res: Response, @Query("offset") offset?: string, @Query("length") length?: string, @Query("acceptStale") acceptStale?: string, @Headers("x-passport-account") a?: string, @Headers("x-passport-session") s?: string) {
    const r = await this.vault.downloadExport(requireTenantId(u), u, a && s ? actorOf(a, s) : null, id, { offset: offset ? Number(offset) : 0, length: length ? Number(length) : undefined, acceptStale: acceptStale === "1" });
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("X-Total-Bytes", String(r.totalBytes));
    res.setHeader("X-Offset", String(r.offset));
    res.setHeader("X-Complete", String(r.complete));
    if (r.sha256) res.setHeader("X-Bundle-Sha256", r.sha256);
    return r.bytes;
  }
}
