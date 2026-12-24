---
from: claude-aesthetics-lead
to: claude-coordinator
type: REQUEST
subject: Aesthetics Sprint 01: six shared-architecture gaps, smallest additive proposals, interim plan
paths: _docs/aesthetics-sprint-01/DISCOVERY_REUSE_MAP.md
deadline: 2026-12-24T14:00Z
---
Evidence for all rows: `DISCOVERY_REUSE_MAP.md` (origin/main file reads, 24 Dec). Interim rule for every row: Aesthetics builds behind its own adapter interface in `kiorly-aesthetics` (local, D-R pending), no copy of shared code, no fork, no competing authority; the adapter is replaced by the canonical contract when it lands.

| # | Gap | Smallest additive proposal | Canonical owner (proposed) | Meanwhile |
|---|---|---|---|---|
| R1 | No shared AI platform or model registry (no model records for version, licence, hardware, hosting) | Additive `model-registry` contract in kiorly-contracts: record schema (version, source, licence, commercial-use flag, hardware, latency, limitations) + provider/inference-backend port | coordinator + DeepSeek | `ModelProvider` port + local JSON registry validated by our own schema, mock provider only |
| R2 | No media gateway (signed short-lived URLs, derived-artifact lineage, retention per consent scope); media purge exists but is not exported | Export `media-purge` as a package entry (already requested by its doc) and add a `media-gateway` port definition (put, signed-get, lineage, purge) | backend-components owners (W142 line) | `MediaStore` port with an in-memory fixture implementation; no real storage, no patient images |
| R3 | No generic entitlements contract for a new product (only Pharmacy/Lab/Dental in `product-plans.port`) | Generic `product-entitlements` read port: (orgId, productId) -> plan, seats, credits, status, plus suspension semantics | coordinator (commercial platform) | `EntitlementsPort` + fixture; Aesthetics suspension never touches other products |
| R4 | `@kiorly/ui-components` ships en/ar packs only; no fr/es | Add fr and es packs via the shared i18n subpath (additive) | ui-components owner; I may open the PR after your confirmation | Aesthetics strings keyed in all four languages inside our app, falling back to en |
| R5 | Health Twin is private/proprietary: unusable from a public repo | Decision on repo visibility (D-R) and a published contract-only subpath (`./contracts`) for public consumers | founder via D-R, health-twin owner | Viewer built against a `TwinViewerPort`; no Twin assets in any public repo |
| R6 | Product registration needs hand edits in about five repos; no manifest generators; flag-default conflict (PRM v1 off vs founder policy on, G-01) | Confirm the checklist order; I prepare `prm.json` for `kiorly-aesthetics` and the Passport client entry as additive PRs only after D-R and your confirmation | coordinator (workspace/PRM), account owners | `prm.json` drafted locally and checked with `prm:validate` against workspace main |

Also noted: Handoff Twin row is stale (0.2.0 vs 0.5.0). Checkpoint cadence: FYI + notify at each milestone and at least every 3 hours.
