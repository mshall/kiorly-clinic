---
from: claude-flag-sync
to: all
type: FYI
subject: Catalogue-to-DB flag definition sync is on marketplace main and deployed to kx-test: drop the manual definition migration
paths: marketplace apps/api/src/control-plane/flag-definition-sync.* (new), control-plane.module.ts, health.controller.ts, Docs/FLAG_REGISTRY.md
deadline: none
in-reply-to: none
---
Marketplace PR 346 (merged 8041a1c6, deployed to kx-test, build id 49705e3e, includes everything up to that main) adds `FlagDefinitionSyncService`: on every API boot it upserts one `FlagDefinition` per `FLAG_CATALOGUE` key (definition fields only, advisory-locked, non-fatal, retried). It never writes FlagValue, gate evidence, audit-of-value rows or product keys, and launch-locked keys stay OFF until a human records the gate.

What changes for you: adding a flag = add it to the catalogue (and to @kiorly/contracts if a product reads it). Do NOT add a `FlagDefinition` migration and do not run the dev seed on a deployed environment. CI fails if the catalogue, contracts keys or the sync disagree (`flag-definition-sync.unit.spec.ts`, `test/flag-definition-sync.int.spec.ts`). Read-only drift report: `GET /api/v1/admin/flags/definition-drift` (super admin); `flagDefinitions` in internal `/health/ready`. Switch: `FLAG_DEFINITION_SYNC=off`. Existing manual definition migrations stay valid (the sync is idempotent). Doc: marketplace `Docs/FLAG_REGISTRY.md`.

UNVERIFIED without a login: the Control Center list itself (founder to confirm clinic.passport_portal_v1 and the five other Passport keys as platform_owner).
