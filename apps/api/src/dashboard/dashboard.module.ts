import { Module } from "@nestjs/common";
import { PayrollExpensesModule } from "../payroll/payroll-expenses.module";
import { RevenueShareModule } from "../revenue-share/revenue-share.module";
import { SupplierPayablesModule } from "../supplier-payables/g01-w521-supplier-payables.module";
import { DashboardController } from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";
import { CashMovementsController } from "./g01-w432-cash-movements.controller";
import { CashMovementsService } from "./g01-w432-cash-movements.service";
import { OwnerFinanceSummaryController } from "./g01-s15a-owner-finance-summary.controller";
import { OwnerFinanceSummaryService } from "./g01-s15a-owner-finance-summary.service";

@Module({
  imports: [PayrollExpensesModule, RevenueShareModule, SupplierPayablesModule],
  controllers: [DashboardController, OwnerFinanceSummaryController, CashMovementsController],
  providers: [DashboardService, OwnerFinanceSummaryService, CashMovementsService],
})
export class DashboardModule {}
