import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { BillingPlatformModule } from "../billing-platform/billing-platform.module";
import { PayrollExpensesModule } from "../payroll/payroll-expenses.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { UserNavTabsModule } from "../user-nav-tabs/user-nav-tabs.module";
import { MarketplaceImpactService } from "./kiorly-impact.service";
import { ReportsController } from "./reports.controller";
import { ReportsExportService } from "./reports-export.service";
import { ReportsService } from "./reports.service";
import { AccountantExportController } from "./accountant-export.controller";
import { AccountantExportService } from "./accountant-export.service";

@Module({
  imports: [AuditModule, PayrollExpensesModule, UserNavTabsModule, BillingPlatformModule, SubscriptionsModule],
  controllers: [ReportsController, AccountantExportController],
  providers: [ReportsService, ReportsExportService, MarketplaceImpactService, AccountantExportService],
  exports: [ReportsService, ReportsExportService, MarketplaceImpactService],
})
export class ReportsModule {}
