import { PractitionerDuesAccruedService } from "./g01-w521-practitioner-dues-accrued.service";
import { Module } from "@nestjs/common";
import { InvoiceLedgerReconcileController } from "./g01-w329-invoice-ledger-reconcile.controller";
import { InvoiceLedgerReconcileService } from "./g01-w329-invoice-ledger-reconcile.service";
import { RevenueShareController } from "./revenue-share.controller";
import { RevenueShareService } from "./revenue-share.service";

@Module({
  controllers: [RevenueShareController, InvoiceLedgerReconcileController],
  providers: [RevenueShareService, InvoiceLedgerReconcileService, PractitionerDuesAccruedService],
  exports: [RevenueShareService, InvoiceLedgerReconcileService, PractitionerDuesAccruedService],
})
export class RevenueShareModule {}
