# AH-V1b: CI baseline, radiology / dental / account / migration-hub (2026-12-23, read-only)

## Scope
Repos: `mshall/kiorly-radiology`, `kiorly-dental`, `kiorly-account`, `kiorly-migration-hub` (all exist, public, default `main`). Method: one `gh run list --limit 100` per repo (migration-hub has only 51 runs total), then `gh run view --json jobs` on the 3 slowest successful `ci` runs per repo (12 run views) plus 1 log-failed probe; about 22 API calls. Marketplace/provider not redone (see `_docs/ci-speed/BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md`). Wall = `updatedAt - startedAt`; runner-min = sum of job `completedAt - startedAt` (only for the 12 inspected runs).

## Sample (MEASURED)
| Repo | n runs | window (UTC) | span | PR/push/workflow_run/other |
|---|--:|---|--:|---|
| radiology | 100 | 12-20 11:40 to 12-21 10:54 | ~23h | 39/35/25/1 |
| dental | 100 | 12-20 08:32 to 12-21 10:48 | ~26h | 38/36/25/1 |
| account | 100 | 12-17 04:49 to 12-21 02:21 | ~4d | 40/13/46/1 |
| migration-hub | 51 | 12-14 23:36 to 12-20 19:39 | ~6d | 20/31/0/0 |
Not the 30 days Addendum 01 asks for: GitHub returned only recent runs (high rework burst around `agent-rename/*` branches). Latest run is 2-3 days old (activity paused after 12-21), so these are NOT current P95s. Confidence: P90/P95 on n of 12-28 is basically max-of-few; P99 omitted. No percentages on `Deploy`/`Infra plan` (n 8-12).

## Findings (ranked)

### F1. Account `ci` is the slowest and most wasteful pipeline of the four (MEASURED)
- `ci` PR n=28: wall P50 9.8 / P75 11.5 / P90 14.1 / P95 16.2 / max 26.3 min. `ci` push(main) n=12: 9.2 / 11.5 / 18.3 / 18.6 / 19.0 min.
- 3 slowest successes: runner-min 14.4 / 14.7 / 15.2 over 5 to 7 jobs (parallel span 17.1 / 15.0 / 9.4 min). So runner-min is about 1.0 to 1.6x wall.
- Critical path = `browser` job 8.4 to 8.7 min: step "Passport web UI (sign-in security)" 328 to 336s plus "Kiorly Home (hermetic)" 145 to 155s (about 82% of the job, CODE-READ unavailable; step names MEASURED). Next: `test` 2.8 min (`npm test` ~125s), `seo` 2.0 min (Lighthouse 105 to 113s). `bundles` 0.2 and `security-edge` 0.8 are negligible.
- Run 50494269477: `browser` started 8.7 min after the first job, `bundles` 11.3 min after (span 17.1 vs 9.4 on the best run). So job start was delayed by 6 to 9 min in 2 of 3 runs (jobs gated by dependency or runner pickup; cause UNVERIFIED, workflow file not read). This inflates wall without compute.
- Rates (n=100): success 41, failure 16, cancelled 7, skipped 36 (all `Deploy to kx-test`, expected when upstream ci not green). 7 cancels are superseded PR runs (`agent-rename/*`), that is working-as-intended waste avoidance.

### F2. Account `Infra plan (OpenTofu)` failed 8/8 on PRs (MEASURED, cause UNVERIFIED)
All 8 runs on branch `agent-rename/kiorex-to-ki*`, wall 0.7 min P50 (fail fast, low compute). Log probe returned no text, so root cause unknown. Cheap in minutes but it is a red check on every PR touching that branch; either non-required noise or a real gap. Needs an owner to confirm whether it is required.

### F3. Radiology `ci` is a single serial `test` job dominated by one step (MEASURED)
- `ci` push n=12: P50 7.6 / P75 8.3 / P90 10.9 / P95 12.4 / max 14.1 min. PR n=13: 7.8 / 8.5 / 9.7 / 10.2 / 10.9. Runner-min equals wall (1 job): 7.8 to 10.8.
- Step "All suites (Orthanc and the browser requ...)" 335 to 349s = 72 to 74% of job (about 5.7 min). Orthanc PACS container startup 35 to 42s, `npm i` 27s, typecheck 16s.
- Outlier run 50679441095 (PR `agent-rename/framework-input-compat`): 10.8 min, with an extra 200s in a step "Run mshall/kiorly-workspace/.github/actions/...", likely cold cache or setup action (cause UNVERIFIED). That one step accounts for the +3 min outlier.
- Failure rate: ci 1 of 25 (a PR on `agent-rename/cutover-libs`), `kiorly-pay-compat` PR 1 failure; scheduled `security-scan` failed 1/1 on main (UNVERIFIED cause).
- Sibling workflows are cheap: `checkout-integrity` ~1.1 min, `kiorly-pay-compat` ~0.4 to 0.5 min P50 (max 3.5). `Deploy to kx-test` 2.9 min P50.

