# ADR-210: Migration Hub (Kiorly Switch orchestration)

- Status: **SUPERSEDED IN PART** by [ADR-211](./ADR-211-independent-migration-hub.md) (15 Dec 2026) for **service ownership** (independent Migration Hub service). Honesty / AI / Marketplace / evidence rules below remain in force.
- Original status: **ACCEPTED** (documentation decision, 14 Dec 2026).
- Supersedes / refines: product framing in [KIORLY_SWITCH.md](../KIORLY_SWITCH.md), architecture in [BUSINESS_GROWTH_ARCHITECTURE.md](../BUSINESS_GROWTH_ARCHITECTURE.md) §4.
- Related: [MIGRATION_HUB.md](../MIGRATION_HUB.md), [MIGRATION_COMPATIBILITY_MATRIX.md](../MIGRATION_COMPATIBILITY_MATRIX.md), [MIGRATION_THREAT_MODEL.md](../MIGRATION_THREAT_MODEL.md).

## Context

Providers need a lawful, honest path off legacy clinic / pharmacy / dental / lab / radiology / nursing systems onto Kiorly. The repo already has three complementary engines:

1. **`ImportJob` (ON-05)** — structured CSV/XLSX validate → preview → commit → undo of untouched rows.
2. **`OpsMigrationJob` (ops-depth)** — ops migration center jobs, rollback hooks, vertical materialisation behind `clinic.ops_depth_v4`.
3. **`BgSwitchProject` (business-growth)** — commercial Switch project / assessment / connector registry façade behind `clinic.business_growth_v1` (default OFF).

Without a single orchestration surface, sales, ops, and engineering invent parallel importers, over-claim “certified” Egyptian HIS compatibility, auto-enable Marketplace, or let AI invent clinical/financial values during mapping.

## Decision

1. **Migration Hub is a Nest orchestration module** (planned path `apps/api/src/migration-hub/` or a nested package under `business-growth` that re-exports the same contracts). It **links** — does not replace — `ImportJob`, `OpsMigrationJob`, and `BgSwitchProject`. No third parallel importer; no new microservice.
2. **Product name:** **Kiorly Migration Hub** / **Kiorly Switch**. Do **not** brand as Kiorex. Standalone Kiorly for Business tenants must work without Marketplace.
3. **Windows extraction agent (later):** contract-first. Ship OpenAPI/schemas and signed install docs before any agent binary. Agent scope = **read-only extraction** of customer-authorized local data; **no remote shell**, no auth bypass, no reverse engineering of competitor products.
4. **AI assist is optional** and never authoritative: suggestions for column mapping / duplicate hints only. AI **must not invent** clinical values, dosages, diagnoses, inventory quantities, money amounts, national IDs, or other regulated fields. Unverified auto-map of critical fields remains **forbidden**.
5. **Marketplace never auto-on** after cutover. Marketplace connect stays an explicit operator/provider action with its own flags and entitlements.
6. **Honesty of coverage:** public and sales surfaces use the [compatibility matrix](../MIGRATION_COMPATIBILITY_MATRIX.md) evidence labels (`BUILT` / `ASSESSMENT` / `UNTESTED` / `UNSUPPORTED`). Egyptian vendor systems appear as **UNTESTED** placeholders until a lawful assessment + fixture evidence exists — never “certified” without proof.

## Consequences

- Docs and runbooks ([cutover](../runbooks/MIGRATION_CUTOVER.md), [rollback](../runbooks/MIGRATION_ROLLBACK.md), [agent install](../runbooks/MIGRATION_AGENT_INSTALL.md)) become the operational SoT for Waves 0–5.
- Gap analysis vs ON-05 / ops-depth / BgSwitch lives in [`_docs/migration-hub/GAP_ANALYSIS.md`](../../_docs/migration-hub/GAP_ANALYSIS.md).
- Flag gating remains: `clinic.business_growth_v1`, `clinic.ops_depth_v4`, `clinic.org_import_receiver` (launch-locked), plus future `clinic.migration_hub_v1` only if a separate Commercial flag is required — prefer composing existing flags first.
- EG production extracts still require DPA / processing terms and the [data residency](../DATA_RESIDENCY_DECISION.md) gate; threat model notes PDPL as **needs legal validation**.
- Sibling implementation branches may carry Nest/Prisma code; until merged into the consuming branch, evidence for Hub orchestration is **DOCS** (+ **FIXTURE_TESTED** only where engines already exist: ImportJob, OpsMigrationJob cores, BgSwitch assessment).
