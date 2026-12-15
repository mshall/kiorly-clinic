# Connector SDK moved (ADR-211)

The Nest-unused connector SDK / file adapters / fixtures previously living under
`connectors/sdk`, `connectors/adapters`, and `connectors/fixtures` were moved to:

`apps/api/src/migration-hub/_quarantine/connector-sdk-duplicate/`

Canonical ownership: **`mshall/kiorly-migration-hub`**.

This directory retains **`connector-catalog.core.ts`** only — still used by the
Clinic Nest temporary façade for catalog reads. Do not re-add SDK implementations here.
