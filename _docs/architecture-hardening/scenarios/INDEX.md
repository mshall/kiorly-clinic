# Acceptance scenarios 01 to 20: index (AH-V13)

Source: Addendum 01 section 24 and `audits/AH-F1.md` (failure-isolation experiments A to L; scenario 14 maps to F1-J, scenario 20 to F1-K). 23 Dec 2026. Evidence labels: CODE-READ, UNVERIFIED, SIMULATED. Nothing here was executed; these are specs. Fill `EVIDENCE_TEMPLATE.md` per run.

| # | Scenario | Runs in | Today | Blocker |
|---|---|---|---|---|
| 01 | [Docs-only PR runs no application build or full integration](01-docs-only-pr-runs-no-application-build-or-full-i.md) | CI of Clinic | RUN TODAY (Clinic) | Clinic: none. Docs-only target 30 s needs the V3 classifier in marketplace/provider (not yet in all ... |
| 02 | [Translation-only change runs only translation and rendering validation](02-translation-only-change-runs-only-translation-an.md) | Clinic and `kiorly-ui-components` CI | PARTIAL | Needs the change-intelligence category `translation` (AH-V3 / AH-E1); today a locale JSON change is ... |
| 03 | [Isolated UI style change rebuilds no unrelated backend](03-isolated-ui-style-change-rebuilds-no-unrelated-b.md) | Clinic CI | PARTIAL | Needs the split of `code` into web/api/backend outputs in the `changes` action (V3) |
| 04 | [Clinic-only change rebuilds no Marketplace, Pharmacy or Lab](04-clinic-only-change-rebuilds-no-marketplace-pharm.md) | Cross-repo: GitHub Actions run lists of the 4 repos | RUN TODAY (observational) | None for Clinic; shared-library triggers are scenario 05 |
| 05 | [Shared messaging package change validates affected consumers without unrelated releases](05-shared-messaging-package-change-validates-affect.md) | `kiorly-backend-components` CI | BLOCKED | Needs AH-D1 (`@kiorly/platform` modularization) and AH-D2 (compat gate still uses retired names so ... |
| 06 | [Breaking contract change is detected before consumers](06-breaking-contract-change-is-detected-before-cons.md) | Marketplace/provider contract checks | PARTIAL | W27 merge (coordinator, separation HOLD) and Decision 12 phase B contracts job |
| 07 | [22 Dec payment-route failure is reliably detected by the right layers](07-22-dec-payment-route-failure-is-reliably-detecte.md) | Marketplace CI | BLOCKED | W28 and W27 PRs held until separation HOLD lifts; DEFECT-24 (W26) changes the pay modules. Layers: ... |
| 08 | [Unknown impact runs full verification](08-unknown-impact-runs-full-verification.md) | Clinic `changes` job and `ci-required` | PARTIAL | Classifier categories incl. `unknown` (AH-V3/E1) |
| 09 | [Repeated pushes: superseded work avoided, latest candidate fully verified](09-repeated-pushes-superseded-work-avoided-latest-c.md) | Clinic `ci-test.yml` | RUN TODAY | None; deploy and release workflows must be excluded from cancellation (verify separately) |
| 10 | [Concurrent agents without blocking, claim collisions or runaway CI](10-concurrent-agents-without-blocking-claim-collisi.md) | Clinic claims table + mailbox | BLOCKED for the full pass | W25 (coordination upgrade, open PR) and a safe way to simulate agents. Real 20-agent load is a ... |
| 11 | [Cache unavailable: reliable cold path](11-cache-unavailable-reliable-cold-path.md) | Clinic CI with caching disabled on a scratch branch | RUN TODAY | None; needs a scratch-branch edit that bypasses cache keys (never on main) |
| 12 | [Stale cache invalidated by input changes](12-stale-cache-invalidated-by-input-changes.md) | Clinic CI | PARTIAL | Read the cache key expressions in the shared setup action first |
| 13 | [Conflicting changes identified before unsafe merge](13-conflicting-changes-identified-before-unsafe-mer.md) | Clinic PR checks, merge-candidate validation | PARTIAL | Merge queue or equivalent (plan limits, AH-V7); Option E not relevant |
| 14 | [Shared package unavailable: deployed apps keep running, artifact recovery works](14-shared-package-unavailable-deployed-apps-keep-ru.md) | TEST host | RUNTIME HALF can run today | Provider build fetches pinned libs at build time (AH-F1 J); artifact mirror or vendored tarballs ... |
| 15 | [Runner saturation: predictable queueing, prioritization, recovery](15-runner-saturation-predictable-queueing-prioritiz.md) | GitHub Actions org/account limits | SIMULATION ONLY today | No controlled-load mechanism that avoids needless external traffic; free-plan concurrency is a ... |
| 16 | [Missing mandatory shard fails the aggregate](16-missing-mandatory-shard-fails-the-aggregate.md) | Clinic `ci-required-aggregate.mjs` | PARTIAL | W20 (Clinic CI test sharding, open) |
| 17 | [Injected slowdown is detected and reported](17-injected-slowdown-is-detected-and-reported.md) | Daily review job | BLOCKED | AH-V9 budgets and regression alerting are NOT STARTED; the daily report extension (V12) is in ... |
| 18 | [Disposable synthetic product added without ecosystem-wide verification](18-disposable-synthetic-product-added-without-ecosy.md) | Workspace CI template | BLOCKED | G1 proof is sequential (needs W24 design, then implementation). Do not create a GitHub repo without ... |
| 19 | [DB change triggers migration and integration validation regardless of path class](19-db-change-triggers-migration-and-integration-val.md) | Clinic CI | PARTIAL | Classifier category `database` (V3) so the DB rule cannot be defeated by path class |
| 20 | [Verified immutable release candidate promoted without rebuild and can be rolled back](20-verified-immutable-release-candidate-promoted-wi.md) | TEST release path | BLOCKED | Needs AH-V4/D3 artifact strategy (digest-pinned promotion) and the TEST redeploy lock (F1 K ... |

## Summary
- Run today: 01, 04, 09, 11 (CI, synthetic draft PRs) and the runtime half of 14.
- Partial: 02, 03, 06, 08, 12, 13, 16, 19.
- Blocked: 05, 07, 10 (full pass), 15 (simulation only), 17, 18, 20.
- Rules: one scratch PR per run, claim paths first, close and delete branches, never merge, never touch TEST except the read-only parts of 14 and 20 under the F1 lock protocol, do not use the old brand word, label simulations SIMULATED.
- Update 23 Dec 1030Z (coordinator): separated services, one shared TEST DB, runner pool max 2 heavy runs, no rerun of main runs, mailbox notify with `--via-bot`; see per-scenario Update lines.
