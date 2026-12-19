import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Put, Req, Res, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { PASSPORT_PORTAL_FLAG } from "./passport-portal.constants";
import { IssueCheckinCodeDto, RecordInviteDto, RedeemCheckinCodeDto, UpsertPortalDto } from "./passport-portal.dto";
import { entitlementMatrix } from "./portal-entitlements.core";
import { vcard } from "./portal-extras.core";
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

  @Get("entitlements")
  @ApiOperation({ summary: "Prepared (not enforced, nothing charged) free vs configurable portal feature matrix" })
  entitlements() {
    return { enforced: false, features: entitlementMatrix() };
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

/**
 * Staff-only draft preview of the branded page. Flag OFF: FeatureGuard answers 403 FEATURE_DISABLED like every staff route (the service also 404s as a second check).
 * Read-only, never cached, never indexed. Role (portal admin) and tenant come from the JWT only.
 */
@ApiTags("passport-portal")
@ApiBearerAuth("bearer")
@Controller("passport-portal")
@UseGuards(JwtAuthGuard, FeatureGuard)
@RequiresFeature(PASSPORT_PORTAL_FLAG)
export class PassportPortalPreviewController {
  constructor(private readonly svc: PassportPortalService) {}

  @Get("portal/preview")
  @ApiOperation({ summary: "Staff: the organisation's current page projected as the public page renders it (works while unpublished; 404 when the flag is OFF; read-only)" })
  async preview(@CurrentUser() u: JwtUser, @Res({ passthrough: true }) res: Response) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.setHeader("Cache-Control", "no-store, private");
    return this.svc.previewPortal(requireTenantId(u), u);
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

  @Get(":slug/card.vcf")
  @ApiOperation({ summary: "Public: digital card (vCard) for a published portal" })
  async card(@Param("slug") slug: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const p = (await this.svc.publicPortal(String(slug).toLowerCase())) as { displayName: string; contact: string | null; slug: string } | null;
    if (!p) { res.setHeader("Cache-Control", "no-store"); throw new NotFoundException(); }
    res.setHeader("Content-Type", "text/vcard; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${p.slug}.vcf"`);
    return vcard({ displayName: p.displayName, phone: p.contact, url: `${req.protocol}://${req.get("host")}/p/${p.slug}` });
  }

  @Get(":slug/widget")
  @ApiOperation({ summary: "Public: widget data, only for an origin the organisation registered (otherwise 404, no CORS header)" })
  async widget(@Param("slug") slug: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const origin = req.get("origin");
    const p = await this.svc.widgetFor(String(slug).toLowerCase(), origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Cache-Control", "no-store");
    if (!p || !origin) throw new NotFoundException();
    res.setHeader("Access-Control-Allow-Origin", origin);
    return p;
  }
}
