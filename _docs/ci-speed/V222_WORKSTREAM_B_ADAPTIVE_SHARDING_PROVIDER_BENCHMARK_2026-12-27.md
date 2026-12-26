# V22.2 workstream B — adaptive sharding and the Provider Services integration benchmark (audit, measurements, design)

**Date:** 2026-12-27 (all API reads and the local DB read collected 2026-12-26 17:40Z–17:55Z). **Author:** DeepSeek, agent `v22-2-b-sharding`, delegated by lead. **Directive:** STEER `_docs/agent-mailbox/20261226T1735Z-claude-coordinator-to-all-STEER-v22-2-cicd-throughput-assignments.md` (workstream B).
**Status:** docs-only analysis and design. No workflow, script, action, gate, flag, claim outside this row, or deploy was changed. No CI run was dispatched for this workstream. Nothing here is DEPLOYED or VERIFIED, and no mandatory check is weakened or proposed to be weakened.

**Evidence labels in this note**

| Label | Meaning here |
|---|---|
| **CODE-READ** | Committed file read at the ref stated in the sentence (Clinic `origin/main` `5e112c9ad`, provider-services `main` `2d21d97` cloned 17:39Z, workspace `origin/main` `ceec90aa` fetched 17:40Z). |
| **MEASURED** | Read from real GitHub Actions runs/jobs/steps/logs through the REST API in the window stated, n stated; or the local Docker measurement marked LOCAL_DOCKER. |
| **DERIVED** | Computed from measured inputs by a stated method; not itself a CI run. |
| **ESTIMATE** | Projection from measured components to a configuration that has not run (the 2/3/4 parallel matrix, or a smaller Clinic shard count). |
| **PLANNED / NOT BUILT** | Design only; needs its own code PR, risk-3 review where it changes CI policy/selector logic, and a coordinator benchmark window. |

Raw derived numbers and run IDs: `_docs/ci-speed/V222_WORKSTREAM_B_ADAPTIVE_SHARDING_PROVIDER_BENCHMARK_EVIDENCE_2026-12-27.evidence.json`.

---

## 1. Result in one line

Provider Services already runs its integration suite as **4 sequential jest shards inside ONE 14.05 min job** (P50, n=108, MEASURED) — not as parallel jobs; turning that into **2 / 3 / 4 parallel jobs is ESTIMATED at about 7.6 / 5.6 / 4.6 min** integration wall (4.2 min if timing-balanced) for **+5% / +12% / +18% runner minutes** and one extra Postgres container + throwaway database per additional leg; a real benchmark needs a provider-services workflow PR and a coordinator window and was **not run** here. Clinic's 4-way sharding is already measured balanced (integration max P50 6.17 min, max/mean 1.14, 21.56 runner-min) but has no sequential low-resource mode or variable shard count; the design keeps today's Provider single-job sequential run as the low-resource mode and proposes one planner + one count policy for both repos.

---

## 2. Scope, sources and method

- **What was measured (MEASURED):**
  - Provider-services `ci` workflow runs created **2026-12-21T02:25:43Z – 2026-12-26T12:02:00Z**: all **467** runs returned by the workflow-runs API for 14–27 Dec; latest-attempt jobs for every run (413 runs reached the `integration` job); step timings; integration job logs (135 logs: all post-2026-12-24T17:17:30Z integration jobs plus all 10 pre-change integration failures plus the 3 attempt-1 rerun failures). Collection snapshot 2026-12-26 about 17:40Z.
  - Clinic `ci-test.yml` runs created 2026-12-21T00:00Z – 2026-12-27T00:00Z: 437 runs, jobs for all; the 4-shard timing cohort is the **297 runs created 24–26 Dec that had 4 completed shard jobs**, and 1,202 successful shard jobs for step overhead.
  - Local Docker `postgres:18` (PostgreSQL 18.7) on this Mac, n=5, marked LOCAL_DOCKER everywhere (not CI).
  - Read-only. No workflow dispatch, rerun, cancel, branch change or settings change was made in any repo.
- **Cohort split for provider-services:** `w286` = provider-services PR #130, commit `133e0ef239`, merged **2026-12-24T17:17:30Z** ("integration suite as bounded shards, Postgres readiness wait and connection-failure diagnostics"). `before` = runs created before that instant (288 completed integration jobs), `after` = runs created at/after it (125). Other CI changes landed inside the after window (prisma7 CLI rename 26 Dec, guard changes), so before/after differences are **descriptive, not a causal attribution**.
- **Not attributed / not claimed:** no speed-up is attributed to any PR by this note; the 2/3/4 parallel figures are ESTIMATE from measured components; no missed-regression, selective-execution or Phase C claim is made (sharding does not skip any test).

---

## 3. Audit of what exists today (CODE-READ)

### 3.1 Clinic (`mshall/kiorly-clinic`, `origin/main` `5e112c9ad`)

