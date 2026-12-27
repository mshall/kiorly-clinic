# CI queue measurement: Marketplace and backend-components (V22.2, docs only)

> **Scope:** `mshall/kiorly-marketplace` and `mshall/kiorly-backend-components`, workflow `ci` (plus the other workflows' run counts). Read-only: nothing was pushed to a code repo, no workflow, check, threshold or setting changed, zero spend.
> **Snapshot:** 2026-12-27 (machine clock), `gh run list --limit 300` per repo, then `gh run view <id> --json jobs` for the **last 40 completed `ci` runs** per repo (PR, main push and dispatch mixed). Marketplace 40 runs span `2026-12-26T17:31Z..2026-12-27T00:18Z`; backend-components 40 runs span `2026-12-26T15:43Z..2026-12-27T00:21Z`. The 300-run lists span 23 h (Marketplace) and 77 h (backend-components).
> **Labels:** MEASURED (computed by us from the raw run/job JSON), CODE-READ (workflow or script text), ESTIMATE (model on measured inputs), UNVERIFIED. Percentiles: linear interpolation (R-7). Not repeated here (see `_docs/ci-speed/CI_PRESSURE_BASELINE_2026-12-26.md`, `CI_COST_CAPACITY_MODEL_2026-12-25.md`): the 20-concurrent-job account pool, the Clinic baseline. This file adds only the two repos' new numbers.
> **Method limits:** `gh run view` jobs carry `startedAt`/`completedAt` but no job `createdAt`, so **job wait = job.startedAt − run.startedAt** (includes time spent waiting for `needs`, so it over-states pure runner queue for downstream jobs; same convention as the Clinic baseline). Runner-minutes = sum of job durations (`completedAt − startedAt`, skipped jobs excluded); runner start-up and billing rounding are not included. Run-level queue (`startedAt − createdAt`) is 0 s everywhere (MEASURED), so the queue lives **inside** the run.
> `[creative-tools]` not applicable: CI metrics report, no UI/UX work; no design MCPs called.

## 1. Headline numbers (MEASURED, n = 40 runs per repo)

| Metric | Marketplace `ci` | backend-components `ci` |
|---|---|---|
| Conclusions of the 40 | 23 success, 6 failure, 11 cancelled | 37 success, 2 failure, 1 cancelled |
| Events of the 40 | 22 pull_request, 15 push, 3 workflow_dispatch | 24 pull_request, 16 push |
| Run wall P50 / P90 / max (all, s) | 823.5 / 1537.7 / 1753 | 290 / 547.8 / 935 |
| Run wall, PR non-cancelled P50 / P90 (s) | 663 / 959.3 (n=14) | 292 / 469.6 (n=23) |
| Run wall, main push non-cancelled P50 / P90 (s) | 1017.5 / 1583.3 (n=12) | 309 / 649 (n=16) |
| Jobs executed per run, P50 | **35** (36 on a full run) | 11 |
| Runner-minutes per run P50 / P90 / max | **112.1 / 121.4 / 129.8** (PR P50 103.5, push P50 116.4) | 7.6 / 8.7 / 9.4 |
| Runner-minutes, 40 runs total | 3 500 | 305 |
| Runner-minutes in cancelled runs | 403 (**12 %** of 3 500) | 7.6 (2 %) |
| Runner-minutes in failed runs | 604 (17 %; 6 runs) | 15 (5 %; 2 runs) |
| Run-level queue `startedAt − createdAt` (attempt 1, 300-run list) | P50 0 s, P90 0 s (n=124) | P50 0 s, P90 0 s (n=245) |
| Critical-path (last-finishing) job | `two-service` aggregate 22/40, `ci-required` 15/40, none (cancelled early) 3/40 | `ci-required` 40/40 |
| Distinct heads in the 40 | 40 (no rerun in sample) | 40 |

Queue state at measurement: Marketplace 1 queued / 4 in progress (oldest queued 3 min); backend-components 2 queued / 0 in progress; account 3 queued / 4 in progress (`node scripts/ci/ci-admission.mjs`, read-only; docs, pr, deploy classes OK).

## 2. Per-job wall time and wait (MEASURED, successful + other conclusions, skipped excluded)

### Marketplace (top jobs by total minutes)

| Job | n | Duration P50 / P90 (s) | Wait after run start P50 / P90 (s) |
|---|---:|---|---|
| `two-service shard N/10` (10 matrix jobs pooled) | 300 | 285 / 345 | **459 / 1108** |
| `api-integration (1..10)` (10 matrix jobs; P50 range over shards) | 32 each | 204-275 / 264-345 | 204-251 / 665-873 |
| `SEO audit + Lighthouse` | 30 | 386.5 / 699 | 204 / 668 |
| `api` | 36 | 225 / 364 | 32.5 / 348.5 |
| `security + edge-case specs` | 36 | 157.5 / 280.5 | 38 / 380.5 |
| `workspaces` | 36 | 137 / 216.5 | 32 / 291.5 |
| `deep links + widget (Playwright)` | 30 | 153 / 175 | 196 / 568 |
| `web, ops, widget, public site` | 21 | 192 / 253 | 219 / 728 |
| `lint + typecheck (api)` (`static`) | 36 | 107.5 / 172 | 31.5 / 314.5 |
| `patient mobile app` | 16 | 98 / 119.5 | 247.5 / 678 |
| `changed paths` | 36 | 28 / 101 | 34.5 / 435.5 |
| `two-service` aggregate | 37 | 7 / 9.4 | 764 / 1545 |
| `ci-required` | 37 | 5 / 7 | 704 / 1446 |

Step level inside a shard (23 successful runs, 230 api-integration and 210 two-service shard jobs, MEASURED): the test step is 167 s (api-integration P50) and 202 s (two-service P50); fixed overhead per shard is **`setup` action 42 s P50 (P90 54) + Initialize containers 16 s + restore/DB/plan steps about 8-12 s = about 65-75 s**, i.e. 23-26 % of a shard job. 20 shard jobs per head, so about 23 runner-minutes of the 112 are per-shard fixed overhead (ESTIMATE from the step medians).

### backend-components (all 11 jobs, n = 40 each)

| Job | Duration P50 / P90 (s) | Wait P50 / P90 (s) |
|---|---|---|
| `unit` | 142.5 / 175 | 93 / 298.5 |
| `pack-and-boot-proof` | 100 / 122.5 | 102.5 / 277.8 |
| `outbox-db` | 68 / 88 | 97 / 335.9 |
| `typecheck` | 63 / 76 | 98 / 316 |
| `changes` | 23 / 28 | 21 / 113.8 |
| `gitleaks` | 11 / 13 | 25 / 98.5 |
| `consumer-guard`, `tree-gate`, `cycle-gate`, `package-guards` | 8-9 / 11-13 | 79-97 / 267-309 |
| `ci-required` | 10.5 / 15 | 281 / 536.5 |

A 9 s guard job waits about 80-97 s: about 23 s is the `changes` dependency, the rest (about 60 s, P90 about 280 s) is runner availability. Whole-run wall 290 s is 2.4x the longest single job (`unit` 142.5 s + its 93 s wait).

## 3. Why the queue builds up (CODE-READ + MEASURED)

1. **Fan-out versus a 20-slot account pool.** A Marketplace head runs 35 jobs: 10 `api-integration` + 10 `two-service` shards (both released at the same moment, after `static` and `two-service-prepare`) + 15 others. One PR head alone wants about 28 concurrent jobs against the account pool of 20 (pool size from `CI_COST_CAPACITY_MODEL_2026-12-25.md`), so a single head leaves its own shard jobs queued: shard wait P50 459 s / P90 1108 s versus shard duration 285 s. PR 631 showing 24 pending checks on one head is this shape, not a stuck runner (UNVERIFIED for that exact run; consistent with the shard counts above).
2. **Critical-path work is only about 400 s of a 663 s PR wall.** `static` 107.5 s + prepare 7 s + shard 285 s + aggregates about 10 s is about 410 s of work, so about 250 s (about 38 %, ESTIMATE) of PR wall is waiting.
3. **Daily load, Marketplace (ESTIMATE):** 136 `ci` runs in 23 h (94 PR, 39 push, 3 dispatch) x measured mean 87.5 runner-min = about 11 900 runner-minutes, about 41 % of the 28 800 slot-minutes a 20-slot pool offers in 24 h, from one repo; plus `cross-browser` (35 PR runs, 597 wall-minutes, 2 parallel browser jobs) and `Deploy to kx-test` (46 runs, 325 wall-minutes). backend-components: 247 runs in 77 h x 7.6 = about 1 900 runner-minutes (about 2.6 % of its window's pool, ESTIMATE): not a queue driver, it mostly waits for slots Marketplace and the other repos hold.
4. **Every main merge re-runs the whole suite.** 40 first-parent commits on Marketplace `main` in the window, 39 `ci` push runs, 0 of the 40 commits docs-only (MEASURED from `git log --first-parent`); main CI is class B (never cancelled in flight), so each merge costs about 116 runner-min on top of its 2.3 PR runs (94 PR runs / 40 merges; ESTIMATE about 240 runner-min), about 350 runner-min per merged change (ESTIMATE).
5. **The standing rule is stricter than the tool.** The rule "queued run list must be empty" is stricter than the implemented `ci-admission` (pr class defers only at 5 or more queued runs, docs at 20, deploy at 10, CODE-READ `scripts/ci/ci-admission.mjs`). A single queued run, which our own PR heads create constantly (1-3 queued at measurement), blocks pushes that the tool classifies OK. Process note, not a workflow change: use `ci-admission` exit codes (0 OK / 10 DEFER / 20 UNKNOWN) as the push criterion for `pr` and `docs` classes; keep "empty" only where a class asks for it.

## 4. Duplicate triggers, superseded runs, unaffected share (MEASURED)

| Question | Marketplace | backend-components |
|---|---|---|
| Heads with both `push` and `pull_request` run (duplicate trigger) | **0** (300-run list) | **0** (300-run list) |
| `ci` runs by event (300-run list) | 94 PR, 39 push, 3 dispatch (136) | 158 PR, 89 push (247) |
| `ci` cancelled: PR / push | 30 of 94 PR (**32 %**) / 11 of 39 push (28 %, all pending runs replaced by the class B group, 0 jobs started) | 21 of 158 PR (13 %) / 3 of 89 push |
| PR runs per branch | 94 runs on 50 branches (1.9 each; max 10) | 158 on 95 branches (1.7 each; max 10) |
| Runs with 12 or fewer executed jobs (docs or unaffected-like) | 5 of 40 runs, 12 runner-min in total (0.3 % of minutes) | 0 of 40 (all 11 jobs) |
| Docs-only commits on `main` in window | 0 of 40 | 1 of 91 |
| Other workflows (completed, wall-min) | `cross-browser` 35 PR runs 597 min (9 cancelled, 9 failure = 26 %), `Deploy to kx-test` 46 runs 325 min, `ip-exposure` 39 runs 47 min, `drain-superseded-ci` 39 runs 31 min, `phase-c-collect` 3 runs 6 min | `ip-exposure` 34 runs 27 min, release workflows 16 runs 50 min, Dependabot 3 runs 9 min |

Conclusions: no duplicate-trigger saving exists (squash merges give push and PR different SHAs; the `pull_request`-only trigger is already correct). Change detection is already near its ceiling (Marketplace zone-aware selection exists; docs-only share of merges is 0 of 40 and 1 of 91), so it is **not** in the top 5. Concurrency groups are already same-PR only (`ci-${{ github.workflow }}-${{ pr number || ref }}`, cancel only on `pull_request`); the `cancelled` PR runs are the intended supersede of a newer push.

## 5. Top 5 zero-spend improvements, ranked by measured saving

Each is a proposal only. Per the V22.2 steer, CI policy or selector changes need risk-3 review (two distinct reviewers), exact-head green, and the `ci-required` verdict semantics (skipped because unaffected = pass, skipped because broken = fail) unchanged.

| # | Improvement | Measured basis | Expected saving (ESTIMATE) | Risk | Exact files (repo: path) | Gate check |
|---:|---|---|---|---|---|---|
| 1 | **Right-size the two shard matrices, 10+10 down to 6+6** (the comment in `ci.yml` targets 8 min per runner; measured shard P50 is 4.75 min (two-service) and 3.4-4.6 min (api-integration), P90 5.8 min) | 20 shard jobs per head, 65-75 s fixed overhead each; shard wait P50 459 s | -8 jobs per head (35 to 27), about **-9 runner-min per head (about 8 %)**, shard test step grows to about 6.5 min (still under the 8 min target), fewer queued slots per head, so shard wait falls (size not estimated, depends on pool load) | 2 (rebalance can regress a long pole; flake exposure unchanged) | marketplace: `.github/workflows/ci.yml` (two `matrix.shard` lists, `--verify 10`, `10` plan arguments, job name `two-service shard N/10`), `scripts/two-service-shards.mjs`, `tools/two-service-shard-check/check.mjs` and `check.test.mjs` ("exactly 10 shards"), `.github/ci/shard-integration.mjs`, `.github/ci/integration-durations.json`, `apps/api/test-two-service/shard-times.json` | No weakening: the existing partition proofs (`--verify`, `check.mjs`) must stay and be updated to the new count; every suite still runs once. Change the shard counts in separate PRs (two-service first) so one regression is attributable |
| 2 | **Restore the installed tree from cache in the Marketplace `setup` action** (port the exact-digest `prepare` pattern that backend-components already runs: digest of `package.json`, lockfile, `libs.lock.json`, bootstrap scripts, Node major; restore with exact key only; a miss runs today's `npm ci`) | `setup` 42 s P50 (P90 54 s) in every shard, 15-16 % of a shard job; runs in all 35 jobs per head | on a hit about 25-30 s less per job, about **-14 runner-min per head (about 12 %)**, shorter slot hold; slot count unchanged | 2 (stale or oversized cache: exact key and miss fallback bound it; free-plan cache quota 10 GB, tree size UNVERIFIED) | marketplace: `.github/actions/setup/action.yml` (add digest + `actions/cache/restore` + save on miss on `main` only), no workflow file change; reference: backend-components `.github/actions/prepare/action.yml` | No gate touched; a miss is byte-for-byte today's install. Review that PR runs cannot write a cache entry later restored by `main` (save on `main` only, as the jest cache already does) |
| 3 | **Fail fast on pull requests only for the two shard matrices** (`fail-fast: ${{ github.event_name == 'pull_request' }}`), main and dispatch unchanged | failed runs burned 604 runner-min = 17 % of the sample (about 100 min per failed run, shards run to the end); cancelled-after-start runs 403 min = 12 % | on PRs about 30-50 % of a failed run's shard minutes, about **-5 to -8 % of total minutes** (6 failed of 40 runs) | 2 (one flaky shard cancels its siblings; a rerun then repeats all shards; `two-service` and `ci-required` still fail: cancelled = fail, nothing becomes a pass) | marketplace: `.github/workflows/ci.yml` lines of `strategy: fail-fast: false` (`api-integration` at the matrix near line 120, `two-service-shard` at line 238) | Verdict semantics unchanged; main still runs every shard to completion, so main evidence is not reduced. Needs risk-3 review because it changes failure visibility on PRs (fewer failing shards listed per run) |
| 4 | **CONDITIONAL: scope `cross-browser` PR runs to its own UI-review paths** (keep `libs.lock.json`, `provider.ref` and `setup/**` triggers on `workflow_dispatch` and on `main` push instead of every PR) | 35 PR runs, 597 wall-min on 2 parallel browser jobs, 26 % failure, 9 cancelled; the `paths` filter includes shared files touched by many PRs | up to about 8 wall-minutes (x2 browser jobs) per PR touching only the shared paths; total not measurable from the run list (UNVERIFIED how many of the 35 touched only shared paths) | 3 (moves a check from pre-merge to post-merge) | marketplace: `.github/workflows/cross-browser.yml` (`on.pull_request.paths`, add `push: branches [main]`) | **Possible gate weakening: do not implement unless the coordinator confirms in writing that `cross-browser` is not a merge requirement** (the saved branch rule in `Docs/CI_MERGE_GATE.md` does not list it, and the branch is currently unprotected, but the founder may still treat it as a gate). Otherwise REJECT |
| 5 | **Merge the four 9 s guard jobs of backend-components into one `guards` job** (`tree-gate`, `package-guards`, `consumer-guard`, `cycle-gate`, same commands, same order, one checkout, one `setup-node`) | each job runs 8-9 s but waits 79-97 s P50 (P90 about 300 s) and costs a runner start-up, a checkout and a Node setup | 11 to 8 jobs per head, 3 fewer slot acquisitions; about **-1 runner-min and about -60 s of waiting on the guard branch per head**; small, but it also frees slots for Marketplace | 1 | backend-components: `.github/workflows/ci.yml` (jobs `tree-gate`, `package-guards`, `consumer-guard`, `cycle-gate` and the `ci-required` `needs` list) | No command removed; `ci-required` aggregate unchanged; the `ci-required` check name is the only required one. Job-level check names change (not required, UNVERIFIED that no consumer reads them): grep consumers first |

### Considered and rejected or deferred (not in the top 5)

| Idea | Reason |
|---|---|
| Skip or sample the main-push full suite ("PR head was green") | **Weakens a gate.** Main CI validates the merge result; class B exists to feed `Deploy to kx-test`. Rejected |
| Cancel in-flight main CI on every merge | Already tried and starved the deploy for hours (comment in `ci.yml`). Rejected |
| More docs-only / unaffected change detection | Saturated: 0 of 40 Marketplace merges and 1 of 91 backend-components merges are docs-only; 5 of 40 Marketplace runs had 12 or fewer jobs (12 min total, 0.3 %). Little left to save |
| Removing duplicate push + pull_request triggers | None exist (0 shared heads in 300 runs per repo) |
| Larger or paid runners, a second account, a self-hosted pool | Zero-spend rule |
| Dropping `secrets`/`gitleaks`, lowering budgets, lowering shard coverage, widening skip rules | Gate weakening. Rejected |

## 6. Suggested order and next measurement

1. Process now (no code): use `ci-admission` exit codes as the push criterion for the `pr` and `docs` classes; coordinator decision, since it replaces the "empty queued list" rule in the standing text.
2. Improvement 2 first (largest saving, no slot or semantics change), then 1 (two-service matrix, then api-integration), then 3. Items 4 and 5 only after the conditions above.
3. After each merged change repeat the same extraction on the same 40-run shape and publish Before | After for runner-minutes per head, shard wait P50/P90, jobs per head and failure rate in the V22.2 consolidated table. This file claims no throughput gain: it is a BEFORE measurement.

## 7. Reproduction (read-only)

```bash
gh run list --repo mshall/<repo> --limit 300 --json databaseId,workflowName,status,conclusion,createdAt,startedAt,updatedAt,headBranch,headSha,event,attempt
gh run view <id> --repo mshall/<repo> --json databaseId,event,conclusion,attempt,createdAt,startedAt,updatedAt,headBranch,headSha,jobs   # 40 ids per repo
gh run list --repo mshall/<repo> --status queued
node scripts/ci/ci-admission.mjs        # Clinic worktree
git log origin/main --first-parent --since=<window start>   # merge counts, docs-only share
```

API budget: 2 list calls, 80 `gh run view` calls, 2 queued-list reads, 1 branch-protection read, a handful of `gh api` content reads for workflow files. No log downloads, no secrets read or written. Raw JSON stayed in the session scratch folder and is not committed.
