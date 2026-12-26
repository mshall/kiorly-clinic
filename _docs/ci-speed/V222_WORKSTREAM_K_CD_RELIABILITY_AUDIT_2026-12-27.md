# V22.2 workstream K — CD (deploy/release) performance and deployment reliability audit

**Date:** 2026-12-27 (data collected 2026-12-26 17:39Z–17:49Z). **Author:** DeepSeek (`v22-2-k-cd`), coordinator `claude-coordinator` via lead, STEER `20261226T1735Z`.
**Mode:** audit first, docs-only. No workflow, script, settings, secret, flag, gate or deployment was changed; no TEST/LIVE/AWS call was made. GitHub Actions API reads only.
**Companion evidence:** `_docs/ci-speed/V222_WORKSTREAM_K_CD_RELIABILITY_AUDIT_2026-12-27.evidence.json` (all aggregates, per-workflow values, failure taxonomy, sampling metadata).
**Evidence labels:** MEASURED = GitHub API read at collection time, n and window stated · CODE-READ = committed file on the default branch · STATIC = read without running · UNVERIFIED = not observed · ESTIMATE = derived, labelled · DOC-READ = vendor documentation, not exercised here. UNVERIFIED and ESTIMATE are never reported as facts.

---

## 1. Scope, sources and method

**Repos in scope (13):** kiorly-clinic, kiorly-marketplace, kiorly-account, kiorly-pharmacy, kiorly-lab, kiorly-radiology, kiorly-dental, kiorly-provider-services, kiorly-backend-components, kiorly-provider-sites, kiorly-workspace, kiorly-contracts, kiorly-ui-components. Other `mshall/kiorly-*` repositories have no deploy/release/publish workflow (checked via `repos/{r}/contents/.github/workflows`; excludes archived/empty).

**CD workflow selection (CODE-READ on default branch):** every `.github/workflows` file whose name starts with `deploy`, `release`, `publish` or is `cutover-brand-test`, `live-release`, `commerce-kernel-release`, `kx-test-release`; excluded self-test and dry-run files. **31 workflow files** (10 of them OpenTofu staging/production files) were selected. 16 had at least one run in the window; **15 had zero runs** (section 7).
- `kiorly-workspace/.github/workflows/kx-test-release.yml` is a reusable `workflow_call` workflow; it has zero direct runs and is called by the product deploy workflows. Its runs appear under the caller repo.
- Workflows are read at the default branch state fetched at snapshot (workflow files are live objects; early-window runs may have used earlier versions; e.g. Clinic deploy switched from push-trigger to `workflow_dispatch` around 2026-12-16T01:23Z — MEASURED by event mix).

**Window:** `2026-11-26T18:00:00Z` ≤ `run.created_at` < `2026-12-26T18:00:00Z` (30 days). The `Deploy to kx-test` workflow in the six product repos only started on 2026-12-06T20:1xZ, so its effective window is ~20 days (stated wherever it matters).

**API collection (read-only):**
1. `GET /repos/mshall/{repo}/actions/workflows` and `/actions/workflows/{file}/runs?created=...` — paginated lists for the 31 selected workflows; the marketplace `deploy-kx-test.yml` list (1,940 runs) was fetched in eight 4-day slices because the endpoint caps a single query at 1,000 runs. Raw run lists hashed: evidence `meta.methods.raw_run_hash_sha256`.
2. `GET /repos/mshall/{repo}/actions/runs/{id}/jobs?per_page=100` — job detail for **612 runs**: all 290 non-skipped runs of the 10 workflows with full coverage plus a **systematic sample** (every kth non-skipped run sorted by `created_at`) of the six high-volume product deploy workflows: marketplace 54 of 482 (k=9), account 54 of 161 (k=3), pharmacy 47 of 139 (k=3), lab 58 of 115 (k=2), radiology 54 of 108 (k=2), dental 55 of 109 (k=2). Skipped runs have no jobs and were not fetched; cancelled runs often return an empty job list and count in the denominator only.
3. `GET /repos/mshall/{repo}/actions/jobs/{job_id}/logs` — logs for 54 failed deploy/build/release jobs and 22 longest successful release jobs (for lock-wait lines).

**Definitions (same as V22.2 adoption matrix W865, so figures are comparable):**
- **Wall** = `(updated_at − run_started_at)` in minutes for the latest attempt, success+failure unless stated (R-7 linear-interpolation percentiles).
- **Failure rate (S+F)** = failure ÷ (success + failure); **failure rate (non-skipped)** also given.
- **Queue** = `job.started_at − job.created_at` in seconds, measured at job level only. Run-level `run_started_at − created_at` is **0 s** for every attempt-1 run by construction and is **not** used as a queue measurement. Job-level queue includes runner-pool wait and (for the release job) the wait after `needs: build-push`; it is the wait between a job being created and a runner starting it.
- **Retry** = `run_attempt > 1`. A rerun overwrites the run conclusion/timestamps, so an earlier failed attempt's outcome is not observable from the run list; the retry count is a lower bound on remediation reruns.
- **Wait inside a step** (S3 lock polling, SSM apply polling, HTTP smoke retries) is inside job duration and cannot be separated by the API alone; it was measured from logs where log lines were present (section 4).

**What is NOT measured / limits:** billable runner minutes per workflow (not fetched); GitHub's internal runner queue assignment; the cause of failures whose logs are truncated (`Error truncated` at `docker compose pull`, section 5.4); memory/CPU of hosts; anything on LIVE (no LIVE deploy ran in the window: `live-release.yml` has 0 runs and is inert until a `live:<product>` target is registered — CODE-READ). No before/after improvement is claimed: these are **BEFORE** baselines only.

---

## 2. Baseline at a glance (all values MEASURED unless labelled)

### 2.1 Run-level, 30-day window (`created_at`; complete enumeration)

