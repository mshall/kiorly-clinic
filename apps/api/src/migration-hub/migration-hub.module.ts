/**
 * TEMPORARY_FACADE (ADR-211): keep wired in AppModule until Hub cutover.
 * Fail-closed: do not grow this module into a second durable orchestrator.
 */
import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { PrismaService } from "../prisma/prisma.service";
import { createMigrationHubJobClientFromEnv, MIGRATION_HUB_JOB_CLIENT } from "./hub-client/hub-job-client";
import { MIGRATION_HUB_JOB_REF_STORE } from "./hub-client/hub-job-ref.store";
import { PrismaHubJobRefStore } from "./hub-job-ref.prisma-store";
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
    // Q-332 durable mapping (approved additive MhHubJobRef table): the Clinic job id → Hub job id reference is stored
    // by PrismaHubJobRefStore. The Prisma implementation lives outside hub-client/ so that module stays Prisma-free;
    // PrismaModule is @Global(), so PrismaService is injectable here without importing it.
    {
      provide: MIGRATION_HUB_JOB_REF_STORE,
      useFactory: (prisma: PrismaService) => new PrismaHubJobRefStore(prisma),
      inject: [PrismaService],
    },
  ],
  exports: [MigrationHubService],
})
export class MigrationHubModule {}
