import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { OpsDepthController } from "./ops-depth.controller";
import { OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";
import { OpsDepthTerminalDispatchService } from "./ops-depth-terminal-dispatch.service";
import { OpsDepthLaunchFixturesService } from "./ops-depth-launch-fixtures.service";
import { OpsDepthMigrationService } from "./ops-depth-migration.service";
import { OpsDepthRecoveryService } from "./ops-depth-recovery.service";
import { OpsDepthReferralService } from "./ops-depth-referral.service";

@Module({
  imports: [FeatureFlagsModule, AuditModule],
  controllers: [OpsDepthController],
  providers: [
    OpsDepthDailyCloseService,
    OpsDepthMigrationService,
    OpsDepthRecoveryService,
    OpsDepthReferralService,
    OpsDepthLaunchFixturesService,
    OpsDepthTerminalDispatchService,
  ],
  exports: [
    OpsDepthDailyCloseService,
    OpsDepthMigrationService,
    OpsDepthRecoveryService,
    OpsDepthReferralService,
    OpsDepthLaunchFixturesService,
  ],
})
export class OpsDepthModule {}