| Repo | Workflow (file) | Runs | Skipped | Non-skipped completed | S / F / C | In prog. | Fail rate S+F | Wall P50 / P95 (min, S+F, n) | Retries (`attempt>1`) |
|---|---|---:|---:|---:|---|---:|---:|---|---:|
| clinic | Deploy to AWS (`deploy-aws.yml`) | 183 | 0 | 183 | 104 / 33 / 46 | 0 | 24.1% | 25.2 / 38.9 (n=137) | 1 |
| clinic | Deploy Demo test env (`deploy-aws-demo.yml`) | 19 | 0 | 19 | 16 / 3 / 0 | 0 | 15.8% | 13.6 / 17.8 (n=19) | 0 |
| marketplace | Deploy to kx-test (`deploy-kx-test.yml`) | 1940 | 1458 | 481 | 251 / 42 / 188 | 1 | 14.3% | 11.2 / 19.4 (n=293) | 4 |
| marketplace | Deploy kx-test services (`deploy-kx-test-services.yml`) | 5 | 0 | 5 | 3 / 1 / 1 | 0 | 25.0% | 5.4 / 6.8 (n=4) | 0 |
| account | Deploy to kx-test (`deploy-kx-test.yml`) | 389 | 228 | 161 | 119 / 14 / 28 | 0 | 10.5% | 4.5 / 21.0 (n=133) | 0 |
| pharmacy | Deploy to kx-test (`deploy-kx-test.yml`) | 333 | 194 | 139 | 122 / 13 / 4 | 0 | 9.6% | 5.5 / 11.7 (n=135) | 0 |
| lab | Deploy to kx-test (`deploy-kx-test.yml`) | 290 | 175 | 115 | 98 / 13 / 4 | 0 | 11.7% | 5.9 / 11.7 (n=111) | 1 |
| radiology | Deploy to kx-test (`deploy-kx-test.yml`) | 255 | 147 | 108 | 101 / 7 / 0 | 0 | 6.5% | 3.6 / 10.5 (n=108) | 0 |
| dental | Deploy to kx-test (`deploy-kx-test.yml`) | 248 | 139 | 109 | 98 / 10 / 1 | 0 | 9.3% | 3.4 / 13.4 (n=108) | 0 |
| provider-services | Deploy to kx-test (`deploy-kx-test.yml`) | 46 | 0 | 46 | 32 / 12 / 2 | 0 | 27.3% | 7.2 / 16.7 (n=44) | 1 |
| provider-sites | Deploy to kx-test (`deploy-kx-test.yml`) | 7 | 1 | 6 | 1 / 5 / 0 | 0 | 83.3% | 13.9 / 18.6 (n=6) | 0 |
| backend-components | `release-platform-artifact.yml` | 12 | 0 | 12 | 9 / 3 / 0 | 0 | 25.0% | 3.2 / 6.4 (n=12) | 0 |
| backend-components | `release-schema-source.yml` | 4 | 0 | 4 | 2 / 2 / 0 | 0 | 50.0% | 1.5 / 1.6 (n=4) | 0 |
| contracts | `publish.yml` | 1 | 0 | 1 | 0 / 1 / 0 | 0 | 100% | 0.9 / 0.9 (n=1) | 0 |
| contracts | `release.yml` | 5 | 0 | 5 | 5 / 0 / 0 | 0 | 0% | 0.9 / 1.2 (n=5) | 0 |
| ui-components | `release.yml` | 9 | 0 | 9 | 8 / 0 / 1 | 0 | 0% | 1.1 / 2.9 (n=8) | 0 |
| **All 16 active workflows** | | **3746** | **2342** | **1403** | **969 / 159 / 275** | **1** | **14.1%** | — | **7 (0.19%)** |
| **6 kx-test product deploys** | | **3455** | **2341** | **1113** | **789 / 99 / 225** | **1** | **11.1%** | — | **5** |

**How to read the failure-rate column:** Clinic `Deploy to AWS` includes 28 runs where the *pre-deploy CI gate* failed and the deploy never ran; its deploy job succeeded 104 times, failed 6 (5 ended as run failure, 1 was in a run later cancelled) and was skipped 33 / cancelled 39 / absent 1. `Deploy to kx-test` failure rate counts failures only where a build or release actually ran. Skipped runs are not failures.

### 2.2 Job-level (sample/full; 612 runs; n is jobs that actually ran)

| Repo / workflow | Job | n | Job duration P50 / P95 (min) | Queue P50 / P95 / max (s) | Jobs waiting >60 s | Jobs waiting >300 s |
|---|---|---:|---:|---:|---:|---:|
| clinic / deploy-aws | Detect deploy scope | 182 | 0.1 / 0.2 | 2 / 151 / **3301** | 20 | 3 |
| clinic / deploy-aws | CI test (aggregate) | 150 | **14.9 / 22.9** | 2 / 132 / 2448 | 19 | 2 |
| clinic / deploy-aws | deploy | 149 | 10.4 / 13.1 | 2 / 77 / 808 | 11 | 2 |
| clinic / deploy-aws-demo | deploy-demo | 19 | 12.9 / 15.1 | 39 / 362 / 777 | 5 | 2 |
| marketplace / deploy-kx-test | build-push | 34 | 7.3 / 9.5 | 5 / 448 / 1331 | 8 | 2 |
| marketplace / deploy-kx-test | release / release | 33 | 2.9 / 3.7 | 7 / **624** / 1253 | 9 | 4 |
| account / deploy-kx-test | build-push | 46 | 1.3 / 1.6 | 9 / **572** / 1140 | 15 | 7 |
| account / deploy-kx-test | release / release | 44 | 1.5 / 4.2 | 11 / 422 / 1143 | 18 | 4 |
| pharmacy / deploy-kx-test | build-push | 46 | 2.3 / 2.8 | 5 / 129 / 176 | 8 | 0 |
| pharmacy / deploy-kx-test | release / release | 44 | 1.9 / 2.8 | 7 / 178 / 476 | 10 | 1 |
| lab / deploy-kx-test | build-push | 55 | 2.5 / 3.0 | 5 / 149 / **1836** | 8 | 1 |
| lab / deploy-kx-test | release / release | 54 | 2.0 / 4.9 | 8 / 203 / 349 | 6 | 1 |
| radiology / deploy-kx-test | build-push | 54 | 0.7 / 0.8 | 11 / 324 / 818 | 14 | 3 |
| radiology / deploy-kx-test | release / release | 52 | 2.1 / 3.3 | 20 / 138 / 903 | 11 | 2 |
| dental / deploy-kx-test | build-push | 55 | 0.7 / 0.8 | 14 / 198 / 1827 | 16 | 2 |
| dental / deploy-kx-test | release / release | 54 | 1.8 / 4.6 | 12 / 241 / 254 | 18 | 0 |
| provider-services / deploy-kx-test | build-push | 46 | 2.6 / 5.1 | 5 / 154 / 468 | 9 | 1 |
| provider-services / deploy-kx-test | release / release | 32 | 2.5 / **20.8** | 20 / 164 / 461 | 7 | 1 |
| provider-services / deploy-kx-test | migrate | 9 | 4.9 / 5.6 | 5 / 240 / 267 | 2 | 0 |
| provider-sites / deploy-kx-test | build | 6 | 1.5 / 2.0 | 108 / 390 / 456 | 3 | 1 |
| provider-sites / deploy-kx-test | release / release | 4 | 13.1 / 13.8 | 48 / 76 / 80 | 1 | 0 |
| backend-components / release-platform-artifact | build / publish | 12 / 9 | 1.7 / 2.0 · 0.2 / 0.4 | 56 / 144 / 185 · 34 / 196 / 197 | 6 · 4 | 0 |
| backend-components / release-schema-source | build / publish | 4 / 2 | 0.2 / 0.3 · 0.2 / 0.2 | 55 / 89 / 92 · 34 / 48 / 49 | 2 · 0 | 0 |
| contracts / release | release | 5 | 0.7 / 0.8 | 7 / 26 / 31 | 0 | 0 |
| ui-components / release | release | 9 | 0.5 / 0.6 | 20 / 137 / 146 | n/a | n/a |

