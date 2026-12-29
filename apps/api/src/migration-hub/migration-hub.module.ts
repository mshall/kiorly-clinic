/**
 * TEMPORARY_FACADE (ADR-211): keep wired in AppModule until Hub cutover.
 * Fail-closed: do not grow this module into a second durable orchestrator.
 */
import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { createMigrationHubJobClientFromEnv, MIGRATION_HUB_JOB_CLIENT } from "./hub-client/hub-job-client";
import { MIGRATION_HUB_JOB_REF_STORE } from "./hub-client/hub-job-ref.store";
import { MigrationHubController } from "./migration-hub.controller";
import { MigrationHubService } from "./migration-hub.service";

@Module({
  imports: [FeatureFlagsModule],
  controllers: [MigrationHubController],
  providers: [
    MigrationHubService,
    // Hub handover step 2 (migration.hub.delegate): null unless the deploy injects the Hub URL, service token and
    // residency cell. Config is env-only; no secret is committed. Missing config ⇒ flag ON fails closed (503).
    { provide: MIGRATION_HUB_JOB_CLIENT, useFactory: () => createMigrationHubJobClientFromEnv() },
    // Q-332 fixture-only slice: the durable Clinic→Hub job reference needs an additive schema decision (MhJobLink has a
    // required FK to MhMigrationJob, which a delegated create must not write). Until that schema is approved this stays
    // null ⇒ flag ON fails closed with MIGRATION_HUB_JOB_REF_STORE_NOT_CONFIGURED; tests inject InMemoryHubJobRefStore.
    { provide: MIGRATION_HUB_JOB_REF_STORE, useValue: null },
  ],
  exports: [MigrationHubService],
})
export class MigrationHubModule {}
