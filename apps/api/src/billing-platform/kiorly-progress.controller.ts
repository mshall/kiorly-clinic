import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import type { JwtUser } from "../auth/jwt-user";
import { MarketplaceProgressService } from "./kiorly-progress.service";
import { LiteFeesService } from "./lite-fees.service";

@ApiTags("billing")
@ApiBearerAuth("bearer")
@UseGuards(JwtAuthGuard)
@Controller("billing")
export class KiorlyProgressController {
  constructor(
    private readonly progress: MarketplaceProgressService,
    private readonly liteFees: LiteFeesService,
  ) {}

  @Get("lite-fees")
  @ApiOperation({ summary: "SB-05 Lite plan: Kiorly marketplace fees this month, carry-forward and minimum invoice" })
  liteKiorlyFees(@CurrentUser() user: JwtUser, @Query("period") period?: string) {
    return this.liteFees.getLiteFees(user, period);
  }

  @Get("kiorly-progress")
  @ApiOperation({ summary: "CR-07 Kiorly marketplace progress toward Kiorly free this month" })
  kiorlyProgress(@CurrentUser() user: JwtUser, @Query("period") period?: string) {
    return this.progress.getProgress(user, period);
  }
}