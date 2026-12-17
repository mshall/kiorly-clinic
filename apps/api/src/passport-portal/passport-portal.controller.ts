import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Put, Res, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { PASSPORT_PORTAL_FLAG } from "./passport-portal.constants";
import { IssueCheckinCodeDto, RecordInviteDto, RedeemCheckinCodeDto, UpsertPortalDto } from "./passport-portal.dto";
import { PassportPortalService } from "./passport-portal.service";

/** Staff side of the Passport front door: check-in codes, branded portal draft, activation invitations, inbox. Every action needs clinic.passport_portal_v1 (OFF => 403 FEATURE_DISABLED). */
@ApiTags("passport-portal")
@ApiBearerAuth("bearer")
@Controller("passport-portal")
@UseGuards(JwtAuthGuard, FeatureGuard)
@RequiresFeature(PASSPORT_PORTAL_FLAG)
export class PassportPortalController {
  constructor(private readonly svc: PassportPortalService) {}

  @Get("facility-code/:clinicId")
  @ApiOperation({ summary: "Static branch check-in code: opens the facility context only" })
  facility(@CurrentUser() u: JwtUser, @Param("clinicId") clinicId: string) {
    return this.svc.facilityCodeFor(requireTenantId(u), u, clinicId);
  }

  @Post("checkin-codes")
  @HttpCode(201)
  @ApiOperation({ summary: "Issue a short-lived single-use personal check-in code for an appointment (returned once)" })
  issue(@CurrentUser() u: JwtUser, @Body() b: IssueCheckinCodeDto) {
    return this.svc.issuePersonalCode(requireTenantId(u), u, b.appointmentId);
  }

  @Post("checkin-codes/redeem")
  @HttpCode(200)
  @ApiOperation({ summary: "Verify and burn a personal code at a branch; returns the appointment reference only" })
  redeem(@CurrentUser() u: JwtUser, @Body() b: RedeemCheckinCodeDto) {
    return this.svc.redeemPersonalCode(requireTenantId(u), u, b.code, b.clinicId);
  }

  @Get("portal")
  @ApiOperation({ summary: "The tenant's branded portal draft or published profile" })
  portal(@CurrentUser() u: JwtUser) {
    return this.svc.getPortal(requireTenantId(u), u);
  }

  @Put("portal")
  @ApiOperation({ summary: "Create or update the branded portal (a first call creates an unpublished draft)" })
  upsert(@CurrentUser() u: JwtUser, @Body() b: UpsertPortalDto) {
    return this.svc.upsertPortal(requireTenantId(u), u, b);
  }

  @Post("portal/publish")
  @HttpCode(200)
  publish(@CurrentUser() u: JwtUser) {
    return this.svc.setPortalStatus(requireTenantId(u), u, "PUBLISHED");
  }

  @Post("portal/unpublish")
  @HttpCode(200)
  unpublish(@CurrentUser() u: JwtUser) {
    return this.svc.setPortalStatus(requireTenantId(u), u, "UNPUBLISHED");
  }

  @Post("invites")
  @HttpCode(200)
  @ApiOperation({ summary: "Decide and record an optional activation invitation at a touchpoint (nothing is sent; never blocks the service)" })
  invite(@CurrentUser() u: JwtUser, @Body() b: RecordInviteDto) {
    return this.svc.recordInvite(requireTenantId(u), u, b);
  }

  @Get("inbox/:patientId")
  @ApiOperation({ summary: "A patient's inbox as the clinic sees it (lock-screen wording only; no clinical content)" })
  inbox(@CurrentUser() u: JwtUser, @Param("patientId") patientId: string) {
    return this.svc.listInbox(requireTenantId(u), patientId);
  }
}

/** Public read of a PUBLISHED portal. No auth; drafts and unpublished portals are the same 404 as an unknown slug and are never indexable. */
@ApiTags("passport-portal")
@Controller("public/portal")
export class PublicPassportPortalController {
  constructor(private readonly svc: PassportPortalService) {}

  @Get(":slug")
  @ApiOperation({ summary: "Public: the published branded portal profile (404 for drafts, unpublished and unknown)" })
  @ApiOkResponse()
  async get(@Param("slug") slug: string, @Res({ passthrough: true }) res: Response) {
    const p = await this.svc.publicPortal(String(slug).toLowerCase());
    res.setHeader("X-Robots-Tag", p ? "index, follow" : "noindex, nofollow");
    res.setHeader("Cache-Control", p ? "public, max-age=60" : "no-store");
    if (!p) throw new NotFoundException();
    return p;
  }
}