Full job tables (including `CI web`, shard jobs, failure-step names, `start_offset_from_run_start`) are in the evidence file `job_level[]`.

---

## 3. Where deploy time goes

### 3.1 Clinic `Deploy to AWS` — two regimes in one window (MEASURED)

The workflow was auto-triggered on main pushes until **2026-12-16T01:23:50Z** (last `push` run); after that it is `workflow_dispatch` only (`concurrency.group: deploy-aws`, `cancel-in-progress: false` — CODE-READ). The 30-day window mixes the two regimes; both are shown.

| Regime | Runs | S / F / C | Deploy job: success / failure / skipped / cancelled | Wall P50 / P95 (S+F) | Deploy job P50 / P95 when successful |
|---|---:|---|---:|---:|---:|
| 30d all | 183 | 104 / 33 / 46 | 104 / 6 / 33 / 39 (+1 absent) | 25.2 / 38.9 min (n=137) | 11.1 / 13.1 min (n=104) |
| push-triggered (26 Nov–16 Dec) | 136 | 76 / 19 / 41 | 79 / 2 / 20 / 34 | 25.6 / 36.7 min (n=95) | 10.9 / 13.1 min (n=79) |
| workflow_dispatch (all 30d) | 47 | 28 / 14 / 5 | 25 / 4 / 13 / 5 | 24.0 / 43.8 min (n=42) | 11.3 / 13.0 min (n=25) |
| **manual-only regime (created ≥ 2026-12-17)** | **25** | **16 / 6 / 3** | **13 / 4 / 5 / 3** | **29.5 / 52.8 min (n=22)** | **11.6 / 13.2 min (n=13)** |

**Step-level, successful runs (MEASURED):** `Deploy (full)` P50 **11.2 min** (n=58, max 13.0); `Deploy (api)` P50 **10.0 min** (n=32); `Deploy (web)` P50 **0.8 min** (n=14); `Post-deploy smoke (health + login)` P50 0.1 min (n=104). Setup/checkout/credentials steps are seconds.

**Consequence 1 — the pre-deploy CI gate is the largest single component of a manual deploy run.** In 150 runs where the aggregate `CI test / CI test` job ran inside `Deploy to AWS`, its duration was P50 14.9 min / P95 22.9 min; the deploy job on success was ~10–11.6 min. Example dispatch run `50396697426` (18 Dec): wall 41.2 min, deploy job 12.7 min → ~28 min spent before the deploy job started (scope + CI test + queue). → **The same full test suite that `ci-required` already required on the PR is re-run inside every manual deploy** (CODE-READ: `deploy-aws.yml` `ci_test` uses the reusable `ci-test-reusable.yml` with integration + E2E; workstream F records the rebuild side). No gate is questioned here: the measurement shows *where the wait is*, not that the gate should be removed.

**Consequence 2 — 28 of the 33 failed runs (85%) ended in the pre-deploy CI gate, not in deploying.** Failing steps of the 28 `CI test / CI test` failures: `Integration tests (api)` 9, `Unit tests (api)` 9, `Typecheck (api + web)` 6, `Unit tests (web)` 1, `Initialize containers` 1, `Passport maintenance gate` 1, aggregate 1. The 6 deploy-job failures were: **launch-block refusal 3** (`51187153593` 22 Dec, `51310035075` 23 Dec, `51550813849` 24 Dec — last-line `LAUNCH BLOCK: REFUSED [GATED] target=clinic-live-pilot ... NO_GO`), **post-deploy smoke 2** (`47590638041` 6 Dec `Assistant chat smoke failed HTTP 403`; `50159325665` 17 Dec `Assistant context smoke failed HTTP 401 — API image may be stale`), plus the 6th deploy failure in run `45917078324` (failure in `Post-deploy seed (demo users)`; run later concluded cancelled).

**Consequence 3 — launch-block refusals are expensive because the guard runs after the full CI gate.** The three refused runs had wall **26.4 / 21.1 / 18.7 min**, while the deploy job ran only **0.5 / 0.5 / 0.7 min** and failed at the `Launch block` step before AWS credentials. Total ≈ **66 min of run wall spent on attempts that could not deploy**, because `deploy` `needs: [changes, ci_test, ci_web]` (CODE-READ). A preflight guard job before `ci_test` would fail these in under a minute — it must still block deployment, so this is a re-ordering of the same gate, not a weakening (design only; risk-3 review).

**Consequence 4 — a "success" run is not always a deploy.** Three `workflow_dispatch` runs concluded **success** while the `deploy` job was **skipped** (`49991776919` 17 Dec 0.2 min; `51309741967` 23 Dec 1.25 min; `51540444017` 24 Dec 0.25 min; verified job lists: only `Detect deploy scope` ran, every other job skipped). Two push runs on 14 Dec are the same pattern (5 in total in 30d). Mechanism (CODE-READ): for `workflow_dispatch`, `GITHUB_EVENT_BEFORE` is empty, so `scripts/detect-deploy-scope.sh` falls back to `BASE_SHA=HEAD^`; a docs/mailbox-only tip commit therefore classifies `skip`. The run conclusion shows green; the summary says nothing deployed. In the manual-only regime 3 of 25 dispatch runs (12%) were "success without a deploy". **This is the highest-severity reliability finding for people reading deploy status.**

### 3.2 `Deploy to kx-test` in the six product repos (shared reusable release)

