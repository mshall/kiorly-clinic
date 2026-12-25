# Decision 12 Phase C shadow-comparison recorder (W495, 26 Dec 2026)

Labels: BUILT, FIXTURE_TESTED (15 tests in marketplace CI), MEASURED (real run 51732721695 and collector run 51745717924), DEPLOYED (workflow on marketplace main; no product deploy involved). Phase C itself is NOT complete and nothing here is proof.

## What merged
Marketplace PR 568, squash `e0b7bbb1efffcb5b0cd3f0281cbe5afb5be3966a` (exact head `6d23c703`, `ci-required` COMPLETED success, `exact-head-gate` OK). Full spec, sampling rule, missed-regression procedure and rollback switch: marketplace `Docs/CI_PHASE_C_RECORDER.md`. Code: `.github/ci/phase-c/{lib,record-selection,collect,stats}.mjs`, `.github/ci/test-phase-c.mjs`, `.github/workflows/phase-c-collect.yml`, `ci.yml` (`changes` record step, `workflow_dispatch` trigger, force-full variables), `changed-zones.mjs` (force-full only).

## Design in five lines
1. Every PR run writes one selection record (classes, selected vs skipped groups, sampling decision) as artifact `phase-c-selection` from inside the existing `changes` job (no new job).
2. `phase-c-collect` (every 6 h) turns merged PRs into append-only events on branch `phase-c-ledger` (`ledger.jsonl`, `clock.json`).
3. Full result per sampled, narrowed PR: the exact-commit main push run (0 added minutes); only if none completed, one capped (default 4 per UTC day) shadow dispatch of `ci.yml` on `phase-c-shadow/pr-<N>` after the merge, never blocking a PR.
4. Sampling: always for financial, security, database, cross-repo, shared-library, ambiguous, ci-infra; deterministic hash rate for docs 0.15, ui 0.5, backend 0.5, api 0.75; per-class minimum of 2 is a readiness criterion.
5. Rollback: repository variable `CI_FORCE_FULL=true` (every PR full) or `CI_FORCE_FULL_CLASSES=<classes>`; tested. Missed-regression procedure: triage, restrict the class, root cause, regression scenario, revalidate on 3 PRs, record.

## Clock (MEASURED)
Started `2026-12-25T07:17:35Z` (first `phase-c-collect` run, `clock.json`; the sandbox clock of this session reads 25 Dec). Counters at start: 0 of 7 days, 0 of 30 PRs sampled and compared, 0 recorded. PR 568 merged before the start and is not counted. Counters command: `node .github/ci/phase-c/stats.mjs --ledger-dir <checkout of branch phase-c-ledger>` (also printed in each collector run summary).

## Added runner minutes (MEASURED)
| Item | Value |
|---|---|
| Record step in a PR run (PR 568, run 51732721695) | selection record under 1 s, artifact upload 2 s, inside the 2 min 15 s `changes` job: about 0.05 runner minutes per PR run, no new job |
| Artifact size | 584 bytes |
| `phase-c-collect` run 51745717924 | job 9 s (0.15 runner min); 3 min queue before it started |
| Shadow runs so far | 0 (none requested; 0 added minutes) |
| Shadow run bound (ESTIMATE from W455 means, full 111.3 minus selective 37.1) | about 74 runner minutes each, at most 4 per day by default, about 300 per day upper bound; public repository, not billed; cap lowers with `PHASE_C_MAX_SHADOW_PER_DAY` |
| PR 568 full run (it changes workflows, so selection was full) | 116.1 runner minutes (W455 full range 107.9 to 117.0), wall time dominated by runner queue |

## Verification done
15 red-first tests (classes, sampling rates, job-group mapping, comparison, counters and readiness criteria, collector pairing and shadow caps with a fake `gh`, rollback and class rollback through `decide()` plus `aggregate.sh`, workflow wiring); real-API dry run of the collector against the repo; real artifact downloaded and checked. Pre-existing local failure unchanged: `test-changed-zones` "web + api integration suite" fails without the platform scan install (same count with and without this change; CI has the install and passed).

## What remains (Phase C and Phase B)
1. Let the window run: 7 days AND 30 narrowed PRs with a full comparison, all ten classes at least 2, zero open or confirmed misses; the coordinator decides completion. Triage every `MISSED_CANDIDATE` (`stats.mjs triage`).
2. Historical regression replay and deliberately seeded integration failures in isolated tests (Decision 12 section 9): not built.
3. Provider-services: no selective path to compare (docs-only regex only); mirror check (provider OpenAPI vs the marketplace route map at the pin), versioned consumer contract artifact, `two-service-smoke`, `impact.json` five-class classifier: not built.
4. First live ledger events appear only after a PR merged after the clock start with a selection artifact and a completed full run; the first shadow dispatch has not happened yet, so that path is FIXTURE_TESTED only (not exercised on real runs).
5. Optional: tune per-class rates if a class stays thin; consider a pinned summary of counters in the daily CI report.
