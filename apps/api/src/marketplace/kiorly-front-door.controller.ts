import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { MarketplaceFrontDoorService } from "./kiorly-front-door.service";
import type { TalkToUsInput } from "./kiorly-front-door.logic";
import { MarketplaceFrontDoorInterestBodyDto, MarketplaceFrontDoorStartBodyDto } from "./kiorly-front-door.controller.dto";

/** State-aware front door of the Kiorly tab (ADR-040). Owner / admin only (same guard as the Connect wizard). */
@ApiTags("kiorly")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("kiorly/front-door")
export class KiorlyFrontDoorController {
  constructor(private readonly svc: MarketplaceFrontDoorService) {}
  @Get() @ApiOperation({ summary: "Front-door state (NOT_CONNECTED, IN_PROGRESS, WAITING, LIVE, ATTENTION) with recent Kiorly marketplace bookings for the live dashboard" })
  get(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId: string) { return this.svc.get(user, clinicId); }
  @Post("interest") @HttpCode(200) @ApiOperation({ summary: "Privacy-safe funnel marker: the standalone organisation viewed the Kiorly tab (once)" })
  interest(@CurrentUser() user: JwtUser, @Body() body: MarketplaceFrontDoorInterestBodyDto) { return this.svc.interest(user, body?.clinicId); }
  @Post("start") @HttpCode(200) @ApiOperation({ summary: "Start connecting: remember it and mark the funnel" })
  start(@CurrentUser() user: JwtUser, @Body() body: MarketplaceFrontDoorStartBodyDto) { return this.svc.start(user, body?.clinicId); }
  @Post("talk") @HttpCode(200) @ApiOperation({ summary: "Talk to us: send a signed lead (name, role, phone/e-mail, preferred time, note, consent) to Kiorly" })
  talk(@CurrentUser() user: JwtUser, @Body() body: TalkToUsInput & { clinicId: string }) { return this.svc.talk(user, body?.clinicId, body); }
}
