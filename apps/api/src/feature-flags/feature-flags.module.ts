import { Global, Module } from "@nestjs/common";
import { FeatureFlagsController } from "./feature-flags.controller";
import { FeatureFlagsService } from "./feature-flags.service";
import { FeatureGuard } from "./feature.guard";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";
import { KiorlyFlagWebhookController } from "./kiorly-flag-webhook.controller";

@Global()
@Module({
  controllers: [FeatureFlagsController, KiorlyFlagWebhookController],
  providers: [FeatureFlagsService, MarketplaceFlagSnapshotService, FeatureGuard],
  exports: [FeatureFlagsService, MarketplaceFlagSnapshotService, FeatureGuard],
})
export class FeatureFlagsModule {}
