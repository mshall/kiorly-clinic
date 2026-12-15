# ADR-211: Independent Kiorly Migration Hub service

- Status: **ACCEPTED** (15 Dec 2026)
- **Clinic extraction progress:** **PARTIAL** (15 Dec 2026) — façade thinned; not cut over.
- **Supersedes** ADR-210 §Decision item 1 (Nest module inside Clinic / “no new microservice”) for **service ownership and deployment boundary only**.
- **Preserves** ADR-210 honesty / safety rules: AI non-authority, Marketplace never auto-on, evidence labels, read-only agent, no remote shell, DPA / residency gates.

## Why ADR-210 ownership is insufficient

Clinic-owned Hub couples cross-product migration to Clinic auth, roles, flags, Prisma, deploy, and failure domains. Pharmacy and future products cannot depend on Clinic as the mandatory host. Global country packs and execution providers must evolve independently.

## Decision

Migration Hub is an **independent shared platform service** (`mshall/kiorly-migration-hub`). Clinic retains a **temporary façade** (`apps/api/src/migration-hub/`) that soft-links `ImportJob` / `OpsMigrationJob` / `BgSwitchProject` until state transfer and UI cutover complete. Hub never writes Clinic operational patient tables; Clinic receivers own materialization.

Platform flags: `migration.hub.enabled` (canonical). `clinic.migration_hub_v1` is a temporary alias.

Canonical ADR text and architecture diagrams live in the Migration Hub repo and workspace handoff; this Clinic ADR records the supersession for Clinic readers.

## Clinic façade extraction notes (PARTIAL)

Honest progress in this repo (no production flag enable; no Mh* deletion):

| Done | Still open |
|------|------------|
| Nest entrypoints marked `TEMPORARY_FACADE`; fail-closed “do not expand” | State transfer + shadow-read of Mh* → Hub DB |
| Job `create` stamps `assessmentJson.platformOwnership` → durable owner Hub | Disable Clinic job creation after Hub API consumers switch |
| Unused connector SDK/adapters/fixtures quarantined under `_quarantine/` (Nest does not import) | Re-export or delete remaining pure-core duplicates after Hub package consume |
| Fitness tests in `architecture-ownership.node.test.ts` | UI routes → Hub URL (flag-gated redirects) |
| Docs (`MIGRATION_HUB.md`, this ADR) record PARTIAL | Retire Nest module from `AppModule` only after decommissioning conditions |

**Do not** delete Prisma `Mh*` models or live Nest wiring while pilots depend on soft-links.

## See also

- Migration Hub `docs/adr/ADR-211-independent-migration-hub.md`
- Migration Hub `docs/EXTRACTION_FROM_CLINIC.md`
- [MIGRATION_HUB.md](../MIGRATION_HUB.md)
- [ADR-210](./ADR-210-migration-hub.md) (historical; ownership superseded)
- [DATA_RESIDENCY_DECISION.md](../DATA_RESIDENCY_DECISION.md)
