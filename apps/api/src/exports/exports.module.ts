import { Module } from "@nestjs/common";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { ExportsController } from "./exports.controller";
import { ExportArtifactCleanupScheduler } from "./export-artifact-cleanup.scheduler";
import { ExportArtifactCleanupService } from "./export-artifact-cleanup.service";
import { TenantExportService } from "./tenant-export.service";

@Module({
  imports: [SubscriptionsModule],
  controllers: [ExportsController],
  providers: [TenantExportService, ExportArtifactCleanupService, ExportArtifactCleanupScheduler],
  exports: [TenantExportService, ExportArtifactCleanupService],
})
export class ExportsModule {}
