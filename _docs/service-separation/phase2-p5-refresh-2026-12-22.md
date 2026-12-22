# Phase 2 P5 row 1 refresh — X1/X3/X5 at the current heads (2026-12-22)

> **Status:** COMPLETE (read-only analysis; no fix PRs) — **Scope:** marketplace PR #465 head `b409e0c2` + provider main `addcd9c` — **As of:** 2026-12-22T16:10Z

**One-line result:** the X1/X3/X5 recompute fell from **1959** (21 Dec report: X1 31 / X3 1036 / X5 892, at marketplace 47c38c44 + provider 9d8d8451) to **4** at the current heads — **X1 1 + X5 3** (X3 0). **All 55 outside-provider-dir rows vanished (0 remain).** The 4 residuals are NOT among the 55: one X1 (`kiorly` in neither repo) and three X5 (`partnerIntakeNonce`).

## 1. Heads verified (2026-12-22 ~16:05–16:10Z)

| Repo | Ref | SHA |
|---|---|---|
| mshall/kiorly-marketplace | PR #465 head (`agent/psvc-stage4-delete`) | `b409e0c2ce3bba556fa80a5e17a062d8e1af5a99` |
| mshall/kiorly-provider-services | `main` | `addcd9cbf6ebf03da33d23e04b2dba11c6f2c9e7` |
| kiorly-workspace | `main` (manifest incl. #479) | `f73f4806` |

Scanner: `scripts/provider-extraction/cross-repo-check.mjs` (workspace main) with `scripts/provider-extraction/new-repo/extraction-manifest.json` (providerModules **36** — includes the 5 provider-site dirs added by #479). Worktrees: `/Users/.../_worktrees/kiorly-marketplace/deepseek-q2a-mkt` (b409e0c2), `/Users/.../_worktrees/kiorly-provider-services/deepseek-q2a-prov` (addcd9c).

Command: `node scripts/provider-extraction/cross-repo-check.mjs --marketplace <mkt> --provider <prov> --manifest <manifest> --limit 5000`.

## 2. Denominators

| Measure | Value |
|---|---|
| scan | marketplaceFiles **1087**, providerFiles **457**, providerOwnedFilesJudged **443** |
| violations | **4** = X1 **1**, X3 **0**, X5 **3** |
| manifest | providerModules 36, marketplaceModules 39, sharedModules 43, providerTables 97, marketplaceTables 301, bridgeDirs 19, bridgeTables 0, floor marketplaceFiles 857 / providerFiles 335 |
| ownership registry coverage (`apps/api/boundaries/ownership-registry.json`) | dirsTotal **89**, moduleRoots **102**, moduleRootsOwned 102, filesScanned **1597**, modelsMapped **590**, crossZoneBridges 0 |
| classification `apps/api/src` dirs | 59 = MARKETPLACE 41 + SHARED 18; **UNCLASSIFIED 0** |
| old report (21 Dec, for delta) | violations 1959 = X1 31 / X3 1036 / X5 892; scan 1533 / 464 / 391 |

## 3. The 4 current violations (verbatim)

1. `X1 provider module kiorly exists in NEITHER repo (lost source, would read as zero violations)`
2. `X5 apps/api/src/partner-onboarding/partner-onboarding.service.ts touches marketplace-owned table partnerIntakeNonce`
3. `X5 apps/api/src/partner-onboarding/partner-onboarding.service.ts touches marketplace-owned table partnerIntakeNonce`
4. `X5 apps/api/src/partner-onboarding/partner-onboarding.service.ts touches marketplace-owned table partnerIntakeNonce`

## 4. Delta vs the 55-row split (phase2-55-split-2026-12-21.md §4)

- Reference set parsed from the §4 table: **55 rows** (X3 47, X5 8; class J 30, F 2, H 23; all `vanishes_or_moves_with_stage4`).
- Rows that **remain** at the current heads: **0 / 55** (no reference path appears in the new scan output).
- Rows that **vanished**: **55 / 55**.
- The 4 current violations are **not** in the 55 (new / residual, outside that set).

## 5. Disposition (read-only notes; no change made)

- **X1 `kiorly`** — origin found: the module was renamed to **kiorly-link** and moved into the shared package (`kiorly-backend-components` commit `2bf7432`, `src/kiorly-link/…`); marketplace imports `@kiorly/platform/kiorly-link/kiorly-public`. The manifest's providerModules still lists `kiorly` → this X1. Proposal to drop `kiorly` from providerModules sent to the coordinator (needs OK); not changed here.
- **3× X5 `partnerIntakeNonce`** — provider-side residual after the split; file:line refs sent to ab6e41e2 (provider `e7d9bfb`: `apps/api/src/partner-onboarding/partner-onboarding.service.ts` :98, :204, :205).

Machine-readable companion: `phase2-p5-refresh-2026-12-22.json`.
