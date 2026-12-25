import { Module } from "@nestjs/common";
import { InvoiceDocumentController } from "./g01-s15a-invoice-document.controller";
import { InvoiceDocumentService } from "./g01-s15a-invoice-document.service";
import { InvoicesController } from "./invoices.controller";
import { InvoicesService } from "./invoices.service";
import { InvoiceStatementService } from "./invoice-statement.service";

@Module({
  controllers: [InvoicesController, InvoiceDocumentController],
  providers: [InvoicesService, InvoiceStatementService, InvoiceDocumentService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
