import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { OpsDepthController } from "./ops-depth.controller";
import { OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";

@Module({
  imports: [FeatureFlagsModule, AuditModule],
  controllers: [OpsDepthController],
  providers: [OpsDepthDailyCloseService],
  exports: [OpsDepthDailyCloseService],
})
export class OpsDepthModule {}