# Clinic e2e job tail measurement — 2027-01-02 (read-only gh; design input for proposal 3)

Source: `gh run list --repo mshall/kiorly-clinic --workflow ci-test.yml --limit 30` and `gh api repos/mshall/kiorly-clinic/actions/runs/<id>/jobs?per_page=100`, read-only at 2027-01-02T05:18–05:20Z. **No workflow, gate or threshold was edited.** Labels: MEASURED (numbers from the gh replies); estimates marked ESTIMATE. Companion: `_docs/ci-cd/CI_SPEED_MEASUREMENT_2027-01-01.md` (proposals 1 and 2) and the Q-1247 per-step static timings.

**Sample:** the 20 most recent completed `ci-test.yml` runs. 18 had an `e2e` job (17 success, 1 cancelled); 2 failed runs (`53104615534`, `53103843765`) have no e2e job because static failed first. Every e2e job had `run_attempt` 1 and no step retries, so there are **no re-runs in this sample**. Queue = job `started_at − created_at`; duration = `completed_at − started_at`.

## Per-run e2e job (seconds)
| run | e2e job | job dur | queue | Build API+web | ci-test-db | golden flow | telehealth | Playwright install |
|---|---|---|---|---|---|---|---|---|
| 53247933013 | success | 268 | 2 | 118 | 37 | 45 | 12 | 16 |
| 53245522699 | success | 276 | 1 | 123 | 36 | 48 | 13 | 16 |
| 53245130855 | cancelled | 197 | 2 | 110 | 35 | 0 | 0 | 0 |
| 53241999408 | success | 258 | 2 | 106 | 32 | 43 | 13 | 16 |
| 53220291068 | success | 286 | 2 | 125 | 37 | 47 | 14 | 17 |
| 53213724843 | success | 247 | 2 | 97 | 37 | 39 | 12 | 16 |
| 53208372616 | success | 205 | 318 | 71 | 26 | 34 | 10 | 22 |
| 53208362354 | success | 220 | 363 | 87 | 27 | 36 | 12 | 20 |
| 53208338256 | success | 221 | 391 | 88 | 30 | 34 | 12 | 27 |
| 53208333310 | success | 239 | 38 | 96 | 32 | 36 | 12 | 31 |
| 53208306720 | success | 272 | 29 | 119 | 36 | 46 | 13 | 16 |
| 53110939947 | success | 193 | 2 | 74 | 23 | 33 | 10 | 12 |
| 53108037511 | success | 259 | 2 | 95 | 30 | 36 | 11 | 23 |
| 53105840650 | success | 197 | 2 | 74 | 23 | 35 | 11 | 12 |
| 53103889921 | success | 283 | 6 | 120 | 36 | 45 | 14 | 16 |
| 53103878868 | success | 237 | 67 | 90 | 29 | 34 | 11 | 23 |
| 53103868058 | success | 206 | 111 | 74 | 25 | 32 | 11 | 11 |
| 53103856123 | success | 282 | 9 | 100 | 35 | 47 | 13 | 20 |

## Step statistics (n=18; the cancelled job stops inside Build)
| step | median s | min–max s |
|---|---|---|
| Build API and web for E2E | 97 | 71–125 |
| E2E golden flow (Playwright) | 36 | 32–48 (successful jobs) |
| ci-test-db action | 32 | 23–37 |
| Start Postgres | 19 | 11–29 |
| Install Playwright (Chromium) | 16 | 11–31 |
| E2E telehealth P2P | 12 | 10–14 (successful jobs) |
| Setup Node.js dependencies | 11 | 6–25 |
| checkout | 5 | 4–8 |
| Cache Playwright browsers | 3 | 0–7 |

- e2e job duration: **median 243 s, min 193 s, max 286 s** (range 93 s).
- Setup/build/DB steps (checkout, Postgres, dependencies, ci-test-db, Build, Playwright cache+install): **median 192 s, range 145–221 s — about 80% of the e2e job**. Test time (golden flow + telehealth): **median 48 s, range 32–61 s on successful jobs**.
- Correlation with job duration: Build 0.81, ci-test-db 0.79, golden flow 0.73, telehealth 0.62, Install Playwright 0.26, Postgres −0.10, queue −0.40.
- Runner queue (job created → started) is a separate tail: median 4 s, but 3 of 18 runs waited 111 s, 318 s and 391 s (with fast 205–221 s jobs); queue is runner availability, not job work.
- Slowest jobs (282–286 s) all combine Build 100–125 s, ci-test-db 35–37 s and golden flow 45–48 s; the fastest (193–206 s) have Build 71–74 s, ci-test-db 23–26 s and golden flow 32–35 s. The 16 s golden-flow spread is real but smaller than the 54 s Build spread.

## Finding
The e2e variance is **setup/build and runner queue, not re-runs and not test time**. All 18 jobs ran attempt 1 with no retried steps. The 93 s job-duration spread is dominated by the API+web build (Build + ci-test-db alone explain most of it, plus Postgres/deps/Playwright install); the test steps are ~20% of the job and vary only ~16 s. Splitting e2e into two spec-group shards would duplicate the ~192 s setup per shard and save at most ~24 s of test time (ESTIMATE) — it moves the wrong part.

## One recommendation (ESTIMATE)
**Do not split e2e. Instead remove/reduce the e2e build share**: prebuild or cache `npm run build -w api && npm run build -w web` (the same build another job can produce) and have the e2e job download/reuse it, or warm it in the existing CI image step; keep the single e2e job and its one Postgres. Predicted effect (ESTIMATE): e2e job median 243 s → about 150 s (−90 s) and tail 286 s → about 190 s, if the Build step (median 97 s) is replaced by a ~10 s artifact/cache restore; run wall falls only where e2e is the binding job, and the runner-queue tail (up to 391 s) remains runner capacity. Validate with one warm-build trial before any workflow edit; no workflow change is made here.
