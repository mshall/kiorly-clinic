import { Module } from "@nestjs/common";
import { InvoiceDocumentController } from "./g01-s15a-invoice-document.controller";
import { InvoiceDocumentService } from "./g01-s15a-invoice-document.service";
import { InvoiceTermsController } from "./g01-w432-invoice-terms.controller";
import { InvoiceTermsService } from "./g01-w432-invoice-terms.service";
import { InvoicesController } from "./invoices.controller";
import { InvoicesService } from "./invoices.service";
import { InvoiceStatementService } from "./invoice-statement.service";

@Module({
  controllers: [InvoicesController, InvoiceDocumentController, InvoiceTermsController],
  providers: [InvoicesService, InvoiceStatementService, InvoiceDocumentService, InvoiceTermsService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