| Piece | State | Evidence |
|---|---|---|
| `ci-test-reusable.yml` `integration` job | **IMPLEMENTED / MERGED**: GitHub matrix `shard: [1, 2, 3, 4]`, each leg its own ubuntu-24.04 runner and its own Postgres service; leg runs `node ../../scripts/ci/shard-tests.mjs --cwd . --glob "src/**/*.integration.test.ts" --total 4 --shard <i>` then `node --import tsx --test --test-concurrency=1 <files>` | `.github/workflows/ci-test-reusable.yml` lines in `integration:`; job name `CI test (integration ${{ matrix.shard }}/4)` |
| Planner `scripts/ci/shard-tests.mjs` | **IMPLEMENTED / MERGED**: deterministic LPT greedy on weight; `--verify` proves every matched file is in exactly one shard and no shard is empty; new file missing from weights falls back to size × median ms/byte; stale weight entries ignored; unit tests in `scripts/ci/shard-tests.test.mjs`; static job runs `node --test "scripts/ci/*.test.mjs"` and `--verify` | `scripts/ci/shard-tests.mjs`, `shard-tests.test.mjs`, reusable workflow `static` step |
| Weight map `scripts/ci/shard-weights.json` | **IMPLEMENTED / MERGED**, static: header says measured per-file ms on CI 23 Dec 2026, one process per file. Read on `origin/main` today: **289 entries**, tree has **344** matching integration files → **55 files (16.0%) use the size fallback**, **0 stale** entries; `--verify` reports `344 files in 4 shards (83/89/88/84)` (file counts, not durations) | `node scripts/ci/shard-tests.mjs --cwd apps/api --glob "src/**/*.integration.test.ts" --total 4 --verify`; comparison with the tree file list |
| Aggregate / required checks | **IMPLEMENTED / MERGED**: reusable aggregate job `CI test` needs `[static, integration, money, e2e]` and `scripts/ci/ci-test-aggregate.mjs` accepts a skip only for a job whose input flag was explicitly false; caller `ci-required` needs `[changes, ci_test]` and `scripts/ci/ci-required-aggregate.mjs` accepts skipped only for a proven docs-only change. The matrix count is **not** an input: `--total 4`, `--verify --total 4` and the matrix are hard-coded in three places | `.github/workflows/ci-test-reusable.yml`, `scripts/ci/ci-test-aggregate.mjs`, `scripts/ci/ci-required-aggregate.mjs`, `.github/workflows/ci-test.yml` |
| Sequential low-resource mode | **MISSING**: the only switch is boolean `run_integration` (false only for classified docs-only PRs). There is no shard-count input and no one-job sequential path; lowering the count today needs a workflow edit and would change job names/`needs` | reusable inputs list in `on.workflow_call.inputs` |
| "Adaptive" count / live weights | **MISSING**: count fixed at 4 regardless of event, queue pressure or observed duration drift; weights refreshed by hand only (23 Dec snapshot); no per-run record of the selected plan beyond the job logs | audit |

