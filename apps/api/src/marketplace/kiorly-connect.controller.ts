import { Body, Controller, Get, HttpCode, Post, Put, Query, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { MarketplaceConnectService } from "./kiorly-connect.service";
import { MarketplaceConnectConsentBodyDto, MarketplaceConnectRequestBodyDto, MarketplaceConnectRefreshBodyDto } from "./kiorly-connect.controller.dto";

/** Organisation-facing "Connect to Kiorly" wizard (ADR-040): a step checklist computed from real state, plus consent and Request to go live. */
@ApiTags("kiorex")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("kiorex/connect")
export class KiorexConnectController {
  constructor(private readonly connect: MarketplaceConnectService) {}

  @Get()
  @ApiOperation({ summary: "Connect to Kiorly checklist: per-step status (done / action_needed / waiting_kiorex / blocked) with deep links, per-doctor progress" })
  get(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId: string) { return this.connect.get(user, clinicId); }

  @Get("disconnect-summary")
  @ApiOperation({ summary: "What stays open if the clinic stops being connected: upcoming marketplace appointments, open commission charges, held Kiorly Pay deposits, live listings (counts only), plus the existing exports. Records are never deleted." })
  disconnectSummary(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId: string) { return this.connect.disconnectSummary(user, clinicId); }

  @Get("disconnect-summary/export.csv")
  @ApiOperation({ summary: "The open-obligations list as a CSV (counts and next actions only). Read only." })
  async disconnectExport(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId: string) {
    const r = await this.connect.disconnectExport(user, clinicId);
    return new StreamableFile(Buffer.from(r.body, "utf8"), { type: "text/csv; charset=utf-8", disposition: `attachment; filename="${r.filename}"` });
  }

  @Put("consent")
  @ApiOperation({ summary: "Accept the marketplace terms and the fee acknowledgement (group admin / clinic admin)" })
  consent(@CurrentUser() user: JwtUser, @Body() body: MarketplaceConnectConsentBodyDto) { return this.connect.acceptTerms(user, body); }

  @Post("request")
  @HttpCode(200)
  @ApiOperation({ summary: "Request to go live: listings DRAFT -> PENDING_VERIFICATION, then LIVE once Kiorly ops approves" })
  request(@CurrentUser() user: JwtUser, @Body() body: MarketplaceConnectRequestBodyDto) { return this.connect.requestLive(user, body.clinicId, typeof body.enrolmentCode === "string" ? body.enrolmentCode.slice(0, 120) : undefined); }

  @Post("refresh")
  @HttpCode(200)
  @ApiOperation({ summary: "Refresh the Kiorly decision now" })
  refresh(@CurrentUser() user: JwtUser, @Body() body: MarketplaceConnectRefreshBodyDto) { return this.connect.get(user, body.clinicId); }
}
