import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { CashMovementsService } from "./g01-w432-cash-movements.service";

/** G01 S15 gap 3: the cash movements behind the owner finance summary. Same viewers and branch scope as `GET /dashboards/owner-finance-summary`. */
@ApiTags("dashboards")
@ApiBearerAuth("bearer")
@Controller("dashboards")
@UseGuards(JwtAuthGuard)
export class CashMovementsController {
  constructor(private readonly cash: CashMovementsService) {}

  @Get("owner-finance-summary/cash-movements")
  @ApiOperation({ summary: "Cash movements behind the owner finance summary cash figures: newest first, paginated, with period totals; no patient or staff identity" })
  @ApiOkResponse({ description: "One page of recorded cash movements plus whole-period totals and the opening balance, one currency, role- and branch-scoped" })
  list(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("clinicId") clinicId?: string,
    @Query("currency") currency?: string,
    @Query("direction") direction?: string,
    @Query("sourceType") sourceType?: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    return this.cash.list(requireTenantId(user), user, { from, to, clinicId, currency, direction, sourceType, limit, cursor });
  }
}
