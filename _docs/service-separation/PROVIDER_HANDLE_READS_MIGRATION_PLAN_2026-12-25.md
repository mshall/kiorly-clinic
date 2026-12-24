# Provider handle reads of Marketplace-owned tables: inventory, R7 guard and migration plan to zero (W288)

Status: **analysis, additive tooling and plan. Not a verdict, not a gate, not a claim.** Evidence labels: MEASURED (provider-services main `8390d93`, read by W288 on 24 Dec 2026 clock), CODE-READ, FIXTURE_TESTED (guard tests), UNVERIFIED. Public repo: counts, module directories and table family names only; line-level detail is in the private findings folder (`w288-provider-handle-reads-2026-12-25.md`). No business code, deploy, TEST contact, gate or ledger was touched.

## 1. Finding, restated and corrected

Provider modules in `kiorly-provider-services` reach tables that `@kiorly/platform` `model-databases.json` assigns to MARKETPLACE through two injected handle families: `MARKETPLACE_OWNED_READS` (read-only views) and `MARKETPLACE_OWNED_ACCESS` (read and write accessors, optional caller transaction). The R1-R6 scanner judges modules and imports, and `scripts/data-ownership-check.mjs` sees only `prisma|tx|db|client.<model>.<write>(`, so neither sees this. It is the successor of the historic Lab/records, Lab/SharedRecord and Dental/Review findings and matches audit row D09 (AH-C2.c).

Correction to the earlier count (W266 said "27 production files"): MEASURED today, **23 production files** carry a handle site (24 with the exempt bridge module that binds the 503 stand-ins). The 27 was a sum of handle-name file matches that I could not reproduce at `8390d93`. DeepSeek's D09 note (5 reads of one vault table) is a correct subset; the full set is below.

| Metric (MEASURED, `8390d93`) | Value |
|---|---|
| Sites counted by the R7 guard | **76** in **23** files |
| Table calls | **50** = 42 reads + 8 writes |
| Handle escapes (handle passed on) | 4 |
| DI token injections of the two tokens | 22 |
| Distinct Marketplace-owned tables reached | 15 |
| Writes | 8, all on one table family (vertical booking state) plus one telemetry insert |

## 2. Inventory by owner table (public: table family, module directory, counts)

| Wave | Table family (owner MARKETPLACE) | Calls (R/W) | Files | Provider modules | Replacement kind | Contract |
|---|---|---|---|---|---|---|
| W1 | growth slug, growth config version | 3 R | 3 | `widget` | event/snapshot (slug), versioned API (widget policy) | `growth.slug-projection.v1`, `growth.widget-policy.v1` |
| W2 | review | 2 R | 2 | `professional`, `provider-site-dental` | versioned API (public summary) | `reviews.public-summary.v1` |
| W3 | analytics event | 5 R, 1 W | 2 | `booking`, `catalog` | signed outbox event (write) + owner summary (read) | `analytics.event.v1`, `analytics.funnel-summary.v1` |
| W4 | surgical actor scope, travel agency, agency member, agreement, surgical case, procedure, quotation, dispute | 18 R | 7 | `professional`, `provider-registry` | versioned API, fail closed to empty | `professional.workspace-scopes.v1`, `professional.workspace-cases.v1` |
| W5 | shared record (vault metadata), record share consent | 6 R | 4 | `lab`, `provider-site-clinic`, `provider-site-lab` | versioned API, signed port, metadata only | `records.metadata.v1`, `consent.revoked-scope.v1` |
| W6 | vertical booking | 8 R (one grouped read in onboarding KPIs), 7 W | 3 | `verticals`, `onboarding-kpis` | **ownership move to PROVIDER** | additive data-split reassign + backfill |

W6 note: `ZONE_READ_OWNER` in backend-components already names vertical booking as PROVIDER while the ledger says MARKETPLACE (audit D11 "by design"); the provider vertical port is its only writer. This is the same shape as F-01 (partner registry), which moved to PROVIDER additively. Surgical and travel tables (W4) belong to a surgical product that is outside the active programme track, so the target there is the read contract with a fail-closed empty answer, not a move.

## 3. Migration plan to zero (ordered by risk, lowest first)

Rule for every wave: the replacement is built **first and additively** (contract, owner implementation behind a flag that is ON by default once gates pass, fixture tests including the Marketplace-denied case), then the provider file switches, then the baseline is lowered with `node scripts/handle-reads-guard.mjs --update-baseline` in the same PR (the guard fails on a stale or shrinkable row, so the count cannot stay high by accident). No request or schema is removed in the same release (expand, then contract).

