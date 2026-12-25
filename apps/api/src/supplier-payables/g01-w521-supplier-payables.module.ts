import { Module } from "@nestjs/common";
import { SupplierPayablesController } from "./g01-w521-supplier-payables.controller";
import { SupplierPayablesService } from "./g01-w521-supplier-payables.service";

@Module({
  controllers: [SupplierPayablesController],
  providers: [SupplierPayablesService],
  exports: [SupplierPayablesService],
})
export class SupplierPayablesModule {}
