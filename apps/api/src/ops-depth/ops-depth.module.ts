import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { OpsDepthController } from "./ops-depth.controller";
import { OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";
import { OpsDepthMigrationService } from "./ops-depth-migration.service";

@Module({
  imports: [FeatureFlagsModule, AuditModule],
  controllers: [OpsDepthController],
  providers: [OpsDepthDailyCloseService, OpsDepthMigrationService],
  exports: [OpsDepthDailyCloseService, OpsDepthMigrationService],
})
export class OpsDepthModule {}
