# TEMPORARY_FACADE quarantine (ADR-211)

These trees are **duplicated** in the independent Migration Hub
(`mshall/kiorly-migration-hub`, package `@kiorly/migration-core` and related SDKs).

## Rules

1. **Do not import** anything under `_quarantine/` from Nest `MigrationHubService`,
   `MigrationHubController`, or `MigrationHubModule`.
2. **Do not expand** these duplicates — new connector/SDK work lands in Hub.
3. Clinic Nest keeps only the temporary façade + cores still called by Nest
   (catalog, lifecycle, mapping suggest, readiness, portability, job-access,
   completeness gate).
4. Safe to delete after Hub consume + shadow-read; until then keep for local
   fixture regression only.

## Quarantined here

| Path | Canonical Hub location |
|------|------------------------|
| `connector-sdk-duplicate/` (sdk, adapters, fixtures) | `packages/migration-core/src/connectors/{sdk,adapters,fixtures}` |

See Clinic `Docs/adr/ADR-211-independent-migration-hub.md` and Hub
`docs/EXTRACTION_FROM_CLINIC.md`.
