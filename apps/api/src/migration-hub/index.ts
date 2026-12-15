/**
 * TEMPORARY_FACADE (ADR-211) — Clinic Nest Migration Hub exports.
 * Canonical durable service: mshall/kiorly-migration-hub (`migration.hub.enabled`).
 */
export {
  MIGRATION_HUB_FLAG,
  MIGRATION_HUB_PLATFORM_FLAG,
  MH_DURABLE_OWNER_REPO,
  MH_FACADE_ROLE,
  MH_STAGES,
  MH_JOB_LINK_KINDS,
} from "./migration-hub.constants";
export { stampFacadeOwnership, readFacadeOwnership } from "./facade-ownership.core";
export { MigrationHubModule } from "./migration-hub.module";
export { MigrationHubService } from "./migration-hub.service";