All six call `mshall/kiorly-workspace/.github/workflows/kx-test-release.yml@<pinned workspace sha>` in a `release` job after a per-repo `build-push` job (CODE-READ). The reusable workflow: checkout workspace scripts → launch block → OIDC → `bash infra/tofu/deploy/scripts/gha-kx-test-release.sh --tag ... --smoke-url ...` → post-cutover `Smoke suite (kx-test)` (`scripts/kx-test-smoke.mjs`). `gha-kx-test-release.sh` takes the S3 create-only deploy lock (default wait 30 min, stale 40 min), runs a host-disk preflight via SSM, optionally image protection, calls `deploy.sh` (upload release tree, send SSM command, poll up to 90 × 10 s = 15 min, verify `state/test/applied` matches), HTTP smoke up to 36 × 10 s = 6 min per URL, and ClamAV/provider-scanner smokes via SSM (CODE-READ).

**Measured split on success:** marketplace build-push P50 7.3 min + release P50 2.9 min vs run wall P50 11.2 min (queue + overhead ≈ remainder). account 1.3 + 1.5 vs wall 4.5; pharmacy 2.3 + 1.9 vs 5.5; lab 2.5 + 2.0 vs 5.9; radiology 0.7 + 2.1 vs 3.6; dental 0.7 + 1.8 vs 3.4. **The release job's P95 (3.7–20.8 min) is far above its P50** because of waiting: runner queue before start, then the S3 lock / SSM polling inside `Release to kx-test host`.

**Measured lock waits (logs of longest successful release jobs; line `deploy lock held (...); waiting 20s (i/90)`):**
- dental run `47971491078`: **36 polls ≈ 12 min** of a 15.0 min release job (job `started 2026-12-08T02:32:56Z` → `02:47:58Z`).
- pharmacy run `50655117458`: **27 polls ≈ 9–12 min** of 11.9 min.
- lab run `48034402772`: **17 polls ≈ 5.5 min** of 8.4 min; lab `51716557685`: 11 polls of 6.0 min.
- account `48655498641`: 7 polls of 4.2 min; account `51732050400`: 6 polls of 4.2 min; marketplace `51761738136`: 2 polls of 4.1 min; radiology 4–6 polls of 3.4–4.2 min. (n=22 logs; 3 provider-services successes were 7.0–10.6 min with 0 lock polls — the time is inside `Release to kx-test host` SSM apply/smoke waits.)

**Actual waits permitted by code (CODE-READ, not all realised):** lock 30 min (`LOCK_WAIT_MINUTES` default 30 × 3 attempts × 20 s), host apply 15 min (`seq 1 90` × 10 s), per-URL smoke 6 min (`seq 1 36` × 10 s), plus disk preflight and clamd/scanner SSM waits (each `aws ssm wait command-executed`). **Realised example:** provider-services `51147153193` and `51162586805` (22 Dec) each waited **90/90 polls → `timed out waiting for deploy lock`** (33.2 min release jobs; `started` 19:22:45→19:52 and 20:36→21:09). Every poll logged `age=unknownm`; the stale-clear branch (`age >= 40`) never fired. That is a failed-release cost of ~30 min each and a lock-liveness defect (section 5.5).

**Provider-sites is different:** its `release / release` job runs 13.1–13.9 min (n=4) — inside `Release to kx-test host` 9.8–13.5 min — and it is **the least reliable CD in the fleet**: 1 success / 5 failures of 6 non-skipped runs (83.3% S+F). Logs: 1 `compat.rendererVersion is required` (release-protect compatibility manifest, `51734174224`), and 2 post-release smoke-suite failures (`14 pass, 2 fail ... answers while the Marketplace is held (S0)` — `51780890590`, `51784054288`), plus build failures (`51725530874` end-to-end gate fail, `51730449897` OIDC role assumed fail). Last successful run in the window: `51737539360` on 25 Dec 05:45Z. Whether the S0 hold was supposed to be in effect is a TEST-window question — flagged, not decided here.

---

## 4. Queue, wait and cancellations

### 4.1 Queue is job-level; run-level is 0 s everywhere (MEASURED)

For every attempt-1 run, `run_started_at − created_at = 0 s`. All queue measured here is `job.started_at − job.created_at`. Evidence of runner-pool pressure:
- **Clinic:** first job (`Detect deploy scope`) P95 151 s, **max 3,301 s (55 min)**; `CI test` max 2,448 s; `deploy` max 808 s. 20 of 182 scope jobs waited >60 s. The demo deploy job P95 362 s / max 777 s.
- **kx-test build jobs:** P95 129–572 s; maxima 1,140–1,836 s (account 1,140 s; marketplace 1,331 s; lab 1,836 s; dental 1,827 s; radiology 818 s; pharmacy 176 s). 8–16 jobs per repo wait >60 s.
- **kx-test release jobs:** P95 138–624 s; 6–18 jobs per repo wait >60 s (account 18 of 44 = 40.9%; dental 18 of 54 = 33.3%; marketplace 9 of 33 = 27.3%).

**Extreme, fully-measured case — account run `49041912279` (12–13 Dec):** created 23:45:39Z, concluded success 03:04:07Z → **198.5 min run wall**. `build-push` created 23:45:40Z, started **01:02:29Z = 76.8 min queue**, ran 1.3 min; `release / release` created 01:03:45Z, started **03:02:32Z = 118.8 min queue**, ran 1.6 min. Runner queue = **195.6 of 198.5 min (98.5%)**; actual job work 2.9 min. A second account run (`49002924074`) took 86.3 min: build queue 38.4 min, release queue 45.0 min. These are not CI-gate or lock waits: they are GitHub-hosted runner-slot waits, consistent with the account-wide 20-concurrent-job limit in the V11 cost/capacity model (CODE-READ there; attribution here is inferred from the job timestamps, not from GitHub internal data). Same day (12–13 Dec) shows a cluster of cancelled account/marketplace runs after 10–142 min pending — e.g. account `49046759091` created 12-13T00:38Z cancelled 03:01Z after **142.3 min** with jobs `[]`.

### 4.2 Cancelled-before-run and superseded pending runs (MEASURED buckets; mechanism CODE-READ)

Cancelled runs in the six kx-test product workflows: **225** (marketplace 188, account 28, lab 4, pharmacy 4, dental 1). Marketplace: 64 of 188 ended in ≤3 s, 41 in 3–60 s, 72 in 1–10 min, 11 >10 min. Account: 9 in 3–60 s, 13 in 1–10 min, 6 >10 min. Runs with `jobs: []` (sampled cancelled runs: marketplace 17 of 20, account 8 of 8) were cancelled while pending/queued.

