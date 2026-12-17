import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { GroupOverviewKpisDto } from "../common/dto/dashboard.dto";
import { DashboardService } from "./dashboard.service";

@ApiTags("dashboards")
@ApiBearerAuth("bearer")
@Controller("dashboards")
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get("group-overview")
  @ApiOperation({ summary: "Group-level KPI snapshot" })
  @ApiOkResponse({ type: GroupOverviewKpisDto })
  groupOverview(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string
  ) {
    return this.dashboard.groupOverview(requireTenantId(user), from, to, user.role);
  }

  @Get("today")
  @ApiOperation({ summary: "Live clinic day snapshot (appointments, waiting, collections)" })
  today(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId?: string) {
    return this.dashboard.clinicToday(requireTenantId(user), clinicId);
  }

  @Get("trend")
  @ApiOperation({ summary: "Visits and collected money per clinic day, last N days and the N before (read-only, real records)" })
  trend(@CurrentUser() user: JwtUser, @Query("days") days?: string, @Query("clinicId") clinicId?: string) {
    return this.dashboard.trend(requireTenantId(user), user.role, days, clinicId);
  }
}
