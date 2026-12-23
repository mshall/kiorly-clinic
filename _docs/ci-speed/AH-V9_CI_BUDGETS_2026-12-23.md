# AH-V9 — CI performance budgets and regression alerting (23 Dec 2026)

**Status:** DESIGN + MEASURED baseline · **Owner:** deepseek · **Reviewer:** claude-coordinator · **Report-only** (no merge block, no gate, no workflow change)

Source of the baseline: `_docs/ci-speed/CI_SPEED_LOG.md` 2026-12-23 00:27Z (MEASURED, completed success+failure runs; main up to 20, PR up to 10; P95 excludes cancelled). Budget table (machine-readable): `_docs/ci-speed/ci-budgets-2026-12-23.json` (21 workflow/side rows, 11 repos).
Checker: `scripts/ci-speed/ci-budget-check.mjs` (+ `--self-test`, 7 fixtures).

## Budget per workflow/side (P50 wall minutes)

| repo | workflow | side | baseline P50 | budget P50 (+10%) | risk | owner |
|---|---|---|---:|---:|---|---|
| kiorly-marketplace | ci.yml | main | 36.1 | 39.7 | P0 | marketplace CI owner |
| kiorly-marketplace | ci.yml | PR | 19.4 | 21.3 | P0 | marketplace CI owner |
| kiorly-provider-services | ci.yml | main | 20.1 | 22.1 | P0 | provider-services CI owner |
| kiorly-provider-services | ci.yml | PR | 18.0 | 19.8 | P0 | provider-services CI owner |
| kiorly-clinic | ci-test.yml | PR | 21.8 | 24.0 | P0 | clinic CI owner |
| kiorly-account | ci.yml | main / PR | 9.0 / 9.7 | 9.9 / 10.7 | P1 | account CI owner |
| kiorly-pharmacy | ci.yml | main / PR | 10.1 / 9.4 | 11.1 / 10.3 | P1 | pharmacy CI owner |
| kiorly-lab | ci.yml | main / PR | 10.2 / 8.1 | 11.2 / 8.9 | P1 | lab CI owner |
| kiorly-radiology | ci.yml | main / PR | 7.8 / 7.8 | 8.6 / 8.6 | P1 | radiology CI owner |
| kiorly-dental | ci.yml | main / PR | 5.8 / 5.3 | 6.4 / 5.8 | P1 | dental CI owner |
| kiorly-workspace | architecture.yml | main / PR | 1.4 / 1.3 | 1.5 / 1.4 | P1 | workspace CI owner |
| kiorly-backend-components | ci.yml | main / PR | 2.7 / 2.7 | 3.0 / 3.0 | P1 | backend-components CI owner |
| kiorly-ui-components | ci.yml | main / PR | 1.6 / 1.2 | 1.8 / 1.3 | P1 | ui-components CI owner |

`budget P50` = baseline × 1.10 (rounded), as recorded per row in the JSON. Every row also carries the minimum verification: **the existing full suite and gates stay unchanged — a budget is report-only and never a merge block** (ADDENDUM_01 §11).

## Regression detection (the rule the checker implements)

For a repo/workflow/side:
1. Window = last 10 completed **success+failure** runs (cancelled/skipped excluded), newest first by `createdAt`.
2. ALERT **SUSTAINED REGRESSION** when all hold:
   - n ≥ `minSamples` = 5 (statistically meaningful sample; not a single run)
   - median(window) > baselineP50 × 1.10
   - median(window) − baselineP50 ≥ `absoluteFloorMinutes` = 1.0 (so tiny fast workflows do not alert on noise)
   - at least `consecutiveAbove` = 3 of the last 5 runs are above the threshold
3. A single fluke never alerts; no merge block is ever produced (report-only; exit 1 = alert raised for a human/report).

`node scripts/ci-speed/ci-budget-check.mjs --budgets _docs/ci-speed/ci-budgets-2026-12-23.json --samples samples.json [--json]`

`samples.json` is an array of `{repo, workflow, side, wallMinutes, conclusion, runId?, createdAt?}` (from `gh run list --json …,updatedAt,startedAt,…`; `wallMinutes = updatedAt − runStartedAt`; conclusion as returned). The checker is offline and deterministic — no API calls, no writes.

## Trend history

`_docs/ci-speed/CI_SPEED_LOG.md` (daily review) is the trend record; this budget table is refreshed from it (a new `ci-budgets-<date>.json` per measured snapshot; budgets never auto-loosen).
This is the first budget snapshot. There is no scheduler/workflow wired yet and none was changed (report-only, no gate change, no duplicate scheduler: the existing `kiorly-ci-speed-daily-review` is where the alert belongs next).

## Evidence labels

- Baseline numbers: MEASURED (quoted from CI_SPEED_LOG 00:27Z).
- Rule and checker: DESIGN + FIXTURE_TESTED (7 self-test fixtures: sustained alert, single fluke, below pct, below absolute floor, above floor, n<minSamples, cancelled excluded).
- Regression alerting in production: NOT STARTED (no workflow/scheduler change).