| Step | Wave | Risk | Contents | Owner | Depends on | Done when |
|---|---|---|---|---|---|---|
| 0 | all | none | R7 guard + contract table (provider-services PR 129, this PR) | W288 | exact-head green | baseline 76 cannot rise |
| 1 | W1 | lowest: config and slug reads, no clinical data | contracts `growth.slug-projection.v1`, `growth.widget-policy.v1` into the contracts package and the owner exposure catalogue (additive); then convert 3 widget files | contract pieces: W288 follow-up or coordinator-assigned contract lane; provider files: **DeepSeek** | contract package pin | 3 table calls and 3 tokens gone, baseline 76 to 70 |
| 2 | W2 | low: public data, read only | `reviews.public-summary.v1` (public fields only, no patient identifiers); the dental site path and the professional profile switch; site publisher consumes the same shape | DeepSeek (files), contracts lane | step 1 pattern | review reads 0 |
| 3 | W3 | low-medium: telemetry, funnel numbers shown to staff | `analytics.event.v1` best-effort signed outbox event; `analytics.funnel-summary.v1` owner summary with market filter | DeepSeek | outbox port | analytics sites 0 |
| 4 | W4 | medium: authorisation inputs, many sites | `professional.workspace-scopes.v1` and `professional.workspace-cases.v1`; every read fails closed (empty scope); D12 behaviour kept | DeepSeek, review by security lane | steps 1-3 pattern | 8 tables, 18 calls gone |
| 5 | W5 | high: clinical and privacy | `records.metadata.v1` (describe, labReports, releasedDocuments, resolveLabResult) per the D09 classification; `consent.revoked-scope.v1` must block sharing when the owner is unavailable | DeepSeek (code), Claude design + **human clinical review before change** (G-07, G-08) | records owner read port; clinical review | shared record and consent sites 0 |
| 6 | W6 | highest: writes, booking state, data move | ownership move of vertical booking to PROVIDER: model-databases and data-split reassign, idempotent backfill script, provider code reads and writes locally, Marketplace readers (if any) via a provider-owned read | DeepSeek (AH-C2 lane), coordinator for the TEST window | AH-C2 three-database design review, TEST window, restore point | 15 sites gone |
| 7 | wiring | low | remove the two tokens, the 503 stand-ins and `deniedTables` (bridge register row expires 2027-01-31) | DeepSeek | steps 1-6 | baseline 0, guard and JSON files deleted |

Exit: baseline 0, then P2 can read the handle line as MET together with R1-R6 = 0; the closure document owner decides the verdict, not this file.

## 4. Contract shapes for the first wave (specification, UNBUILT)

Both ride the existing signed owner-read port (`owner-read-marketplace`, `SEPARATION_PORT_OWNER_READ_MARKETPLACE_REMOTE`), which today carries raw delegate calls (table names and Prisma arguments on the wire). The replacement narrows them to named, versioned methods; unavailable owner means the typed 503 and the provider's existing degraded answer.

1. `growth.slug-projection.v1` (event/snapshot)
   - Event `growth.slug.upserted.v1` `{ entityType: 'CLINIC' | 'DOCTOR', slug, entityId, version: int, occurredAt }` and `growth.slug.removed.v1` `{ entityType, slug, version }`; signed, idempotent by `(entityType, slug, version)`.
   - Provider keeps a provider-owned projection (additive migration), resolves `(entityType, slug) -> entityId` locally; snapshot endpoint `GET growth/slugs?after=<cursor>` for backfill and repair.
   - Consumers: `widget-registration.service`, `widget.controller` (2 reads).
2. `growth.widget-policy.v1` (versioned API)
   - `GET growth/widget-policy?entityType=&entityId=` returns `{ version: int, publishedAt, policy: <current policy document> }` or 404 when none is published. Read-only, repeatable, cacheable for 60 s.
   - Consumer: `widget-policy.service` (1 read); the existing in-process fallback stays the degraded answer.

## 5. R7 guard (what was built)

provider-services PR 129 (new files plus two CI steps, no business code): `scripts/handle-reads-guard.mjs`, `scripts/handle-reads-guard.test.mjs` (13 tests), `scripts/ratchet/handle-reads-baseline.json` (generated, 76 sites), `scripts/ratchet/handle-reads-contracts.json` (owner, replacement kind, contract id and wave per table; every baseline table needs a row), README section. Runs inside the existing `no-copies` job: no new job, no new required check name. Rules: new site, higher count, higher ceiling (also against the PR base), delegate without contract row, stale or shrinkable row, non-canonical baseline all fail; `--update-baseline` only removes or lowers; no allowlist, no suppression. Exempt: only the bridge module that binds the 503 stand-ins (governed by `bridge-register.mjs`).

Limits (honest): it is a regex scan of production source. It does not see a handle reached through an alias of an alias, raw SQL, or tables reached through the generic Prisma client by name (the latter is `data-ownership-check` for writes). It does not cover the Marketplace's reads of provider tables or shared package code; the same rule can be pointed at those with a second baseline. Not wired into the workspace `boundary-r1-r6.mjs` scanner (the provider CI job is where the baseline must live); mirroring it there as R7 is an open item for the boundary lane.

## 6. Open items and owners

| Item | Owner | Note |
|---|---|---|
| PR 129 | W288 | MERGED `9ba9e101` (exact head `98f33afe` green); the PR-base comparison is active from the next PR; main push CI result not read by W288 |
| Contract pieces for W1 (package types, owner exposure rows, owner implementation) | contracts lane (assign) | specification above; nothing built |
| Provider file conversions, steps 1-7 | DeepSeek | mailbox REQUEST sent with the first three files |
| Records owner read port (W5) | DeepSeek AH-C2.c with Marketplace records owner | blocked on clinical review |
| W6 ownership move | DeepSeek AH-C2 | needs design review and a TEST window |
| Mirror R7 in the workspace scanner | boundary lane (W211 convention) | optional, provider CI already enforces |
