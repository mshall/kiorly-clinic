import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Query,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { EntitlementGuard } from "../entitlements/entitlement.guard";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import { REPORTS_VIEW_ROLES } from "../user-nav-tabs/nav-tab-module-roles";
import { MarketplaceImpactService } from "./kiorly-impact.service";
import { ReportsExportService } from "./reports-export.service";
import { ReportsService } from "./reports.service";
import { ReportsPutScheduleBodyDto } from "./reports.controller.dto";

@ApiTags("reports")
@ApiBearerAuth("bearer")
@Controller("reports")
@UseGuards(JwtAuthGuard, EntitlementGuard)
@RequiresEntitlement("mod_reports")
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly exports: ReportsExportService,
    private readonly kiorlyImpact: MarketplaceImpactService,
    private readonly navTabAccess: NavTabAccessService,
  ) {}

  private async assertView(user: JwtUser): Promise<void> {
    await this.navTabAccess.assertViewTab(user, "reports", REPORTS_VIEW_ROLES, "You do not have permission to view reports");
  }

  @Get("profit-loss")
  @ApiOperation({ summary: "Revenue, expenses, and net profit for a period (multi-currency)" })
  @ApiOkResponse()
  async profitLoss(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("clinicId") clinicId?: string,
  ) {
    await this.assertView(user);
    return this.reports.profitLoss(requireTenantId(user), from, to, clinicId, user);
  }

  @Get("performance")
  @ApiOperation({ summary: "Organization or clinic performance KPIs for a period" })
  @ApiOkResponse()
  async performance(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("clinicId") clinicId?: string,
  ) {
    await this.assertView(user);
    return this.reports.performanceSummary(requireTenantId(user), from, to, clinicId, user);
  }

  @Get("clinic-breakdown")
  @ApiOperation({ summary: "Per-clinic revenue, expenses, and operational metrics" })
  @ApiOkResponse()
  async clinicBreakdown(@CurrentUser() user: JwtUser, @Query("from") from?: string, @Query("to") to?: string) {
    await this.assertView(user);
    return this.reports.clinicBreakdown(requireTenantId(user), from, to, user);
  }

  @Get("monthly-series")
  @ApiOperation({ summary: "Per-month visits, posted revenue, expenses, and new patients (multi-currency)" })
  @ApiOkResponse()
  async monthlySeries(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("clinicId") clinicId?: string,
  ) {
    await this.assertView(user);
    return this.reports.monthlySeries(requireTenantId(user), from, to, clinicId, user);
  }

  @Get("patient-acquisition/patients")
  @ApiOperation({ summary: "Paginated patients for one acquisition channel in a date range" })
  @ApiOkResponse()
  async patientAcquisitionPatients(
    @CurrentUser() user: JwtUser,
    @Query("channel") channel?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("search") search?: string,
    @Query("mrn") mrn?: string,
    @Query("name") name?: string,
    @Query("phone") phone?: string,
    @Query("branch") branch?: string,
    @Query("detail") detail?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
  ) {
    await this.assertView(user);
    return this.reports.patientAcquisitionPatients(
      requireTenantId(user),
      {
        channel: channel ?? "",
        from,
        to,
        search,
        mrn,
        name,
        phone,
        branch,
        detail,
        page,
        pageSize,
        sortBy,
        sortOrder,
      },
      user,
    );
  }

  @Get("patient-acquisition")
  @ApiOperation({ summary: "New patient registrations grouped by acquisition channel (how they found us)" })
  @ApiOkResponse()
  async patientAcquisition(@CurrentUser() user: JwtUser, @Query("from") from?: string, @Query("to") to?: string) {
    await this.assertView(user);
    return this.reports.patientAcquisitionBreakdown(requireTenantId(user), from, to, user);
  }

  @Get("operation-acquisition")
  @ApiOperation({
    summary:
      "Operations grouped by acquisition channel with money totals; optional isContract=true|false|contract|standard",
  })
  @ApiOkResponse()
  async operationAcquisition(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("clinicId") clinicId?: string,
    @Query("isContract") isContract?: string,
  ) {
    await this.assertView(user);
    return this.reports.operationAcquisitionRevenue(
      requireTenantId(user),
      from,
      to,
      clinicId,
      isContract,
      user,
    );
  }

  @Get("encounter-acquisition")
  @ApiOperation({
    summary: "Finalized encounters grouped by patient acquisition channel with visit fee paid/total",
  })
  @ApiOkResponse()
  async encounterAcquisition(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("clinicId") clinicId?: string,
  ) {
    await this.assertView(user);
    return this.reports.encounterAcquisitionRevenue(
      requireTenantId(user),
      from,
      to,
      clinicId,
      user,
    );
  }

  @Get("kiorly")
  @RequiresEntitlement("mod_revenue")
  @ApiOperation({ summary: "RP-03 Kiorly impact report for a billing period (all tiers with revenue)" })
  @ApiOkResponse()
  async kiorly(@CurrentUser() user: JwtUser, @Query("period") period?: string) {
    // Available on Lite+ (mod_revenue); still requires reports nav for Pro+ UI, owners always see Kiorly tab.
    return this.kiorlyImpact.report(requireTenantId(user), period, user);
  }

  @Get("operations")
  @ApiOperation({ summary: "RP-01 operational KPIs: no-show, utilisation, revenue/hour, sources" })
  @ApiOkResponse()
  async operations(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("period") period?: string,
    @Query("clinicId") clinicId?: string,
  ) {
    await this.assertView(user);
    let fromEff = from;
    let toEff = to;
    if (!fromEff && !toEff && period?.match(/^\d{4}-\d{2}$/)) {
      const [y, m] = period.split("-").map(Number);
      fromEff = `${period}-01`;
      const last = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
      toEff = `${period}-${String(last).padStart(2, "0")}`;
    }
    return this.reports.operationsReport(requireTenantId(user), fromEff, toEff, clinicId, user);
  }

  @Get("ar-aging")
  @ApiOperation({ summary: "RP-04 AR aging buckets per payer (open claim lines)" })
  @ApiOkResponse()
  async arAging(@CurrentUser() user: JwtUser, @Query("asOf") asOf?: string) {
    await this.assertView(user);
    return this.reports.arAging(requireTenantId(user), asOf, user);
  }

  @Get("payouts")
  @ApiOperation({ summary: "RP-04 Kiorly + doctor payout tracking" })
  @ApiOkResponse()
  async payouts(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ) {
    await this.assertView(user);
    return this.reports.payouts(requireTenantId(user), from, to, user);
  }

  @Get("branch-pl")
  @ApiOperation({ summary: "RP-04 branch P&L reconciled to revenue and expense tables" })
  @ApiOkResponse()
  async branchPl(
    @CurrentUser() user: JwtUser,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ) {
    await this.assertView(user);
    return this.reports.branchPl(requireTenantId(user), from, to, user);
  }

  @Get("schedule")
  @ApiOperation({ summary: "RP-02 weekly report schedule for the tenant" })
  @ApiOkResponse()
  async getSchedule(@CurrentUser() user: JwtUser) {
    await this.assertView(user);
    return this.exports.getSchedule(requireTenantId(user));
  }

  @Put("schedule")
  @ApiOperation({ summary: "Update weekly report schedule (owners / finance)" })
  @ApiOkResponse()
  async putSchedule(
    @CurrentUser() user: JwtUser,
    @Body()
    body: ReportsPutScheduleBodyDto,
  ) {
    await this.assertView(user);
    return this.exports.putSchedule(requireTenantId(user), body ?? {});
  }

  @Get(":key/export")
  @ApiOperation({ summary: "RP-02 export a report as xlsx or PDF" })
  @ApiProduces("application/vnd.ms-excel", "application/pdf")
  @ApiOkResponse()
  async exportReport(
    @CurrentUser() user: JwtUser,
    @Param("key") key: string,
    @Query("format") format?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("clinicId") clinicId?: string,
  ) {
    await this.assertView(user);
    const result = await this.exports.export(requireTenantId(user), key, format, from, to, clinicId, user);
    return new StreamableFile(result.body, {
      type: result.contentType,
      disposition: `attachment; filename="${result.filename}"`,
    });
  }
}