**Mechanism (CODE-READ, DOC-READ):** all six workflows use a per-repo `concurrency.group` with `cancel-in-progress: false`; GitHub still cancels a **previously pending** run in the same group when a newer run becomes pending, while the running one continues. So the 188 marketplace cancels are the normal "newer main CI finished green → supersede the older pending deploy" path, not a human cancelling a deploy. This protects the running deploy but makes 39% of marketplace non-skipped runs (188/482) a cancelled wait. It also means **auto-deploy throughput is bounded by how fast the running deploy finishes**; pending runs are dropped, not queued FIFO.

Clinic `Deploy to AWS` cancellations: **46 of 183 (25.1%)**; 39 of them had the `deploy` job cancelled before it started (13 at `Detect deploy scope`, 26 during `CI test`); push regime 41/136 = 30.1% vs dispatch 5/47 = 10.6%. Same supersession mechanism within the single `deploy-aws` group (`cancel-in-progress: false`), plus manual cancels (not distinguishable from API).

### 4.3 Skipped runs dominate the kx-test run list (MEASURED)

2,341 of 3,455 runs (67.8%) in the six product `deploy-kx-test.yml` workflows are `skipped`; marketplace 1,458/1,940 = **75.2%**. All skipped runs are `workflow_run`-triggered; the job-level `if` only lets through `workflow_dispatch` or a triggering main CI run with `conclusion == success` (and `event` push/workflow_dispatch) — CODE-READ. Skipped runs execute no jobs (they consume run records/notifications, not runners). Only marketplace carries the `branches: [main]` filter on the `workflow_run` trigger; account, pharmacy, lab, radiology, dental do not (CODE-READ). `account` skipped 228/389 (58.6%), lab 175/290 (60.3%), pharmacy 194/333 (58.3%), radiology 147/255 (57.6%), dental 139/248 (56.0%).

### 4.4 Cross-repo serialization is on the S3 lock only — the shared concurrency-group name does not do it (CODE-READ)

Marketplace `deploy-kx-test.yml`, marketplace `deploy-kx-test-services.yml`, provider-services and provider-sites `deploy-kx-test.yml` all declare `concurrency.group: deploy-kx-test-platform` with comments like "one deploy at a time across products". GitHub concurrency groups are scoped to a repository (DOC-READ); the same literal group name in different repos does not serialise them. Cross-repo serialization is the S3 create-only lock `locks/gha-deploy.lock` in `gha-kx-test-release.sh`, taken only when the `release` job starts — so **builds run in parallel and queue on runners, then releases serialise on the lock**. That is the right place for safety (one release bundle at a time), but waiting builds already hold runners/runs. Provider-services is manual-only and uses the same group name as marketplace inside its own repo; no cross-repo blocking from the group.

---

## 5. Failures, retries and diagnostics

### 5.1 Failure taxonomy of the 31 release-stage failures in the job-level sample/full data (MEASURED from logs where readable)

| Classification | n | Notes |
|---|---:|---|
| Log truncated at `docker compose pull`; cause UNVERIFIED | **13** | `---Error truncated----` then `exit code 1`; the last visible lines are Docker pull progress (`Image … Pulling`, `Pulling fs layer`, `Downloading`). Includes marketplace 1, marketplace-services 1, account 1, pharmacy 2, lab 4, radiology 2, dental 2. |
| Post-release smoke suite failed (`N pass, M fail`) | 3 | pharmacy `51756925402` 16 pass / 4 fail / health-ready 502; provider-sites `51780890590`, `51784054288` 14 pass / 2 fail / S0-hold mismatch. |
| Release compatibility-manifest field required | 3 | provider-services `51699564262`, `51709812253`; provider-sites `51734174224` (`compat.rendererVersion is required`; others `compat.appVersion/dbSchema/apiContract is required`). |
| HTTP smoke retry exhausted (36 × 10 s) | 2 | account `49121292286`, `49140917182` — `smoke failed for https://passport.test.kiorex.com/.well-known/openid-configuration`. |
| Host disk preflight failed | 2 | pharmacy `47832402076`, radiology `47832408798` — `kx-test disk preflight failed (status=Failed)`, SSM payload `set: Illegal option -o pipefail` on `/bin/sh`. |
| S3 deploy lock timeout (90/90 polls, age=unknownm) | 2 | provider-services `51147153193`, `51162586805` (22 Dec). |
| SSM command timeout | 1 | lab `47705878184` — `document process failed unexpectedly: ipc messaging received timeout signal`. |
| SSM SendCommand AccessDenied | 1 | provider-services `51175721704` — `not authorized to perform: ssm:SendCommand` during disk preflight. |
| Host reported unexpected applied release | 1 | provider-services `51179624068` — `host reports release unknown applied, expected 20261222T215951Z-f82ad2ef`. |
| Provider scanner smoke failed | 1 | provider-services `51663964249`. |
| Protected-image digest changed by the copy | 1 | provider-services `51720865060`. |
| Log not fetched | 1 | lab `48584215806`. |

**Build-stage failures (not in the 31):** provider-services 4 of 46 `build-push` (OIDC assume-role; pinned-tag re-release validation ×2; Docker build fail), provider-sites 2 of 6 builds (E2E gate; OIDC credentials), marketplace 0 in sample, account 2 of 46 (build/sync step), pharmacy 1, lab 1, radiology 2 (buildx `invalid tag ...:refs/hea` on first day, launch guard missing module), dental 1 (same invalid tag), backend-components 3 of 12 platform-artifact builds (`Resolve and guard the source commit` ×2, inspect ×1) and 1 of 4 schema-source builds. Clinic 28 CI gate failures + 6 deploy-job failures (section 3.1), Demo 3 of 19 (`Early validation failed for change set`, OIDC assume-role, demo seed failed).

**Read-through:** there is no single dominant code defect; reliability risk is spread over config/manifest/inputs, host state (disk), lock liveness and observability (log truncation hides a third of release failures). The two most repeated named causes are *smoke/compatibility checks doing their job* (8 of 31) and *host/lock/infra* conditions (disk 2, lock 2, SSM 2) — the first group is the safety net working, not flakiness.

### 5.2 Retries are almost absent (MEASURED)

`run_attempt > 1` in the window: **7 runs of 3,746 (0.19%)** — clinic `49903287353` (attempt 2, failure), lab `49704589771` (attempt 2, success), marketplace `50428338335`, `50547319302`, `51769214823`, `51794727808` (2 success, 2 cancelled), provider-services `51434547551` (attempt 2, success). No deploy workflow contains an explicit retry step (`grep -i retry` over the 31 selected files: 0 hits; `actions/configure-aws-credentials` retries internally — visible in logs as `Retry AssumeRole: attempt 7 of 12`). Consequence: a failed deploy is fixed by a new run (new attempt 1) or a rerun; there is no automatic recovery. Diagnosis is manual and depends on logs, which are truncated for 13 of 31 release failures.

