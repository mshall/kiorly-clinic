# Marketplace selective CI (W149, AH-V11 recommendations 1 to 3, 25 Dec 2026)

**Status:** marketplace PR #509 (`w149/ci-selective`). BUILT, FIXTURE_TESTED (49 node tests green in the PR `changes` job on the real platform scan, MEASURED). Not deployed. No billing, runner, visibility or required-check change.
**Labels:** MEASURED = read from real runs or from replaying the real selection script; ESTIMATE = arithmetic on measured means; CODE-READ.

## What changed
| # | Rec (W128) | Change | Label |
|---|---|---|---|
| root cause | n/a | The `changes` job had no `@kiorly/platform` sources, so the zone scan threw and every non-web-only PR fell back to `scope=full`. Replaying the last 40 merged PRs through the script: without the sources 0 of 37 non-web PRs select less; with them 10 partial plus 1 docs-only. Fix: setup action gets `install: platform-only` (cached platform build, no `npm ci`); the `changes` job went from "scan impossible" to 27 s total, setup step 9 s (cache hit). | MEASURED |
| 1 | `api-integration` affected-only | Neutral for integration: unit specs, boundary registries read only by scripts and unit specs, other workflows, Dependabot, docs, web/ops sources. Test helpers select the suites that import them (jest setup files, non-TS fixtures, unreferenced helpers stay global). Durations file alone: all suites, nothing else. | FIXTURE_TESTED |
| 2 | `two-service` only where it matters | Selected by: `test-two-service/**`, `provider.ref`, two-service scripts, PROVIDER-zone modules, controller/module/dto files, modules a two-service suite imports or is named after, helpers those suites import, every global path. Docs-only, mobile-only, web-only, unit-spec-only, registry-only, other-workflow-only skip it. Verdict logic in `.github/ci/two-service-verdict.sh`. | FIXTURE_TESTED |
| 3 | Cheap-first | `two-service-prepare` waits for `static`; a failing `static` skips the provider build and ten shards; the selected-but-skipped verdict fails. `api-integration`, Playwright and site-audit already waited for `static`. | CODE-READ |
| 4 | Same-PR-only cancel | `ci.yml` already cancelled only `pull_request` runs; `cross-browser.yml` had none and now has it; a test asserts every PR workflow does. Main drain logic untouched. | FIXTURE_TESTED |

Unchanged: main, release and deploy paths run everything (the script is only reached on `pull_request`); check names; `ci-required` semantics (selected but skipped = fail, unselected but ran = fail); two-service stays out of `ci-required`. No threshold lowered.

## Matrix proof (`.github/ci/test-selection-matrix.mjs`, runs in the `changes` job)
Scenarios feed `decide()` into the real `aggregate.sh` (ALWAYS and SELECTABLE are parsed from `ci.yml`, so drift fails the test) and the two-service verdict, with broken variants (selected job skipped, failed, unselected job ran, always-on job skipped): docs-only, web-only, api-only (3 variants), unit-spec/registry-only, provider-contract-only (2), route map, shard durations, test helper, jest setup file, fixture, other workflow, ci.yml only, selection script, mixed (2), lockfile, prisma, unknown path, empty list. Plus guards that every `needs` target exists (a truncated edit once dropped 8 jobs; the guard catches it) and the PR-only cancel rule.

## Saving
Before (MEASURED, 8 PR runs 23 to 24 Dec, mean): 150 min per PR run = api-integration 53 to 64 + two-service 63 to 72 + other about 25.
Replay of the 40 most recent merged PRs (ESTIMATE: 60 and 66 min per full family, partial runs weighted by recorded suite seconds, baseline = today's behaviour where only web-only PRs skip):
| | api-integration + two-service min | share |
|---|---|---|
| today | 4,662 | 100% |
| with W149 | 4,041 | 87% |
So about **13% of those two families** on this sample, which is **about 4 to 5% of marketplace PR CI minutes in total** and well below the W128 hope of 20 to 33%. Reasons, honestly: 26 of 40 PRs still run everything because they change `ci.yml` itself (10), the platform pin `libs.lock.json` (8), prisma (5), vendor tarballs or shared modules. PRs that touch only marketplace modules, tests or docs gain the most (api-integration about 60 to 22 min, two-service 66 to 0). The sample is a CI-heavy and separation-heavy fortnight; feature-only weeks should save more. Re-measure after 10 merged PRs with `gh run list` job minutes; the W128 script reruns from its cache.
Saving from cheap-first and cancellation is not measured (ESTIMATE only: a failing `static` now avoids a 12-job fan-out).

## Open
- Library: the workspace `changes` composite only detects docs-only. Marketplace selection needs the module import graph, so it stays an in-repo equivalent (CB-02 allows it). No speculative library feature added.
- Shard rebalance (`shard-times.json`, `integration-durations.json`) is aa724's, after #509 merges.
- A further 10 to 15 points would come from splitting `libs.lock.json` pin bumps by which platform entries changed (needs a platform-side manifest) and from making ci.yml-only changes run a smoke subset; both are design changes, not done.