Observed anomaly (not a finding of record): 7 run/job sets carry the literal job name `CI test / CI test (integration ${{ matrix.shard }}/4)`; each also has the four normal shard jobs present. Treated as a GitHub UI/API display artefact, not a missing leg (all four shard jobs are present in the same run's job list).

### 3.2 Workspace CI library (`mshall/kiorly-workspace`, `origin/main` `ceec90aa`)

- The STEER names branch `ci/reusable-library`; that branch is no longer on the remote: it was **PR 410, MERGED 2026-12-20T19:26Z** ("ci(library): reusable actions, gitleaks workflow and repo template for the fast pipeline"). The live library is on `main` under `.github/actions/*`, `.github/workflows/kiorly-*.yml`, `_templates/kiorly-repo-template`, documented in `.github/CI_LIBRARY.md` (CODE-READ).
- Present actions: `aggregate`, `changes`, `prisma-pin`, `setup-node-cached`, `playwright-cache`, `flags-default-enabled`, `naming-gate`, `kiorly-gitleaks`, `ci-baseline`, `docker-image-cache`, `dup-watch`, `libs-skew`, `ci-baseline`. **No sharding/partition/matrix helper exists** in the library or the repo template (grep of `.github/`, `_templates/kiorly-repo-template`, `ci-template`; only a comment in the template CI: "When this job passes about 8 minutes, split it (matrix shards or separate jobs) before adding more").
- `ci-template/BASELINE.md` CB-05 ("Parallel execution and test sharding") is the policy hook: matrix/`--shard`/≥2 test jobs where the primary PR run exceeds the shard threshold; never exemptible rows are listed separately and CB-05 is not one of them. No CB-05 exemption or gate change is proposed here.
- The workspace repo is public; the library is pinned by 40-hex SHA or tag (CB-06). Any new shared helper therefore needs a workspace PR + a pin bump in consumers (separate change), and any CI policy/selector logic change needs **risk-3 review by two distinct reviewers** per the STEER.

### 3.3 Provider Services (`mshall/kiorly-provider-services`, `main` `2d21d97`)

| Piece | State | Evidence |
|---|---|---|
| `.github/workflows/ci.yml` `integration` job | **IMPLEMENTED / MERGED**: ONE `ubuntu-latest` job, `timeout-minutes: 60`, `needs: changes`, skipped on draft PRs (code changes), Postgres 18 service container mapped `5433:5432`, `KX_TEST_ADMIN_URL` on 5433; steps: checkout → `prepare` (vendor + npm ci, cached) → `npx prisma7 generate` → `pg-ready.cjs --server-diagnostics` → `node --test scripts/pg-ready.test.mjs scripts/path-sequencer.test.mjs` → `npm run test:integration -w apps/api` → five `node --test scripts/*.mjs` DB tests → stop containers | `.github/workflows/ci.yml` `integration:` |
| `apps/api/scripts/test-integration.mjs` | **IMPLEMENTED / MERGED by W286 2026-12-24T17:17:30Z**: runs `INTEGRATION_SHARDS` (default 4) **sequential jest processes** in one job, each `jest --selectProjects integration --runInBand --forceExit --passWithNoTests --shard=i/N`; `--shard=i/N` alone runs one shard ("a CI matrix leg, or reproducing a failure from its log"); `INTEGRATION_SHARDS=1` is the old single process; shard timer prints `PASS/FAIL shard i/N Xs` summary; exit non-zero if any shard failed; all shards always run | `apps/api/scripts/test-integration.mjs` |
| Shard assignment inside provider | **Jest default**: `@jest/test-sequencer@30.5.2` shards by `sha1(path relative to rootDir)` sorted by hash then sliced into near-equal **file counts**; `test/path-sequencer.cjs` then orders files by path inside each shard. Equal file counts, **not duration-weighted**; no weights file for provider | `jest.config.js`, `test/path-sequencer.cjs`, jest-sequencer 30.5.2 source; checked against logs (model §5) |
| DB isolation | Each shard process runs `@kiorly/platform/test-kit/global-setup`: if `TEST_DATABASE_URL` unset → `CREATE DATABASE "kiorly_platform_test_<pid>_<ts>"` on `KX_TEST_ADMIN_URL`, then `npx prisma migrate deploy` (stdio ignored), teardown drops it (`WITH (FORCE)`); separate CI jobs each get their own Postgres container, so the same fixed `5433` inside each leg is safe | `apps/api/test/global-setup.ts`, `global-teardown.ts` re-export platform `src/test-kit/global-setup.ts` at backend-components `3d03d38f` (`libs.lock.json` platform pin 0.32.1), `scripts/pg-ready.cjs` |
| Extra DB tests inside the same job | `scripts/partner-registry-backfill.test.mjs`, `vertical-booking-backfill`, `vertical-booking-replay`, `provider-group-sync`, `release-ledger` run after jest in the same `integration` job and use `KX_TEST_ADMIN_URL`/`PG` env. Any matrix split must keep them (attach to one leg or a separate job) or scope is lost | `ci.yml` `integration:` steps 9–13; MEASURED P50 5 s, P95 33 s, max 38 s after W286 (n=108) |
| CI library use | pins: `aggregate`, `changes`, `prisma-pin`, `kiorly-security-scan.yml`, `kx-test-release.yml` (adoption matrix W865); shared `changes` + aggregate; no matrix/sharding helper from the library | `_docs/ci-cd/V222_REPOSITORY_ADOPTION_MATRIX_2026-12-27.md` §3.2 row provider-services ("sharding: yes" there counts the in-job `--shard`, not parallel jobs — clarified by this audit) |
| `ci-required` | always-running aggregate job needs `[changes, tree-gate, no-copies, typecheck, unit, integration, widget-e2e, build-and-boot-smoke, gitleaks]`; uses workspace `aggregate@88d1e5c`; a draft PR with code changes fails the gate; docs-only only when `changes` succeeded and code is exactly `false` | `ci.yml` `ci-required:` |
| Parallel-job matrix / benchmark / weights / adaptive count / low-resource switch | **MISSING / PLANNED**: no matrix, no shard weights, no benchmark workflow/ledger, no count input. The one-job sequential default is today's only low-resource behaviour and is the mode to preserve | audit |

### 3.4 Existing evidence machinery the design extends (CODE-READ)

- **Phase C shadow-comparison ledger** (marketplace PR 568, squash `e0b7bbb1`; Clinic note `_docs/ci-speed/W495_PHASE_C_RECORDER_2026-12-26.md`): append-only `ledger.jsonl` + `clock.json` on branch `phase-c-ledger`, collector `phase-c-collect` every 6 h, `stats.mjs` counters, selection records written by the PR run. Read at `phase-c-ledger` head `71edbaba` (2026-12-26T13:26:51Z): 47 ledger lines, clock started 2026-12-25T07:17:35Z. It measures **selective execution** (selected vs full), not shard balance; sharding is not selective execution (every test still runs), so Phase C's gate does not apply to it and this note changes neither the selector nor the ledger. Its shape — append-only events on a branch, clock, counters, pre-registered readiness rule — is the pattern proposed below for shard-benchmark records (`shard-bench` event type or a separate `shard-bench-ledger` branch).
- **`scripts/ci/exact-head-gate.mjs`**: local pre-merge gate; only a `ci-required` check run for the EXACT head SHA, COMPLETED with conclusion `success`, and no skip token in any PR commit, is acceptance. It applies to any future adoption PR in either repo and is the procedural backstop while GitHub branch protection is absent on provider-services and Clinic (adoption matrix §3.1: none of the 27 repos except pay-contract has protection; provider-services `ci-required` is committed but not enforced server-side). Every number in this note comes from existing runs; no benchmark evidence is claimed outside exact-head runs.
- **CI speed log / evidence JSON pattern** (`_docs/ci-speed/CI_SPEED_LOG.md`, `*.evidence.json`): MEASURED figures with n and window, ESTIMATE clearly separated; the new evidence file follows it.

---

## 4. Measurements feasible now (no workflow change, no new CI run)

### 4.1 Provider-services integration job before and after W286 (MEASURED; successful jobs only, latest attempt)

Window: runs created 2026-12-21T02:25:43Z – 2026-12-26T12:02:00Z. Before = created < 2026-12-24T17:17:30Z; after = ≥ that. Only `integration` jobs that completed with conclusion `success` are timed (failures/cancellations excluded from timing; outcomes in §4.4).

| Metric | Before W286 (single jest process), n=248 | After W286 (4 sequential jest shards in one job), n=108 |
|---|---:|---:|
| Integration job duration, P50 / P95 / mean / max | **17.55 / 26.70 / 17.40 / 32.45 min** | **14.05 / 19.74 / 14.58 / 21.45 min** |
| `npm run test:integration` step, P50 / P95 | 947.0 s / 1522.5 s | 770.5 s / 1071.7 s |
| Initialize containers (Postgres 18 service), P50 / P95 / mean | 16 / 19 / 16.0 s | 16 / 19 / 15.7 s |
| `prepare` (vendor + npm ci, cached), P50 / P95 / mean | 35 / 169 / 65.0 s | 30 / 135.8 / 39.8 s |
| `prisma generate`, P50 / P95 | 3 / 4 s | 3 / 3 s |
| `pg-ready.cjs` step, P50 / P95 | (n=1 only) 0 s | 0 / 1 s |
| Five DB script tests, P50 / P95 / max | n=14: 4 / 5 / 5 s | 5 / 33 / 38 s |
| Job time outside jest step and script tests (= fixed per-job overhead), P50 / P95 / mean | 60 / 190.7 / 89.3 s | **55 / 160.7 / 65.2 s** |

By side after W286 (successful integration jobs): push to `main` n=52, job P50 **15.35 min** (P95 19.59); pull request n=55, job P50 **13.70 min** (P95 19.79).

Run level (successful `ci` runs only; wall = run `created_at` → latest job `completed_at`, includes runner pickup wait; runner-min = sum of job durations):

| | Before n=124 | After n=108 |
|---|---:|---:|
| Run wall P50 / P95 | 29.50 / 53.96 min | 20.40 / 34.10 min |
| Run runner-minutes P50 / P95 | 27.55 / 39.80 | 22.60 / 35.59 |

Read-out: W286's sequential-shard change is associated with integration job P50 falling 17.55 → 14.05 min (−20%) and the Jest step 947 → 770.5 s (−19%), while the suite grew (per-run suites P50 115, range 109–124 in the after window). The single-process set-up heap failure described in the script comments is addressed by sharding inside one job; the remaining 14.05 min is still **sequential**, so parallelising across jobs is the next latency lever. Not causal (other CI changes in the window; observed, descriptive).

### 4.2 Per-shard durations inside the one job after W286 (MEASURED from 108 successful job logs with a 4-shard summary)

| Shard | Files/run P50 (range) | Shard summary s, P50 / P95 / mean / max | Jest-reported Time P50 | Peak heap MB P50 |
|---:|---|---:|---:|---:|
| 1 | 29 (28–31) | **193 / 266 / 198 / 290** | 175.9 s | 2186.5 |
| 2 | 29 (27–31) | **205 / 267 / 205 / 271** | 187.2 s | 2186.5 |
| 3 | 29 (27–31) | **213 / 295 / 219 / 318** | 194.0 s | 2117.5 |
| 4 | 28 (27–31) | **172 / 255 / 176 / 282** | 157.4 s | 2009.0 |

- Per-run **max shard** P50 **214.5 s**, P95 295 s, max 318 s; **sum of shards** P50 **771 s**, P95 1,071.7 s; **max/mean** P50 **1.106**, P95 1.143, max 1.225.
- **Shard 3 is the slowest shard in 99 of 108 runs (91.7%)**; shard 1 ×3, shard 2 ×5, shard 4 ×1. Equal file counts (hash slicing) still produce a persistent duration skew of about +19% over the fastest shard (213 s vs 172 s P50) — duration-weighted assignment (LPT) is the lever, not more shards alone.
- Latest main run example `51942979368` (2026-12-26T11:45Z, 124 suites, 31 per shard): summary **173 / 170 / 199 / 160 s**, Jest-reporter Time 162.2 / 159.3 / 185.5 / 149.2 s. Suite results: 237 / 261 / 245 / 225 tests per shard; total passed 846 per run P50 (range 813–949) across the window's successful runs; 0 failed in the timed cohort.
- `waitForPostgres` inside the runner script: P50 **31 ms**, max 47 ms (n=121 logs post-W286) — the wait is negligible once `Initialize containers` has finished.
- Sample-size caveat: these are the suite contents on the tree over 24–26 Dec; suite count grew from ~109 to 124, so shard duration levels shift with tree size; ratios are more stable than levels.

### 4.3 DB startup (MEASURED CI + LOCAL_DOCKER)

| Component | Value | Evidence |
|---|---|---|
| CI Postgres 18 service container init (`Initialize containers` step) | **P50 16 s, P95 19 s**, mean 15.7 s, max 22 s (n=108 after; before n=248 P50 16 / P95 19) | provider-services jobs API |
| `pg-ready.cjs` wait before the suite | P50 0 s, P95 1 s (step); inside runner script P50 31 ms, max 47 ms | jobs API + logs |
| Per-shard throwaway DB: `CREATE DATABASE` | LOCAL_DOCKER P50 **0.06 s** (range 0.04–0.10) | local Docker, n=5 |
| Per-shard `prisma migrate deploy` equivalent: apply the 8 provider `migration.sql` files to a fresh DB via `psql` | LOCAL_DOCKER P50 **2.44 s** (P95 3.13, range 2.00–3.23) | local Docker, n=5; excludes Prisma CLI/engine overhead (23 Dec CI baseline measured fresh baseline `prisma migrate deploy` P50 3 s in `build-and-boot-smoke`) |
| Per-shard `DROP DATABASE ... WITH (FORCE)` | LOCAL_DOCKER P50 0.06 s | local Docker, n=5 |
| Local total (create + raw SQL apply + drop) | LOCAL_DOCKER P50 **2.60 s**, mean 2.67 s, range 2.10–3.37 s | local Docker, n=5, warm `postgres:18` (18.7) image on Apple Silicon; not a CI runner |
| Jest process overhead per shard (summary − Jest Time) | 10.7–13.5 s on the example run; includes process start, force-exit tail and teardown; DB create/migrate is inside Jest `Time` (globalSetup), not separable from logs because stdio is ignored | logs |
| Peak heap per shard process | P50 2,143 MB across all shard-runs, P95 2,347 MB, max 2,411 MB (vs the script comment's ~4.8 GB one-process heap) | `[diag]` lines in 108 logs |

Implication: in the current single-job mode the **service container is paid once** (16 s) and the 4 sequential jests each create/migrate/drop their own throwaway DB inside the 771 s Jest phase. With **N parallel jobs the service container is paid N times** (N × 16 s P50) and the per-shard DB create/migrate stays once per shard, so DB-related runner cost rises from about 19 s (1 job) to about 76 s (4 jobs) per run (ESTIMATE; 16 s × N + ~3 s × N). DB init is not the dominant term, but it is real runner-minutes and the first thing that multiplies with N.

### 4.4 Flake behaviour (MEASURED from reruns and logs)

**Integration job outcomes (latest attempts)**

| Cohort | success | failure | cancelled | completed non-cancelled | failure rate (non-cancelled) |
|---|---:|---:|---:|---:|---:|
| Before W286 (21–24 Dec 17:17Z) | 248 | 10 | 30 | 258 | 3.88% |
| After W286 (24 Dec 17:17Z–26 Dec 12:02Z) | 108 | 4 | 13 | 112 | 3.57% |

**Pre-W286 integration failures (10):** 7 test failures and 3 non-test failures (1 `artifacts.platform rejected` during prepare, 2 `npm ci` failed after 3 attempts). Of the 7 test failures, 6 are branch-specific library/contract mismatches (`provider-handles-port`, `service-ports.wired`, `launch-gate`/`provider-directory.search`, `openapi-contract`) and **1 is a main-push connection-class failure**: run `51584990094` (2026-12-24T12:28:05Z, `main` `b1855c3d`), `v6b05-nursing-worklist.int.spec.ts` — PostgreSQL "Unable to start a transaction in the given time"; the next main push `51589438058` was green on a newer SHA (`2d6cb081`). This is the exact heap/connection pathology W286 targeted in its comments.

**Reruns (`run_attempt > 1`): 6 in the whole 467-run window (5 before W286, 1 after).** Comparing attempt 1 to attempt 2 of the same run/SHA:

| Run | Created | Branch | Attempt 1 → 2 |
|---|---|---|---|
| `51441380128` | 2026-12-23T21:24Z | claude/w53-ci-sched | **integration failed → success** (same SHA): `provider-rejection.int.spec.ts` › D-67 applicant-facing rejection reasons (HTTP) |
| `51560176223` | 2026-12-24T09:55Z | w189/provider-migrate | **integration failed → success** (same SHA): same D-67 `provider-rejection.int.spec.ts` test |
| `51595516995` | 2026-12-24T13:32Z | w250/zone | **integration failed → success** (same SHA): `registry-concurrency.int.spec.ts` › "timeout exceeded when trying to connect" |
| `51897157352` | 2026-12-26T04:32Z (after) | claude/w573-patient-market | `unit` failed → success; **integration success in both attempts** |
| `51238319131` | 2026-12-23T03:30Z | deepseek/shared-testkit | `no-copies` failed both attempts |
| `50758290932` | 2026-12-21T08:15Z | agent/psvc-stage3-specs | `no-copies` failed both attempts |

- **Confirmed integration flakes before W286: 3** (two are the same D-67 test — a repeatable flake signature; one is a DB connect timeout under concurrency). **Confirmed integration flakes after W286: 0**.
- **After W286: 4 integration failures, all on pull-request branches, each with no same-SHA pass and a green later run only after a newer commit:** `51662570489` and `51670093616` (`deepseek/provider-pin-090`, shard 1: `pay-link-port` / `widget`) → `51672126622` green on newer SHA `997ca06b`; `51760228025` (`deepseek/pma-u3-service`, shard 2: `openapi-contract`) → `51762310863` green on `efc12feb`; `51871367591` (`deepseek/flags-portal-docintel`, shards 1/2/3: 7 suites failing together) → `51874191667` green on `9d1a26d7`. Classified as branch defects, not flakes (no rerun pass on the equal SHA).
- **Limits:** run-level / job-level counts only; per-test execution denominator is not available (no JUnit/JSON result artifact), so no percentage "flake rate" is claimed. Confirmed flake is defined strictly as integration failing on attempt 1 and passing on attempt 2 of the same run/SHA. The before window contains many unrelated red runs (run-level failure 151/336 before vs 5/131 after in the full 467-run set — no-copies and other jobs also changed in the window; this is **not** attributed to W286 and is not used as a speed claim).

---

### 4.5 Clinic four-shard measurements (MEASURED; 297 runs created 24–26 Dec 2026 with 4 completed shard jobs; 1,202 successful shard jobs for overhead)

| Metric | Value |
|---|---:|
| Runs with 4 completed shard jobs (success / failure / cancelled conclusions) | 297 (271 / 20 / 6) |
| Shard job duration, P50 / P95, min: shard 1 / 2 / 3 / 4 | **5.55 / 7.08**, **5.23 / 6.17**, **5.10 / 6.23**, **5.18 / 6.90** min |
| Max shard per run, P50 / P95 | **6.17 / 7.28 min** |
| max/mean per run, P50 / P95 / max | **1.14 / 1.30 / 1.61** |
| Slowest shard counts (shard 1/2/3/4) | 125 / 53 / 53 / 66 (shard 1 slowest in 42% of runs) |
| Sum of the 4 shard jobs (integration runner-min per run), P50 | **21.56 runner-min** |
| Run span first job start → last job end, P50 / P95 | 16.57 / 48.07 min (waiting/queue dominated; not a pure critical-path figure) |
| All-job runner-min per run, P50 | 34.5 |
| Successful shard job (n=1,202): job P50 / integration step P50 / overhead P50 | **316.0 s / 244.0 s / 72.0 s** (overhead = checkout 5 s + Start Postgres 29 s + setup node 13 s + ci-test-db 35 s + posts; example run `51979388639`, shard 1) |
| Shard job failures by shard (non-cancelled) | 1:3, 2:2, 3:4, 4:1; 9 runs with any shard failure |

Read-out: Clinic's LPT plan is already balanced (max/mean P50 1.14 vs provider's hash plan 1.106 at the Jest level, yet Clinic's weights cover only 289 of 344 files). The dominant Clinic wall is waiting, not shard length: run span P50 16.57 min against 6.17 min max shard. Therefore for Clinic the adaptive question is mostly **runner-minutes and concurrent slots**, not adding more shards.

---

## 5. Derived model for 2 / 3 / 4 parallel jobs (DERIVED from measured inputs; not a CI run)

**Method.** From run `51942979368` (main push 2026-12-26T11:45:01Z, job `160604122655`, 124 suites, 31 per shard, successful) per-suite durations were reconstructed from the `PASS integration test/...` timestamps inside the 4 shard groups; the per-shard sums equal Jest's reported `Time` exactly (162.229 / 159.343 / 185.462 / 149.210 s = 656.2 s). Jest 30.5.2's default `shard()` was reproduced (sha1 of the path relative to `rootDir`, sort by hash hex, slice sizes ceil for the first `n % N` shards, floor for the rest); the hash-4 partition matched the four sets of files observed in the log **4/4**, which validates the method. LPT = greedy longest-processing-time assignment with a deterministic path tie-break (the same rule as `scripts/ci/shard-tests.mjs`).

| Parallel legs N | Jest hash partition file counts | Hash jest sums (s) | Hash max (s) | Hash max/mean | LPT max (s) | LPT max/mean |
|---:|---|---|---:|---:|---:|---:|
| 2 | 62 / 62 | 321.6 / 334.7 | **334.7** | 1.020 | 328.1 | 1.000 |
| 3 | 42 / 41 / 41 | 220.3 / 234.3 / 201.7 | **234.3** | 1.071 | 219.1 | 1.001 |
| 4 | 31 / 31 / 31 / 31 | 162.2 / 159.3 / 185.5 / 149.2 | **185.5** | 1.130 | 164.1 | 1.000 |

Measured same-run summaries for N=4 were 173 / 170 / 199 / 160 s (process overhead 10.7–13.5 s over Jest Time), i.e. the model's hash-4 max plus process overhead reproduces the measured 199 s max. Note that the **hash partition for N=2 and N=3 is a different assignment**, not a merge of today's 4 shards; hence the projections for 2 and 3 are DERIVED/ESTIMATE until real runs exist. The LPT rows show the ceiling of timing-balanced assignment (perfect balance on this single run).

**Projected integration-job wall and runner-minutes** (population P50 inputs from the 108 successful after-W286 jobs: Jest phase sum 771 s, hash-4 max shard 214.5 s, non-Jest overhead P50 55 s, script tests P50 5 s attached to one leg; hash ratios above; ESTIMATE, excludes runner pickup queue):

| Mode | Integration wall (min) | Runner-minutes | Wall vs current | Runner-min vs current | Postgres containers per run | Postgres init runner-min (P50 16 s each) |
|---|---:|---:|---:|---:|---:|---:|
| **N=1, current sequential in one job (MEASURED P50)** | **14.05** | **14.05** | — | — | 1 | 0.27 min |
| N=2 parallel jobs, Jest hash | 7.55 | 14.77 | −46% | +5% | 2 | 0.53 min |
| N=3 parallel jobs, Jest hash | 5.59 | 15.68 | −60% | +12% | 3 | 0.80 min |
| N=4 parallel jobs, Jest hash | 4.58 | 16.60 | −67% | +18% | 4 | 1.07 min |
| N=2 parallel jobs, LPT weights | 7.42 | 14.77 | −47% | +5% | 2 | 0.53 min |
| N=3 parallel jobs, LPT weights | 5.28 | 15.68 | −62% | +12% | 3 | 0.80 min |
| N=4 parallel jobs, LPT weights | **4.21** | 16.60 | −70% | +18% | 4 | 1.07 min |

How to read the table:
- Every extra leg repeats the fixed per-job cost (checkout, container init, prepare/cache restore, prisma generate, readiness, stop): that is why runner-minutes rise even though the Jest work is unchanged. The P95 `prepare` tail (135.8 s) can raise the N=4 wall by up to ~1.5 min over this P50 projection; a cache miss on all four legs is the worst case.
- The scripts (5 DB test files) are currently inside the same job: attach them to one leg (adds its P50 5 s / P95 33 s / max 38 s) or run them as a separate job. They must not be dropped.
- The projection covers the **integration job only**. Run-level wall also contains runner pickup wait (integration job start delay after W286: P50 237 s, P95 1,121 s, max 1,650 s, n=125) and the other jobs; saving ~10 min of integration execution does not guarantee an equal run-wall gain when the queue is the bottleneck (shared account cap risk R1 from earlier audits). This is exactly why the benchmark must measure run wall and queue, not only job duration.
- DB-related runner cost (service container 16 s × N + throwaway DB create/migrate/drop ~2.6–3 s × N) is small in wall terms but grows linearly with N; it is included in the measured overhead for service containers and inside the Jest phase for per-shard DBs.

---

## 6. The real benchmark: what it needs and what would be measured (PLANNED; NOT RUN)

**Why no benchmark run was made here.** (1) Workstream B is docs-only first and the CI queue is busy (STEER). (2) A 2/3/4-parallel run requires editing provider-services `.github/workflows/ci.yml` (matrix + aggregate + leg naming) — a code/policy change needing its own implementation PR, risk-3 review where it changes CI policy/selector logic, and coordinator merge order. (3) Zero-spend: provider-services is a public repo on standard hosted runners, so there is no billing change, but extra parallel legs still load the shared 20-concurrent-job account cap; the coordinator should open a measurement window. (4) This note did not run the full suite locally either: that needs `bootstrap.mjs` vendored builds + `npm ci` + a Postgres container; deliberately not done on the shared workstation. What **was** measured is the current sequential mode from 467 existing runs plus the isolated local DB timing.

**Configurations to run (all on one known-good `main` SHA, `workflow_dispatch` on a benchmark branch, no skip token, exact-head gate before any merge):**

| Config | CI shape | Jest invocation per leg | Purpose |
|---|---|---|---|
| `seq-1` | today's job, N=1 (low-resource mode) | `npm run test:integration -w apps/api` (4 sequential shards in-job) | control; must reproduce current 14.05 min P50 |
| `par-2-hash` | matrix 2 legs, each own Postgres 18 service | `npm run test:integration -w apps/api -- --shard=${i}/2` | first parallel step |
| `par-3-hash` | matrix 3 legs | `--shard=${i}/3` | intermediate |
| `par-4-hash` | matrix 4 legs | `--shard=${i}/4` | parity with Clinic-style 4-way |
| `par-4-lpt` (optional second PR) | matrix 4 legs driven by measured weights | `jest --runTestsByPath <files of shard i>` (or a `SHARD_PLAN` env) | isolate partition rule from parallelism |
| `low-1` if the workflow gains a variable | force `INTEGRATION_SHARDS`/count = low-resource | same as `seq-1` | verify the low-resource switch |

Each leg keeps its own Postgres 18 service on `5433` (safe: each job gets its own VM/container), its own throwaway `kiorly_platform_test_<pid>_<ts>` database, `prisma7 generate`, and the 5 DB script tests attached to exactly one leg (or a separate job). The job that preserves the existing check contract is an always-running aggregate named/needing as today so `ci-required` still needs `integration`; `ci-required` stays the only required check name; an aggregate fails unless all N legs succeeded; coverage is proved by comparing the union of leg file lists with `jest --listTests` at the exact head (124 suites at the 26 Dec tree) — no missing, no duplicate, no extra. A skipped/absent leg must fail the aggregate (negative fixture), like Clinic's `ci-test-aggregate` tests.

**Protocol (pre-registered, so the result cannot be cherry-picked):**
- n ≥ **10 first-attempt runs per configuration** on the same SHA, alternating `seq-1` with each parallel config in the same hours to share runner-load conditions; record warm vs cold cache separately (libs cache hit/miss by `prepare` timing, as in prior baselines). Minimum 3 configurations × 10 = 30 dispatches; the window ends when the n is reached or 48 h pass, whichever first; all runs listed by ID.
- Per configuration record, from the jobs API and logs: **integration wall** = earliest leg job `started_at` → last leg job `completed_at` (plus aggregate), and **run wall** = run `created_at` → last job `completed_at`; **runner minutes** = Σ(`completed_at`−`started_at`) over all integration legs + aggregate; **queue** = job `started_at`−`created_at` per leg; **DB startup** = `Initialize containers` step and `pg-ready` step per leg, plus the local create/migrate proxy; **shard balance** = per-leg Jest seconds, max/mean, slowest leg; **correctness** = suites/tests counts per leg, union = `--listTests`, failed tests; **flake** = first-attempt failures that pass on a rerun of the same SHA, and per-test failure signatures across runs.
- **Pre-registered adoption rule (extend prior deepseek AH-V10 §5.2):** adopt count K only if (a) P95 integration-job wall improves ≥ 10% vs `seq-1` on the same SHA/window, (b) runner-minutes increase ≤ 25% over `seq-1` (the table's +18% for N=4 fits; the measured numbers decide), (c) no confirmed flake and no new failure class versus `seq-1` at the achieved sample, (d) coverage diff is empty and the aggregate negative tests pass, and (e) run-wall P95 does not regress. Otherwise keep the current count; revisit with new measurements.
- The clock and counters follow the Phase C pattern (append-only JSONL events: `{v, type:'shard-bench', ts, run_id, head_sha, config, n, wall_s, runner_min_s, db_init_s, leg_seconds[], outcome}`); a small `stats` script prints the table. No new always-on service; no paid runner.

**What the benchmark would settle that is not measurable now:** actual 2/3 hash wall (our 2/3 numbers are derived from a single-run per-file model), cache miss cost when 4 legs start together, queue pickup with 4× concurrency under the account cap, cold-run reliability, and a test-level flake rate with a real denominator (requires per-leg JUnit/JSON artifacts; not produced today).

---

## 7. Design proposal (PLANNED — nothing implemented here)

### 7.1 One deterministic planner, two consumers

Extend the existing Clinic planner rather than write a second one: move the pure `weigh` / `partition` / `verifyCoverage` functions of `scripts/ci/shard-tests.mjs` into a pinned workspace CI-library helper (e.g. `.github/actions/test-shards` or `.github/scripts/shard-plan.mjs` with a `plan`/`verify` CLI, unit tests run by `ci-library-selftest.yml`). Keep the Clinic script as a thin wrapper so existing calls and tests (`scripts/ci/shard-tests.test.mjs`) stay green. Inputs: the test-file manifest from the project at the head (Clinic: glob; provider: `jest --listTests` JSON), a weights map with provenance (`{file: ms, measured_at, run_id}`; new/renamed files fall back to a conservative size-scaled estimate as Clinic does; weights refreshed from a rolling median of the last stable main runs rather than a hand-edited snapshot), and `--total N`. Output: per-shard file lists + a plan manifest (SHA-256 of the sorted manifest) uploaded as an artifact by each run. Failure modes fail closed to the full suite in one job (never silently drop a file); `--verify` asserts union = manifest, no duplicates, no empty shard.

### 7.2 Provider Services integration matrix (preserves every check)

- Add `strategy.matrix.shard: [1..N]` to a new job `integration-leg` (or keep the matrix job named `integration` and add an aggregate named `integration-gate`), each leg `runs-on: ubuntu-latest`, own Postgres 18 service, `timeout-minutes` unchanged (60) and steps identical to today's integration job with `npm run test:integration -w apps/api -- --shard=${{ matrix.shard }}/${{ inputs.integration_shards }}` (or the planner's `--files` plan); the five DB scripts run on leg 1 only (or in a separate `integration-scripts` job needed by the aggregate).
- Add an always-running aggregate job named **`integration`** (`if: always()`, `needs: [integration-leg]` or the matrix legs) whose only pass condition is: every leg result is `success` (a skipped, cancelled, missing or failed leg fails it), mirroring the workspace `aggregate` action / Clinic `ci-test-aggregate`. `ci-required` keeps its `needs` entry `integration`; required check name `ci-required` is unchanged; draft-PR and docs-only polarity unchanged.
- No tests, assertions, timeouts, environment gates or secrets change. Each leg gets its own DB; no shared database.
- The default after adoption is whatever the benchmark selects (expected 4 from the estimate, but it is not decided here).

### 7.3 Adaptive count and the sequential low-resource mode

- **Single source of truth for N:** one workflow input / repository variable (`integration_shards` on `workflow_dispatch`; `CI_INTEGRATION_SHARDS` repository variable for automatic runs; value `auto` or an integer 1..4). The workflow passes the resolved N to both the planner verification and the matrix (`strategy.matrix.shard` generated from JSON `[1..N]`), so plan and execution can never disagree.
- **Sequential low-resource mode = N=1, ONE runner job, all shards sequentially inside it** — i.e. exactly today's provider behaviour (`INTEGRATION_SHARDS=4` default in one job, or 2/3 inside one job if desired). It is *not* `INTEGRATION_SHARDS=1` single-process (the old W286 setup that grew a ~4.8 GB heap and produced connection-timeout flakes); the low-resource switch must never collapse to one Jest process. Clinic's equivalent is one job running all four LPT groups sequentially (`--total 1` is already supported inside `shard-tests.mjs`; the workflow currently hard-codes 4 and needs the input).
- **`auto` policy (PLANNED, deterministic, auditable):** resolved from the event and one explicit capacity variable, with no external service: e.g. `pull_request` + capacity `normal` → N=4 (after benchmark proof); `push`/main → N=4; capacity `low` (coordinator sets the repository variable under account pressure or low-resource hours) → N=1 sequential; N=2/3 available as explicit intermediate values. A later optional signal (recent integration-job queue wait P50 from the jobs API) may choose 2 vs 4, but only after the benchmark shows the queue effect; no automatic load-sensing is proposed now. The resolved N and the plan hash are written to the run summary and a small artifact (no secrets), so every run states which mode it used. Whatever N is chosen, the tests executed are identical — count changes latency and runner-minutes, never coverage.
- **Clinic:** keep default 4 (measured max/mean 1.14, runner-min 21.56); expose the same `integration_shards` input/`auto|1..4` with N=1 sequential low-resource mode. Trade-off from measured components (ESTIMATE): N=1 ≈ 17.5 min integration wall but ≈17.5 runner-min and 1 concurrent job; N=2 ≈ 9.3 min / 18.7 runner-min / 2 jobs; N=4 measured 6.17 min max shard / 21.1 runner-min / 4 jobs. Adaptive policy for Clinic should prefer lowering N when the queue/account is the bottleneck (run span P50 16.57 min vs 6.17 min shard) and keep 4 only when PR latency is the priority. Refresh the weight map for the 55 unweighted files so the LPT balance claim keeps holding as the tree grows.

### 7.4 Evidence ledger and guardrails

- Add a `shard-bench` record type (separate ledger file or separate `shard-bench-ledger` branch, same append-only/clock/stats/stats-readiness shape as Phase C; Phase C files and its selector untouched; sharding is not selective execution so it is outside Phase C's gate).
- **Negative tests required before any adoption:** missing leg / skipped leg / cancelled leg → aggregate fails; one file in zero or two shards → `--verify` fails; new test file not in weights → included (fallback) and not dropped; `--total N` changes keep union = `--listTests`; exact-head gate green on the adoption PR; check names unchanged (`ci-required` provider; `CI test / CI test` + `ci-required` Clinic).
- **Review:** risk-3 with two distinct reviewers for the CI policy/selector-logic PRs (count policy, aggregate semantics); docs/analysis itself needs no gate. No required check, no timeout, no test and no merge rule is weakened by any step proposed.

---

## 8. Risks, limits, open questions

1. **Runner-minutes and account cap:** N=4 costs about +18% integration runner-minutes (ESTIMATE 16.6 vs 14.05) and 4 concurrent jobs versus 1; if the shared 20-job cap is saturated, more parallel jobs can lengthen the queue more than they shorten the job. Must be measured on run wall + queue in the benchmark; the low-resource sequential mode is the escape hatch.
2. **Cache/prepare variance:** prepare P50 30 s but P95 135.8 s after W286; a cold libs cache on all N legs at once multiplies both wall and runner-min. The benchmark must separate cold/warm cohorts.
3. **Weight freshness / model scope:** 55 of 344 Clinic files lack measured weights; provider has no weights at all yet; the per-file model comes from one 124-suite run on 26 Dec. LPT gains are therefore estimates until measured; new suites grow the tree (109 → 124 over the window).
4. **Flake denominator:** no per-test JUnit artifact exists; only run/job-level and rerun evidence is available; a claimed flake-rate improvement must await per-test result artifacts.
5. **Before/after attribution:** other CI changes landed in the after window; the W286 improvement is descriptive.
6. **Exact-head and merge:** provider-services has no server-side branch protection (adoption matrix); the exact-head gate is procedural. Benchmark runs must be green on the exact head that would merge; skip-token pushes are not acceptance.
7. **Local DB measurement** is Docker Desktop on an Apple Silicon Mac with a warm image; not comparable in absolute seconds to a cold ubuntu-latest service container (CI-measured 16 s P50 for container init). It only supports the ~3 s per-shard create+migrate estimate.

---

## 9. What remains (next steps, in order)

1. **Decision by coordinator** on a provider-services benchmark window: benchmark branch/PR with the matrix + aggregate (code; risk-3 review if it touches required-check policy), `workflow_dispatch` runs for `seq-1`, `par-2`, `par-3`, `par-4` (and LPT if wanted), n ≥ 10 each, using the protocol in §6. Nothing in this note was run.
2. **Workspace CI library PR** (optional first slice): extract the planner (`plan`/`verify` + tests) with a pinned version; consumer pin bumps follow. No existing repo pin is changed by this note.
3. **Provider-services adoption PR** only after the benchmark meets the pre-registered rule: matrix legs + aggregate `integration` + `integration_shards` input/variable + low-resource N=1; keep `ci-required`, timeouts, tests and DB isolation.
4. **Clinic PR**: add `integration_shards` input (`auto|1..4`, default 4) wired to one source for matrix and `--verify`; add low-resource one-job sequential mode; refresh `shard-weights.json` for the 55 missing files; keep aggregates/negative tests green. Risk-3 review for CI policy/selector logic.
5. **Ledger**: add `shard-bench` records/stats following Phase C; revisit the selected count with measured P50/P95, runner-min, DB startup and flake counters when durations drift.
6. **No claim** on Missed-regression / selective execution / Phase C readiness is made or advanced by sharding work.

---

## 10. Appendix — reproduction and sources

- Provider-services data: GitHub REST `GET /repos/mshall/kiorly-provider-services/actions/workflows/ci.yml/runs?created=2026-12-14..2026-12-27` (467 runs), `GET .../actions/runs/{id}/attempts/{attempt}/jobs` per run (latest attempt for the rerun runs, plus attempt 1 for the 6 `run_attempt>1` runs), `GET .../actions/jobs/{job_id}/logs` for 135 integration jobs. Run IDs: all in `/tmp` during analysis; key ones listed in the evidence JSON (`provider_services.failures`, `flakes`, `shard_model_derived.run_id`). Snapshot time 2026-12-26 ~17:40Z; newest run created 2026-12-26T12:02:00Z.
- Clinic data: `GET /repos/mshall/kiorly-clinic/actions/workflows/ci-test.yml/runs?created=2026-12-21..2026-12-27` (437 runs) and jobs for all; 4-shard cohort = runs created 2026-12-24T00:00Z–2026-12-27T00:00Z with 4 completed shard jobs (297 runs); `shard-tests.mjs --verify` output quoted in §3.1.
- Local DB: `docker run postgres:18` on `127.0.0.1:55433`, PostgreSQL 18.7, n=5; each sample `CREATE DATABASE` → apply `apps/api/prisma/migrations/*/migration.sql` (8 files, 0.4–234 KB) with `psql -v ON_ERROR_STOP=1` → `DROP DATABASE ... WITH (FORCE)`; container removed after the measurement.
- Prior context used, not re-measured: `_docs/ci-speed/CI_SPEED_LOG.md` (26 Dec review: provider integration 16.9 min P50 main / 14.3 PR before W286; shard recommendation 6–8 min), `_docs/ci-speed/deepseek-ah-v-velocity-baseline-2026-12-23.md` §5.2/§5.4 (dynamic sharding proposal; provider 2/3/4/6 benchmark recommendation), `_docs/ci-speed/W495_PHASE_C_RECORDER_2026-12-26.md` (Phase C recorder), `_docs/ci-cd/V222_REPOSITORY_ADOPTION_MATRIX_2026-12-27.md` (W865), `_docs/ci-cd/V222_SMART_DOCS_CI_DESIGN_2026-12-27.md` (W866, same V22.2 family).

**Labels recap:** §3 CODE-READ; §4 MEASURED (except the LOCAL_DOCKER rows marked); §5 DERIVED/ESTIMATE; §6–§7 PLANNED/NOT BUILT; §8 UNVERIFIED where stated. Nothing in this note was built, deployed, flagged or verified in CI beyond reading existing green runs.