### 5.3 What the API counts as "conclusion = success" is not "deployed" (MEASURED)

- Clinic: 3 manual-dispatch runs concluded success with `deploy` skipped (section 3.1); 1 run (`45917078324`) concluded cancelled while the deploy job had failed (seed). Any dashboard that counts run conclusions as deploy successes will overstate Clinic deployments by at least 3 in the manual regime.
- kx-test: `release` job can be `skipped` when `build-push` fails or when inputs don't ask for release (provider-services: `release` skipped in 14 of 46 runs because `release=false` build-only; real release jobs ran 32: 24 success / 8 failure). `provider-services` release failure rate **25%** (8/32) is the meaningful rate; its run-level 27.3% includes build failures.
- `deploy to kx-test` can be manually dispatched with `ref` input; not every successful run in the window deployed `main` tip (not quantified here; UNVERIFIED).

### 5.4 Diagnostics: one third of release failures cannot be diagnosed from the job log (MEASURED)

13 of 31 release failures show `---Error truncated----` immediately after verbose `docker compose pull` progress, then `##[error] Process completed with exit code 1.` with no failing command or message. The causes are UNVERIFIED. This is the single cheapest reliability improvement candidate: make the pull quiet (e.g. redirect/quiet progress, print only on failure) so the real error survives the log limit, and add a step-summary line for the failing stage. No check changes.

### 5.5 Lock liveness defect (MEASURED + CODE-READ)

`gha-kx-test-release.sh` `lock_age_minutes()` returns empty when `aws s3api head-object … LastModified` fails or prints `None`; the waiting loop then logs `age=unknownm` and never clears the lock as stale (clear only if `age >= 40`). Both 22 Dec provider-services timeouts logged `age=unknownm` for all 90 polls. The waiting message does not print the lock body (`run=… repo=… at=…`) even though the script has it. No run acquired the lock in the sampled logs between 19:22Z and 21:39Z, so the holder is unknown (UNVERIFIED) — consistent with either another repo's long release or a stale lock from a cancelled/failed release that could not self-clear.

---

## 6. Status of the CD pipeline pieces (PLANNED / IMPLEMENTED / MERGED / MEASURED)

No new code is claimed by this audit. The states below are what this audit could verify from the default branch and the run history in the window.

| Piece | Evidence label | What was seen |
|---|---|---|
| Clinic `Deploy to AWS` + `Deploy Demo test environment` | implemented, merged, exercised, MEASURED | 183 and 19 runs; manual-only since 17 Dec; numbers in §2–3. |
| Product `Deploy to kx-test` × 6 (marketplace, account, pharmacy, lab, radiology, dental) | implemented, merged, exercised, MEASURED | auto on green main CI (`workflow_run`) + manual dispatch; 3,455 runs; numbers §2. |
| `kx-test-release.yml` shared reusable (workspace) | implemented, merged (pinned by callers), exercised via callers, MEASURED | S3 lock, disk preflight, launch guard, smoke suite; pinned to two workspace SHAs (`9ecb4753…` for account/dental/lab/marketplace/pharmacy/radiology, `14867192…` for provider-services/provider-sites) (CODE-READ). |
| `provider-services/deploy-kx-test.yml` | implemented, merged, exercised, MEASURED | manual-only 46 runs; `release` opt-in (32 release attempts: 24 success / 8 failure); build-only 14. |
| `provider-sites/deploy-kx-test.yml` | implemented, merged, exercised, MEASURED | 6 runs: 1 success / 5 failure; see §3.2. |
| `marketplace/deploy-kx-test-services.yml` | implemented, merged, exercised, MEASURED (tiny) | 5 runs: 3 success / 1 failure / 1 cancelled; two-service release path. |
| backend-components release-platform-artifact / release-schema-source | implemented, merged, exercised, MEASURED | 12 and 4 runs; 25% and 50% failure; immutability guard on existing tags (CODE-READ). |
| contracts release / publish; ui-components release | implemented, merged, exercised, MEASURED | 5 success, 0-failure; publish 1 failure (novel); ui 8 success / 1 cancelled. |
| `workspace/live-release.yml` (routine LIVE) | implemented + merged, **INERT / NOT EXERCISED** | 0 runs; comment: no `live:<product>` target registered in guard policy, so it fails closed at the guard before any cloud action (CODE-READ). Never measured end-to-end → UNVERIFIED. |
| `workspace/commerce-kernel-release.yml`, `marketplace/cutover-brand-test.yml`, `provider-services/deploy-kx-test-sites.yml` | implemented, **0 runs** in 30d, UNVERIFIED | present on default branch; no run history. |
| OpenTofu `deploy.yml` / `release.yml` × 5 repos (staging/production) | committed, **0 runs** in 30d, UNVERIFIED | all 10 files have zero runs in the window. Whether they are obsolete or pending first use is a coordinator decision. |

---

## 7. Findings, ranked

