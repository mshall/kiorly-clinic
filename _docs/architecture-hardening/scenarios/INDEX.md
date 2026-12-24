# Acceptance scenarios 01 to 20: index (AH-V13)

Source: Addendum 01 section 24 and `audits/AH-F1.md` (failure-isolation experiments A to L; scenario 14 maps to F1-J, scenario 20 to F1-K). 23 Dec 2026. Evidence labels: CODE-READ, UNVERIFIED, SIMULATED. Nothing here was executed; these are specs. Fill `EVIDENCE_TEMPLATE.md` per run.

| # | Scenario | Runs in | Today | Blocker |
|---|---|---|---|---|
| 01 | [Docs-only PR runs no application build or full integration](01-docs-only-pr-runs-no-application-build-or-full-i.md) | CI of Clinic | RUN TODAY (Clinic) | Clinic: none. Docs-only target 30 s needs the V3 classifier in marketplace/provider (not yet in all ... |
| 02 | [Translation-only change runs only translation and rendering validation](02-translation-only-change-runs-only-translation-an.md) | Clinic and `kiorly-ui-components` CI | PARTIAL | Needs the change-intelligence category `translation` (AH-V3 / AH-E1); today a locale JSON change is ... |
| 03 | [Isolated UI style change rebuilds no unrelated backend](03-isolated-ui-style-change-rebuilds-no-unrelated-b.md) | Clinic CI | FAIL observed on PR #488 (existing run, not a controlled run) | PR #488 web-only ran every backend shard; needs the `code` split (V3). Owner lane W149 for marketplace path selection |
| 04 | [Clinic-only change rebuilds no Marketplace, Pharmacy or Lab](04-clinic-only-change-rebuilds-no-marketplace-pharm.md) | Cross-repo: GitHub Actions run lists of the 4 repos | RUN TODAY (observational) | None for Clinic; shared-library triggers are scenario 05 |
| 05 | [Shared messaging package change validates affected consumers without unrelated releases](05-shared-messaging-package-change-validates-affect.md) | `kiorly-backend-components` CI | BLOCKED | AH-D1 slice 1 (backend-components #112) and workspace #494 (compat gate fix) are MERGED (24 Dec / 23 Dec, verified `gh`). Still needs a consumer map and a messaging-only release test (D1 later slices) |
| 06 | [Breaking contract change is detected before consumers](06-breaking-contract-change-is-detected-before-cons.md) | Marketplace/provider contract checks | PARTIAL | W27 (marketplace #475) and the OpenAPI compat gate (#483) are MERGED; provider repo has no equivalent compat job; consumer-driven contracts are Decision 12 phase B |
| 07 | [22 Dec payment-route failure is reliably detected by the right layers](07-22-dec-payment-route-failure-is-reliably-detecte.md) | Marketplace CI | PARTIAL | W28 (marketplace #474) and W27 (#475) are MERGED; a scratch re-creation of the defect is NOT RUN; edge drift is outside every CI layer |
| 08 | [Unknown impact runs full verification](08-unknown-impact-runs-full-verification.md) | Clinic `changes` job and `ci-required` | PARTIAL | Classifier categories incl. `unknown` (AH-V3/E1) |
| 09 | [Repeated pushes: superseded work avoided, latest candidate fully verified](09-repeated-pushes-superseded-work-avoided-latest-c.md) | Clinic `ci-test.yml` | RUN TODAY | None; deploy and release workflows must be excluded from cancellation (verify separately) |
| 10 | [Concurrent agents without blocking, claim collisions or runaway CI](10-concurrent-agents-without-blocking-claim-collisi.md) | Clinic claims table + mailbox | BLOCKED for the full pass | W25 (coordination upgrade, open PR) and a safe way to simulate agents. Real 20-agent load is a ... |
| 11 | [Cache unavailable: reliable cold path](11-cache-unavailable-reliable-cold-path.md) | Clinic CI with caching disabled on a scratch branch | RUN TODAY | None; needs a scratch-branch edit that bypasses cache keys (never on main) |
| 12 | [Stale cache invalidated by input changes](12-stale-cache-invalidated-by-input-changes.md) | Clinic CI | PARTIAL | Cache keys read (CODE-READ). Stale-cache gap for workspace `package.json` edits is an INFERENCE; needs one scratch run (spec step 3) |
| 13 | [Conflicting changes identified before unsafe merge](13-conflicting-changes-identified-before-unsafe-mer.md) | Clinic PR checks, merge-candidate validation | PARTIAL | Merge queue or equivalent (plan limits, AH-V7); Option E not relevant |
| 14 | [Shared package unavailable: deployed apps keep running, artifact recovery works](14-shared-package-unavailable-deployed-apps-keep-ru.md) | TEST host | RUNTIME HALF can run today | Provider build fetches pinned libs at build time (AH-F1 J); artifact mirror or vendored tarballs ... |
| 15 | [Runner saturation: predictable queueing, prioritization, recovery](15-runner-saturation-predictable-queueing-prioritiz.md) | GitHub Actions org/account limits | SIMULATION ONLY today | No controlled-load mechanism that avoids needless external traffic; free-plan concurrency is a ... |
| 16 | [Missing mandatory shard fails the aggregate](16-missing-mandatory-shard-fails-the-aggregate.md) | Clinic `ci-required-aggregate.mjs` | PARTIAL | Sharding is on main (W20 done). Gap is an INFERENCE (a removed matrix leg may leave the aggregate green); needs one scratch run (spec step 2b) |
| 17 | [Injected slowdown is detected and reported](17-injected-slowdown-is-detected-and-reported.md) | Daily review job | PARTIAL | V9 checker and collector are on main (#453, #460); injection size corrected to at least 3 min; V12 daily report extension IN PROGRESS |
| 18 | [Disposable synthetic product added without ecosystem-wide verification](18-disposable-synthetic-product-added-without-ecosy.md) | Workspace CI template | BLOCKED | G-07 skeleton (workspace #548) and G-01/02/03/06/09/10 PRs are MERGED; about 22 of 25 touchpoints still need an edit in an existing repo (W96). No GitHub repo without the founder's OK |
| 19 | [DB change triggers migration and integration validation regardless of path class](19-db-change-triggers-migration-and-integration-val.md) | Clinic CI | PARTIAL | Classifier category `database` (V3) so the DB rule cannot be defeated by path class |
| 20 | [Verified immutable release candidate promoted without rebuild and can be rolled back](20-verified-immutable-release-candidate-promoted-wi.md) | TEST release path | BLOCKED | Needs AH-V4/D3 artifact strategy (digest-pinned promotion) and the TEST redeploy lock (F1 K ... |

## Summary
- Run today: 01, 04, 09, 11 (CI, synthetic draft PRs) and the runtime half of 14.
- Partial: 02, 03, 06, 08, 12, 13, 16, 19.
- Blocked: 05, 07, 10 (full pass), 15 (simulation only), 17, 18, 20.
- Rules: one scratch PR per run, claim paths first, close and delete branches, never merge, never touch TEST except the read-only parts of 14 and 20 under the F1 lock protocol, do not use the old brand word, label simulations SIMULATED.
- Update 23 Dec 1030Z (coordinator): separated services, one shared TEST DB, runner pool max 2 heavy runs, no rerun of main runs, mailbox notify with `--via-bot`; see per-scenario Update lines.


## Spec corrections and run readiness (24 Dec 2026, W156)

Sources: `evidence/01-10-2026-12-24-w129.md`, `evidence/{11..20}-2026-12-24-w132.md` (W132 PR #506 was still OPEN when this was written, so those files may not be on main yet), `_docs/agent-knowledge/w129.md`, `w132.md`. Blocker status below was read with `gh pr view` on 24 Dec 2026 (MEASURED). No scenario is PASS: a PASS needs a real controlled run with an evidence file.

| Blocker named earlier | Current state (verified) |
|---|---|
| marketplace #474 (W28) | MERGED 23 Dec |
| marketplace #475 (W27) | MERGED 23 Dec |
| marketplace #483 (OpenAPI compat) | MERGED 23 Dec |
| workspace #494 (compat gate fix) | MERGED 23 Dec |
| backend-components #112 (AH-D1 slice 1) | MERGED 24 Dec |
| workspace #548 (G-07 skeleton) | MERGED 24 Dec |
| Clinic CI sharding (W20) | on main (`scripts/ci/shard-tests.mjs`, 4 integration shards) |
| AH-V9 checker and collector | on main (clinic #453, #460 merged); V12 daily report IN PROGRESS |

**Findings (for owners; none is fixed here)**

| ID | Finding | Label | Owner lane |
|---|---|---|---|
| S-1 | Scenario 03 FAILED against the expected result: web-only PR #488 ran every backend shard (run 51424003098) | MEASURED | W149 for marketplace path selection; Clinic `code` split is AH-V3/E1 |
| S-2 | Clinic docs-only skip covers only `_docs/LLM_HANDOFF.md` and `_docs/agent-mailbox/`; every other doc runs the full suite and `static` always runs, so the 30 s target in scenario 01 is unreachable by design today | CODE-READ | Later CI agent (widening the regex is a CI change, not done here) |
| S-3 | Scenario 17 injection `sleep 90` is +6.9% of the 21.8 min baseline, below the 10% rule; spec corrected to at least 3 min on at least 6 runs | MEASURED (synthetic samples) | Spec fixed in scenario 17 |
| S-4 | Scenario 16: removing a matrix leg may leave the aggregate green | INFERENCE (CODE-READ), not confirmed | Controlled run, spec step 2b |
| S-5 | Scenario 12: a workspace `package.json` edit with no lock change may hit the `node_modules` cache and skip `npm ci` | INFERENCE (CODE-READ), not confirmed | Controlled run, spec step 3 |
| S-6 | `ci-budget-check.mjs` alert lines carry no run ids | MEASURED | V9 owner |

**Run readiness (which scenario can run as a controlled experiment)**

| Group | Scenarios | Condition |
|---|---|---|
| Controlled run possible now: Clinic CI scratch DRAFT PR, no TEST | 01, 03, 08, 09, 11, 12, 16, 17 | Free runner slot (max 2 heavy runs), claim paths, close PR and delete branch afterwards. 01, 03, 08 will mostly record known gaps (S-1, S-2) |
| Possible now, other repo scratch PR | 04 (cross-repo observation with a stated T0), 06 and 07 (marketplace scratch PR; at most 2 marketplace PR runs in flight) | Same scratch rules |
| Possible now, simulation or dry run only | 10 (claims and mailbox dry run), 13 (SIMULATED merge of two branches), 15 (model only, by decision) | Label SIMULATED, never operational proof |
| Blocked by missing capability, not by approval | 02 (no `translation` class), 05 (D1 consumer map), 18 (about 22 of 25 touchpoints, no repo without founder OK), 19 (no `database` class) | Capability lands first |
| Needs a founder-approved TEST window | 14 runtime half (read-only SSM session and TEST fault-window claim), 20 (deploy slot, founder authorisation, ECR digest read, TEST has one shared DB) | Approval, then the TEST redeploy lock protocol |

14 build half (local no-network Docker build) needs no TEST window but is a heavy local lane.
