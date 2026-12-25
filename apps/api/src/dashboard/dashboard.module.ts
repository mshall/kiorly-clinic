import { Module } from "@nestjs/common";
import { PayrollExpensesModule } from "../payroll/payroll-expenses.module";
import { RevenueShareModule } from "../revenue-share/revenue-share.module";
import { DashboardController } from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";
import { OwnerFinanceSummaryController } from "./g01-s15a-owner-finance-summary.controller";
import { OwnerFinanceSummaryService } from "./g01-s15a-owner-finance-summary.service";

@Module({
  imports: [PayrollExpensesModule, RevenueShareModule],
  controllers: [DashboardController, OwnerFinanceSummaryController],
  providers: [DashboardService, OwnerFinanceSummaryService],
})
export class DashboardModule {}