| # | Finding | Evidence (label, n, window) | Suggested action (design only; risk noted) |
|--:|---|---|---|
| K-01 | **Clinic manual deploys spend most wall time before deploying**: full `CI test` re-runs inside `deploy-aws.yml`, P50 14.9 min / P95 22.9 min (n=150) before an 11.2 min full deploy; 28/33 failed runs died in that gate. | §3.1, MEASURED (183 runs / 30 d; job n=150) | Design PR (risk 3): reuse the exact-SHA green `ci-required` evidence for the manual dispatch instead of re-running the same suite (workstream F's artifact lineage), keeping the gate mandatory. Or at minimum run the fast fail-closed preflight first. Measure wall P50/P95 before/after. |
| K-02 | **A successful Clinic deploy run may have deployed nothing**: 3 manual-dispatch runs (17, 23, 24 Dec) concluded success with `deploy` skipped (docs/mailbox tip ⇒ `detect-deploy-scope.sh` uses `HEAD^`). | §3.1, MEASURED (job lists; 3 run ids) + CODE-READ | Risk 3: for `workflow_dispatch` compute scope from the last successfully deployed SHA (recorded) to the dispatched SHA, or fail closed/warn on a manual `skip` scope; add an explicit "deployed=no" summary + surface it wherever deploy status is read. Do not hide the success; label it no-op. |
| K-03 | **Launch-block refusals waste a full CI gate before failing** (3 runs, 18.7–26.4 min wall each, deploy job 0.5–0.7 min, failing step `Launch block`). | §3.1, MEASURED + CODE-READ | Risk 3: add a cheap preflight guard job that runs before `ci_test` and gates it (`needs`), keeping the same guard inside deploy as defence in depth. Target: refused run ends < 2 min. |
| K-04 | **Runner-queue waits dominate the tail of deploy wall time** (job-level): clinic `Detect deploy scope` max 3,301 s; CI test max 2,448 s; kx-test build/release P95 up to 572/624 s, maxima 1,836 s; account extreme run 198.5 min wall with 195.6 min queue (98.5%); 50+ sampled jobs per workflow wait >60 s. | §4.1, MEASURED (612-run job sample; windows in table) | Coordinate with workstream D (account-wide pressure): reserve a small runner window for CD build/release jobs, deprioritise non-urgent agent CI during deploy windows (mailbox claims, no new service), and consider one lighter/queued release lane. Baseline target: release-job queue P95 < 120 s. |
| K-05 | **Auto-deploy churn: 67.8% of kx-test deploy runs are skipped (marketplace 75.2%); 225 cancelled runs, 188 in marketplace, most pending-replaced after up to minutes; 39% of marketplace non-skipped runs cancel.** | §4.2–4.3, MEASURED + CODE-READ (concurrency semantics DOC-READ) | Treat pending-supersede as intended; reduce noise: align the five repos' `workflow_run` trigger with marketplace's `branches: [main]` (CODE-READ difference), or move the success condition into a cheap reusable dispatcher so non-success CI completions create no deploy run (risk 2, no check change). Track "skipped runs per deployed run" as a metric. |
| K-06 | **Cross-repo release is serialised only by the S3 lock (taken at release time), not by the shared `deploy-kx-test-platform` group name** (repo-scoped). Peak lock waits measured 12 min (dental), ~9–12 min (pharmacy), ~5.5 min (lab); 2 provider-services runs timed out at 30 min. | §3.2, §4.4, MEASURED (22 logs) + CODE-READ | Document the real semantics in the shared workflow comment/runbook; keep the lock. Design: measure per-release lock wait as a first-class metric (print lock wait in a summary), consider a fairer queue (FIFO ticket) only if lock waits exceed the 30 min budget. Do not remove serialization. |
| K-07 | **Lock age never resolves on some runs (`age=unknownm`) so stale-clear never fires; waiting logs omit the holder body.** | §3.2, §5.5, MEASURED (2 timeouts, 90 polls each) + CODE-READ | Risk 2/3 code PR: fix `lock_age_minutes()` for the AWS CLI output actually seen in logs (or fall back to `aws s3 cp`/head-object JSON; print holder body when waiting); add unit test for missing/unparseable LastModified and stale clear; fail with an explicit message naming the holder repo/run. |
| K-08 | **13 of 31 release-stage failures (42%) have an undiagnosable log: `Error truncated` during verbose `docker compose pull`, exit 1, no error text.** | §5.4, MEASURED (54 failure logs + 22 success logs) | Risk 1: quiet the pull output (or keep full output in an artifact, print only the failure tail to the log); ensure the actual compose/apply error and the failing phase appear in the job summary. Acceptance: every failure log in a replay sample contains the cause line. No gate touched. |
| K-09 | **Provider-sites deploy is unreliable: 1 success / 5 failures in 6 runs (83.3% S+F); release job ~13 min; failures from missing compat manifest fields and S0-hold smoke mismatch.** | §2, §3.2, MEASURED (6 runs; 4 release jobs) | Before the next TEST window, validate the provider-sites `compat.json` descriptor fields in a cheap preflight and check the S0 hold state matches the release's expected state; then re-measure. Provider-services release failure 8/32 (25%) — top causes lock timeout, missing compat fields, protected-digest mismatch, scanner smoke. |
| K-10 | **Skipped/no-op records make deploy throughput look larger and success misleading**: 2,342 skipped runs; clinic success-without-deploy above; `release` skipped when build fails. | §2.2, §3.1, §5.3, MEASURED + CODE-READ | Add a single "deploy outcome" ledger/field (deployed yes/no, scope, sha, job-level result) for any dashboard or before/after table; never use workflow run conclusion alone. |
| K-11 | **Retries are essentially absent (7 of 3,746 runs, 0.19%); no explicit retry logic; failures are re-run manually.** | §5.2, MEASURED + CODE-READ | Keep manual ownership (no auto-retry of failed deploys that could mask a bad release). Add a "first attempt vs outcome" record so reruns don't rewrite history; for idempotent, side-effect-free setup steps (e.g. OIDC validation) rely on the action's own retries as today. |
| K-12 | **15 of 31 CD workflow files have zero runs in 30 days** (all 10 OpenTofu deploy/release files; `live-release.yml`, `commerce-kernel-release.yml`, `cutover-brand-test.yml`, `deploy-kx-test-sites.yml`, direct `kx-test-release.yml`). LIVE release is inert by design. | §6, MEASURED + CODE-READ | Coordinator decides per file: mark as planned/parked or retire; do not count any of them as a working deploy path until a first run is exercised. `live-release.yml` needs a registered target + rehearsed dry run before it can be called DEPLOYED/VERIFIED. |

---

## 8. Design recommendations (no gate weakened; docs/design only)

### 8.1 Before/after measurement contract (what to collect for the consolidation table)

For every CD workflow record per run: `repo, workflow_file, run_id, event, head_sha, created_at, run_started_at, updated_at, run_attempt, conclusion, deploy_outcome (deployed|no-op|skipped|failed|refused), scope, deploy_job_conclusion`, and per job `name, created_at, started_at, completed_at, conclusion`. Then report, per workflow, over a stated window and n:
- **Wall P50/P95** (success+failure, and deployed-only),
- **Queue P50/P95** = job `started_at − created_at` for build and release/deploy jobs (not run-level, always 0 s),
- **Failure rate** of deploy/release stage, separately from pre-deploy CI gate failures and skips,
- **Retries** (`run_attempt > 1`, and manual re-runs = new attempt-1 runs on the same sha),
- **Skipped/no-op share**, **cancelled-pending share**,
- **Runner minutes** (sum of job durations; ESTIMATE if extrapolated from a sample — state the factor),
- **Lock wait** (from release job logs or a new timing line; currently only log-derived).

The machine-readable baseline for all of these is in the companion evidence JSON; the 30-day raw run lists can be re-pulled with the commands in appendix A.

### 8.2 Priority-ordered changes (owner: Clinic CI/CD lane + product CD owners; all need the usual risk-3 review where workflow/selector logic changes)

1. **P0 — Make deploy status honest.** Label a run that skipped the deploy as `no-op` (not deployed); for manual Clinic dispatch use the last-deployed SHA (or explicit `full`) as the scope base; never let `success` alone mean deployed. (K-02, K-10.) Success metric: 0 success-with-skipped-deploy runs in a 7-day window; all deploy dashboards read `deploy_outcome`.
2. **P0 — Quiet Docker pull logs so failure causes survive.** (K-08.) Success metric: in the next 20 release failures, 100% of logs contain the failing command/error (target 0 `Error truncated`).
3. **P0 — Guard before the gate (Clinic).** Preflight the launch-block guard (and cheap OIDC/ secret presence checks) before `ci_test`; keep the guard inside the deploy job. (K-03.) Success metric: refused-run wall ≤ 2 min, deploy success path unchanged; 0 refusals that consumed a CI job.
4. **P1 — Fix lock liveness and observability.** (K-07.) Success metric: waiting logs show holder repo/run; unknown-age polls = 0; lock-timeout failures = 0 with a holder named; unit tests for missing/unparseable LastModified.
5. **P1 — Reuse green CI evidence on manual deploy (do not re-run the same suite)/or at least shorten the gate.** Coordinate with workstream F (build once / same artifact): the deploy gate must still be exact-SHA, mandatory and recorded; no skips. (K-01.) Success metric: Clinic manual deploy wall P50 from 29.5 min → target ≤ 15 min, P95 from 52.8 min → ≤ 25 min, while deploy success rate and deployed artefact sha parity hold (VERIFIED in a later window).
6. **P1 — Runner-pressure coordination for CD.** Reserve CD build/release capacity in the mailbox claims (D), or choose a runner label/queue window so build-push and release jobs start within P95 < 120 s; the 20-concurrent-job account pool is shared with agent CI. (K-04.) Success metric: release-job queue P95 from 138–624 s → < 120 s; no run with > 10 min queue.
7. **P2 — Reduce skip noise in the five repos** by matching marketplace's `branches: [main]` `workflow_run` filter (or a single dispatcher); (K-05, K-10). Success metric: skipped deploy runs down ≥ 80%; non-skipped deploy behaviour unchanged.
8. **P2 — Provider-sites/provider-services preflight:** validate the release `compat` descriptor and the expected S0 hold state in a cheap step before the long release; surface the failing phase in the summary. (K-09.) Success metric: provider-sites release failures drop to < 20%; repeat failures for missing compat fields = 0.
9. **P2 — Periodic ledger:** add a CI-speed collector (existing `scripts/ci-speed/ci-budget-collect.mjs` pattern or a read-only scheduled job) that snapshots the run/job fields above so before/after is computed from stored rows, not 600 API calls per audit. No new always-on service.
10. **Do not**: weaken launch guard, CI gate, S3 lock, smoke or compat gates; delete/park zero-run pipelines without the coordinator; auto-retry failed deploys; disable `cancel-in-progress: false`; change runner/concurrency settings without a named owner and review.

---

## 9. UNVERIFIED / open items

- Causes of the 13 truncated release failures (section 5.4) and the one unfetched lab log — UNVERIFIED.
- Lock holder for the 22 Dec 30-min lock timeouts — UNVERIFIED (waiting log has no holder).
- Whether each skipped kx-test deploy run was triggered by red main CI, cancelled main CI, or another non-qualifying main CI event — not resolved per run; mechanism is CODE-READ from the job `if`.
- Runner minutes/billing per workflow, and any GitHub-side runner-pool attribution beyond job timestamps — not measured here.
- Whether the OpenTofu deploy/release files are live intended paths or deprecated — coordinator decision; zero runs in the window.
- `live-release.yml` end-to-end behaviour — inert at snapshot, never run; UNVERIFIED.
- Re-run/retry prior-attempt outcomes — overwritten by the latest attempt in the run list; not observable.

---

## Appendix A — reproduction commands (read-only; run from any checkout with `gh` auth)

```bash
# Window 30d; list runs of a workflow
gh api 'repos/mshall/kiorly-clinic/actions/workflows/deploy-aws.yml/runs?created=%3E%3D2026-11-26T18:00:00Z&per_page=100&page=1'
# Job detail for one run (queue = started_at - created_at; duration = completed_at - started_at)
gh api repos/mshall/kiorly-clinic/actions/runs/51310035075/jobs --jq '.jobs[] | {name,conclusion,created_at,started_at,completed_at}'
# Failure/success logs for lock-wait lines ('deploy lock held', 'acquired deploy lock', 'timed out waiting for deploy lock')
gh api repos/mshall/kiorly-provider-services/actions/jobs/<job_id>/logs | grep -E 'deploy lock held|acquired deploy lock|timed out waiting'
# Raw run lists for the 31 selected workflows were saved and hashed (sha256 in evidence meta.methods)
```

**Key run ids cited:** Clinic `51187153593`, `51310035075`, `51550813849` (launch-block refusals); `50159325665`, `47590638041` (post-deploy smoke); `49991776919`, `51309741967`, `51540444017` (success with deploy skipped); `45917078324` (cancelled run with failed deploy); `50396697426` (dispatch wall 41.2 min). kx-test: account `49041912279` (198.5 min; 76.8 min build queue + 118.8 min release queue), `49002924074` (86.3 min), `49046759091` (142.3 min pending then cancelled); marketplace `50741161518` (truncated release log); account `49121292286`, `49140917182` (smoke timeouts); provider-services `51147153193`, `51162586805` (lock timeout), `51175721704` (SSM AccessDenied), `51179624068` (host reported unknown applied), `51663964249` (scanner smoke), `51699564262`, `51709812253` (compat required), `51720865060` (digest changed); provider-sites `51734174224` (compat), `51780890590`, `51784054288` (S0-hold smoke suite), `51737539360` (success); dental `47971491078` (36 lock polls); pharmacy `50655117458` (27 lock polls), `51756925402` (smoke suite 4 fail); lab `48034402772` (17 lock polls), `51716557685` (11), `47705878184` (SSM command timeout); radiology `47832408798` (disk preflight).

**Note on naming:** this audit uses new additive files only (`_docs/ci-speed/V222_WORKSTREAM_K_*`, mailbox `*v222-ws-k*`); no existing audit, ledger or workflow file was edited. It does not duplicate workstream F (which audits build-once/artifact reuse) — its measurements of the Clinic pre-deploy CI gate and kx-test build/release split are the CD-side view for the coordinator's consolidation.
