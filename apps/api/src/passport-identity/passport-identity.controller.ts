import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { PASSPORT_IDENTITY_FLAG } from "./passport-identity.constants";
import { AccountRefDto, ConfirmClaimDto, OpenRecoveryCaseDto, ReviewVoteDto, SubmitClaimDto, VerifyRecoveryDto } from "./passport-identity.dto";
import { PassportIdentityService } from "./passport-identity.service";

/** Claim of an existing local profile and account recovery. Every action needs clinic.passport_identity_v1 (OFF => 403 FEATURE_DISABLED). */
@ApiTags("passport-identity")
@ApiBearerAuth("bearer")
@Controller("passport-identity")
@UseGuards(JwtAuthGuard, FeatureGuard)
@RequiresFeature(PASSPORT_IDENTITY_FLAG)
export class PassportIdentityController {
  constructor(private readonly svc: PassportIdentityService) {}

  @Post("claims")
  @HttpCode(200)
  @ApiOperation({ summary: "Submit a claim on an existing local profile. Always answers the same neutral body, whatever the outcome" })
  submit(@CurrentUser() u: JwtUser, @Body() b: SubmitClaimDto, @Headers("idempotency-key") key?: string): Promise<unknown> { return this.svc.submitClaim(requireTenantId(u), u, key && !b.idempotencyKey ? { ...b, idempotencyKey: key } : b); }

  @Get("claims/:id/confirmation")
  @ApiOperation({ summary: "Masked minimal confirmation, only for the claimant and only while confirmable" })
  confirmation(@CurrentUser() u: JwtUser, @Param("id") id: string, @Query("claimantRef") claimantRef: string): Promise<unknown> { return this.svc.getConfirmation(requireTenantId(u), u, id, claimantRef ?? ""); }

  @Post("claims/:id/confirm")
  @HttpCode(200)
  @ApiOperation({ summary: "Affirmative confirmation links the record; anything else never does" })
  confirm(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ConfirmClaimDto): Promise<unknown> { return this.svc.confirmClaim(requireTenantId(u), u, id, b.claimantRef, b.affirmative); }

  @Post("claims/:id/review")
  @HttpCode(200)
  @ApiOperation({ summary: "Restricted review: the first reviewer records a vote, a different second reviewer decides" })
  review(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ReviewVoteDto): Promise<unknown> { return this.svc.reviewClaim(requireTenantId(u), u, id, b.approve); }

  @Post("claims/:id/dispute")
  @HttpCode(200)
  dispute(@CurrentUser() u: JwtUser, @Param("id") id: string): Promise<unknown> { return this.svc.restrictClaim(requireTenantId(u), u, id, "dispute"); }

  @Post("claims/:id/freeze")
  @HttpCode(200)
  freeze(@CurrentUser() u: JwtUser, @Param("id") id: string): Promise<unknown> { return this.svc.restrictClaim(requireTenantId(u), u, id, "freeze"); }

  @Post("claims/:id/unlink")
  @HttpCode(200)
  unlink(@CurrentUser() u: JwtUser, @Param("id") id: string): Promise<unknown> { return this.svc.restrictClaim(requireTenantId(u), u, id, "unlink"); }

  @Post("claims/:id/restore")
  @HttpCode(200)
  @ApiOperation({ summary: "Reversible correction by two distinct reviewers" })
  restore(@CurrentUser() u: JwtUser, @Param("id") id: string): Promise<unknown> { return this.svc.restoreClaim(requireTenantId(u), u, id); }

  @Get("claims/:id/history")
  history(@CurrentUser() u: JwtUser, @Param("id") id: string): Promise<unknown> { return this.svc.claimHistory(requireTenantId(u), u, id); }

  @Post("recovery/cases")
  @HttpCode(201)
  openCase(@CurrentUser() u: JwtUser, @Body() b: OpenRecoveryCaseDto): Promise<unknown> { return this.svc.openCase(requireTenantId(u), u, b); }

  @Post("recovery/cases/:id/verify")
  @HttpCode(200)
  verify(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: VerifyRecoveryDto): Promise<unknown> { return this.svc.verifyCase(requireTenantId(u), u, id, b); }

  @Post("recovery/cases/:id/finish-cooling")
  @HttpCode(200)
  finish(@CurrentUser() u: JwtUser, @Param("id") id: string): Promise<unknown> { return this.svc.finishCooling(requireTenantId(u), u, id); }

  @Post("recovery/cases/:id/cancel-cooling")
  @HttpCode(200)
  cancel(@CurrentUser() u: JwtUser, @Param("id") id: string): Promise<unknown> { return this.svc.cancelCooling(requireTenantId(u), u, id); }

  @Post("recovery/cases/:id/resolve")
  @HttpCode(200)
  resolve(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: ReviewVoteDto): Promise<unknown> { return this.svc.resolveRestricted(requireTenantId(u), u, id, b.approve); }

  @Post("recovery/freeze")
  @HttpCode(200)
  freezeAccount(@CurrentUser() u: JwtUser, @Body() b: AccountRefDto): Promise<unknown> { return this.svc.freezeAccount(requireTenantId(u), u, b); }

  @Post("recovery/unfreeze")
  @HttpCode(200)
  unfreezeAccount(@CurrentUser() u: JwtUser, @Body() b: AccountRefDto): Promise<unknown> { return this.svc.unfreezeAccount(requireTenantId(u), u, b); }
}
