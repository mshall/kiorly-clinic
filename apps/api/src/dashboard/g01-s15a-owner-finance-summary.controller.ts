import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { OwnerFinanceSummaryService } from "./g01-s15a-owner-finance-summary.service";

/** G01 S15: the owner finance summary. Same viewers and branch scope as `GET /dashboards/money-position`. */
@ApiTags("dashboards")
@ApiBearerAuth("bearer")
@Controller("dashboards")
@UseGuards(JwtAuthGuard)
export class OwnerFinanceSummaryController {
  constructor(private readonly summary: OwnerFinanceSummaryService) {}

  @Get("owner-finance-summary")
  @ApiOperation({
    summary:
      "Owner finance summary: sales, collections, expenses, net cash movement, receivables, supplier liabilities, practitioner dues, overdue items, mismatches, discounts, voids and expected receipts, each with definition, source, coverage, last update and drill-down; unavailable figures carry a reason and no value",
  })
  @ApiOkResponse({ description: "Figures grouped by kind (revenue, cash, profit, estimates and others), one currency, role- and branch-scoped" })
  ownerFinanceSummary(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("clinicId") clinicId?: string,
    @Query("currency") currency?: string,
  ) {
    return this.summary.summary(requireTenantId(user), user, { from, to, clinicId, currency });
  }
}
