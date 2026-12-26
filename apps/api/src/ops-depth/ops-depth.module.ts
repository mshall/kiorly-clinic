import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { OpsDepthController } from "./ops-depth.controller";
import { OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";
import { OpsDepthPeriodAdjustmentService } from "./ops-depth-period-adjustment.service";
import { OpsDepthTerminalDispatchService } from "./ops-depth-terminal-dispatch.service";
import { OpsDepthLaunchFixturesService } from "./ops-depth-launch-fixtures.service";
import { OpsDepthMigrationService } from "./ops-depth-migration.service";
import { OpsDepthRecoveryService } from "./ops-depth-recovery.service";
import { OpsDepthReferralService } from "./ops-depth-referral.service";
import { AccountingPeriodService } from "../platform/adapters/accounting-period/accounting-period.service";
import { CountryAccountingPolicyService } from "../platform/adapters/accounting-period/country-accounting-policy.service";

@Module({
  imports: [FeatureFlagsModule, AuditModule],
  controllers: [OpsDepthController],
  providers: [
    OpsDepthDailyCloseService,
    OpsDepthMigrationService,
    OpsDepthRecoveryService,
    OpsDepthReferralService,
    OpsDepthLaunchFixturesService,
    OpsDepthPeriodAdjustmentService,
    OpsDepthTerminalDispatchService,
    AccountingPeriodService,
    CountryAccountingPolicyService,
  ],
  exports: [
    OpsDepthDailyCloseService,
    OpsDepthMigrationService,
    OpsDepthRecoveryService,
    OpsDepthReferralService,
    OpsDepthLaunchFixturesService,
    OpsDepthPeriodAdjustmentService,
    OpsDepthTerminalDispatchService,
    AccountingPeriodService,
    CountryAccountingPolicyService,
  ],
})
export class OpsDepthModule {}