### F4. Dental `ci` is the fastest app CI; one integration step is about 78% of the job (MEASURED)
- `ci` push n=12: P50 5.8 / P75 6.0 / P90 6.7 / P95 8.3 / max 10.3; PR n=12: 5.3 / 5.8 / 5.9 / 6.0 / 6.0. Single `test` job, runner-min 5.1 to 6.2.
- "Integration (API on PostgreSQL, browser...)" 244 to 296s; container init 15 to 17s; setup action 13 to 22s; `npm i` 28s on one run.
- 0 `ci` failures in 24 completed; 4 failure conclusions are `kiorly-pay-compat` PR (1), scheduled security (1), `Deploy to kx-test` (2).
- `Deploy to kx-test` 2.7 min P50, 2 failures of 12 (main, 12-20).

### F5. Migration-hub is tiny, high failure rate in early history (MEASURED)
- `CI` push n=31: P50 0.6 / P75 1.0 / P90 3.0 / P95 3.6 / max 5.6; PR n=19: 0.7 / 1.8 / 2.8 / 3.4 / 8.8 min. Runner-min 0.4 to 0.8 (unit tests 9 to 12s, typecheck 3 to 4s, setup-node 7 to 9s).
- Failures 9 of 51 (6 push, 3 PR), mostly old `cursor/mh-wave*` branches (run ids 4942xxxx); 1 cancel. Recent runs (5xxxx) are green. The newest run adds `changes` and `ci-required` jobs (CI rollout PR), where wall 3.7 min vs 0.8 runner-min: the 3.6 min `ci-required` start offset is mostly queue/dependency latency (UNVERIFIED which). Not a bottleneck in absolute terms.

### F6. Queue time not measurable at run level (MEASURED limitation)
`startedAt - createdAt` was 0s for every run on all four repos (P50 and P95), so run-level queue is not a signal here. Job-level `queue` only visible in account (first job to last job start offsets of 0 to 11.3 min in F1). Runner type: all GitHub-hosted standard (`ubuntu`, cost 0); UNVERIFIED which label per job (not fetched).

### F7. PR vs main split (MEASURED)
PRs run the same `ci` as main in all four repos; wall nearly identical (radiology 7.8 vs 7.6, dental 5.3 vs 5.8, account 9.8 vs 9.2). No change-detection savings visible except migration-hub's new `changes` job (UNVERIFIED effect, n too small). Docs-only runs were not identified.

## Risks
- Samples are short windows around a rename storm (`agent-rename/*`), so flake and failure rates overstate normal behaviour; P95 values are unstable.
- Only the 3 slowest successes were job-inspected (selection bias to cold or slow runs). Runner-min totals per repo are NOT computed (only 12 runs).
- No flaky-test data, cache hit rates (setup action steps not decomposed, hit/miss flags not logged), or merge-to-deploy timing gathered.

## Recommended next actions
| # | Action | Owner (proposed) | Priority | Est. gain (ESTIMATE) | Risk | Verify |
|---|---|---|---|---|---|---|
| 1 | Account: split `browser` job into 2 parallel shards (Passport web UI vs Kiorly Home hermetic). Investigate 6 to 9 min start delay on `browser`/`bundles` jobs (needs-chain or runner pickup) | account owner + CI-speed | P1 | wall -3 to -4 min on 10-min P50 if parallel; up to -6 min where start delay is dependency-caused | Low (no coverage removed), shard completeness must fail aggregate (scenario 16) | 5 post-change runs: P50 < 7 min; `ci-required` fails if a shard is missing |
| 2 | Radiology: split "All suites (Orthanc + browser)" into Orthanc suites and browser suites as 2 jobs; start Orthanc container in parallel with install | radiology owner | P2 | -2 to -3 min on 7.8 (ESTIMATE; 72% step serial now) | Medium (Orthanc test isolation) | per-job durations, same test count |
| 3 | Radiology: find why a setup action step took 200s in run 50679441095 (cache miss?); add cache-hit logging | CI-speed | P2 | removes +3 min outlier | Low | compare cache keys over 10 runs |
| 4 | Account `Infra plan`: confirm cause of 8/8 failure and whether required | account owner | P1 (correctness) | none for time | Low | green or removed from PR required set with evidence |
| 5 | Dental: leave as is; 5 to 6 min is within budget. Re-measure after the rename storm | CI-speed | P3 | n/a | n/a | n/a |
| 6 | Migration-hub: no action; keep `changes` + `ci-required` shape, record the 3.6 min `ci-required` start offset to see if it is queueing | CI-speed | P3 | <1 min | Low | 10 runs |
| 7 | Extend sample to 30 days from `gh api` run history with `created>=` filter once rate limit allows, add job-level queue (`created_at` vs `started_at`) for all runs | CI-speed daily review | P1 | measurement quality | Low | n >= 30 per workflow/event |

## Open questions
- Account `browser` job: which jobs does it `needs:`, and does it request a larger runner label? (workflow YAML not read)
- Are `kiorly-pay-compat`, `checkout-integrity` and `Infra plan` required checks on these repos?
- Why did scheduled `security-scan` fail on main in radiology and dental (12-21)? Not investigated.
- Do any repos have docs-only/translation-only path filters (Addendum acceptance 01 and 02)? Not measured.
