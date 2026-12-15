/**
 * TEMPORARY_FACADE (ADR-211): keep wired in AppModule until Hub cutover.
 * Fail-closed: do not grow this module into a second durable orchestrator.
 */
import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { MigrationHubController } from "./migration-hub.controller";
import { MigrationHubService } from "./migration-hub.service";

@Module({
  imports: [FeatureFlagsModule],
  controllers: [MigrationHubController],
  providers: [MigrationHubService],
  exports: [MigrationHubService],
})
export class MigrationHubModule {}
