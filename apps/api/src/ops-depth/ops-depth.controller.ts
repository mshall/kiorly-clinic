import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import type { ExportRow } from "./daily-close.core";
import { OPS_DEPTH_FLAG, OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";

class CloseBody {
  clinicId!: string;
  day!: string;
  exportRows?: ExportRow[];
}

class ReopenBody extends CloseBody {
  reason!: string;
}

/** V4 ops depth: finance daily close with export reconciliation guard. Writes require clinic.ops_depth_v4 (launch-locked OFF). */
@ApiTags("ops-depth")
@ApiBearerAuth("bearer")
@Controller("ops-depth")
@UseGuards(JwtAuthGuard, FeatureGuard)
export class OpsDepthController {
  constructor(private readonly dailyClose: OpsDepthDailyCloseService) {}

  @Get("status")
  @ApiOperation({ summary: "Whether clinic.ops_depth_v4 is enabled for this organisation" })
  status(@CurrentUser() user: JwtUser) {
    return this.dailyClose.status(user);
  }

  @Get("daily-close/preview")
  @ApiOperation({ summary: "Ledger row counts and whether the day is already closed (finance roles)" })
  preview(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId: string, @Query("day") day: string) {
    return this.dailyClose.preview(user, clinicId, day);
  }

  @Post("daily-close/close")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Close the day after export reconciles to the revenue ledger" })
  close(@CurrentUser() user: JwtUser, @Body() body: CloseBody) {
    return this.dailyClose.close(user, body.clinicId, body.day, body.exportRows);
  }

  @Post("daily-close/reopen")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Reopen with a reason after figures changed; export must reconcile again" })
  reopen(@CurrentUser() user: JwtUser, @Body() body: ReopenBody) {
    return this.dailyClose.reopen(user, body.clinicId, body.day, body.reason, body.exportRows);
  }
}