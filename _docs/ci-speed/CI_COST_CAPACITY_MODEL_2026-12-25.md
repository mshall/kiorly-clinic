# CI cost and capacity model, GitHub Free (AH-V11, W128, 25 Dec 2026)

**Status:** docs plus one report-only script. No billing, spending-limit, visibility, runner, workflow or required-check setting was changed (all API calls are read-only GETs); no purchase. Recommendations only.
**Labels:** MEASURED = read from the API in this task; ESTIMATE = sampled job minutes x counted runs (n = 2 sampled runs per workflow, wide error); MODEL = arithmetic on measured values under a stated assumption; UNVERIFIED = could not be checked.
**Data:** window 17 to 24 Dec 2026 12:00Z (7 days), 24 repos, 238 read-only API requests (cap 300; core limit 4,622 of 5,000 left afterwards). Raw aggregates: `CI_COST_CAPACITY_MODEL_2026-12-25.evidence.json`; reduced API responses (workflow names, timestamps, job durations only): `CI_COST_CAPACITY_MODEL_2026-12-25.cache.json.gz`.
**Builds on** `AH-V11_COST_AND_CAPACITY_MODEL_2026-12-24.md` (concurrency queue model, caps). This note adds the per-workflow and per-job-family breakdown, the month-to-date reading of the repos that actually consume the 2,000 minutes, the "what if" for private repos, and ranked savings.

## 1. Answer in seven lines
1. **The 2,000 free minutes are consumed only by private repos, and they used 63 minutes (3.1%) this month** (MEASURED: all 29 runs of the 6 private repos read job by job, 1 to 24 Dec; health-twin 51 min over 28 runs, erx-core 12 min over 1 run). Projected month end 81 min (MODEL, linear). Billing cycle start assumed to be the 1st (UNVERIFIED).
2. **So the "100% used" banner is not explained by Actions minutes of this account's repos.** It may be another meter (storage, packages, a different billing owner) or a spending-limit message; the billing page cannot be read with the current token (previous note: needs the `user` scope; not changed here). The founder or coordinator should read Settings, Billing and plans once. Until then: UNVERIFIED.
3. **The other 18 repos are public and not metered; the real constraint is the 20 concurrent jobs.** Weekly demand is 148,255 billable-equivalent minutes (ESTIMATE), 12.9 busy slots on average out of 20 (64% of a 24x7 week; raw job time, MODEL).
4. **Marketplace is 83% of all CI demand (123,376 min/week), and one job family, `api-integration`, is 51% of the whole account** (74,970 min/week, ESTIMATE). `two-service` shards add 17% (24,638).
5. **If the same load ran on private repos it would be 643,850 min/month, 322 times the allowance** (ESTIMATE). Marketplace alone would exhaust 2,000 minutes in about 2.7 hours of normal work (123,376 / 168 h = 734 min/h). Public visibility is the cost control; no repo that is public today should become private without this table.
6. **Separation alone saves less than people expect:** moving `two-service` out of marketplace PR runs lowers account demand by 7 to 17% (MODEL, section 5). `api-integration` is untouched by separation.
7. **Zero-spend ranking (section 6):** selective `api-integration` shards, `two-service` only where provider contracts change, stop provider-services failing 50% of runs, path filters for workspace `architecture` and Clinic synth, timeouts everywhere.

## 2. Method and what the numbers can and cannot say
| step | what | label |
|---|---|---|
| run counts | `actions/runs` with `created=` time slices (3 per repo); `total_count` of each slice is exact, so runs/week is exact | MEASURED |
| workflow mix | the 100 newest runs per slice (up to 300 per repo) give the share per workflow; scaled to the exact total | ESTIMATE |
| minutes per run | for the top 6 workflows per repo, 2 completed runs spread across the window; every job: end minus start, rounded UP to a whole minute (billing rule), Linux x1 / Windows x2 / macOS x10 | ESTIMATE, n = 2 |
| minutes per week | minutes per run x completed runs of the workflow | ESTIMATE |
| private repos | every run since 1 Dec and every job of each, no sampling | MEASURED |
| slots | raw job minutes (no rounding) divided by 10,080 minutes in a week | ESTIMATE |

Limits: samples are small, so a workflow can be off by 30% either way; the marketplace `ci` figure of 175 min/run agrees with the earlier measured PR run 149 and main run 168 (W68) and the 24 Dec table (14,650/day = 102,550/week against 123,376 here; the difference is the window and the per-job rounding), which is the reason to trust the order of magnitude and the ranking, not the third digit. Workflows with no completed sample use wall-clock time (a lower bound) and are marked in the evidence file. The per-job rounding inflates the billable figure against raw slot occupancy by about 14%, which is why section 3 shows both.

## 3. Minutes per repo per week (ESTIMATE, billable-equivalent; runs/week MEASURED)
| repo | vis | runs/wk | min/wk | share | min/month if private | fail % | cancelled % | avg busy slots |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| marketplace | public | 1,509 | 123,376 | 83.2% | 535,804 | 14.8 | 20.5 | 11.14 |
| provider-services | public | 260 | 6,887 | 4.6% | 29,909 | **50.5** | 18.7 | 0.52 |
| clinic | public | 469 | 6,235 | 4.2% | 27,078 | 9.8 | 9.8 | 0.59 |
| backend-components | public | 270 | 2,906 | 2.0% | 12,620 | 0 | 9.5 | 0.08 |
| shall-control-center | public | 590 | 2,255 | 1.5% | 9,793 | 9.1 | **43.4** | 0.16 |
| workspace | public | 715 | 2,123 | 1.4% | 9,220 | 7.1 | 5.1 | 0.13 |
| account | public | 128 | 1,053 | 0.7% | 4,573 | 13.3 | 5.5 | 0.08 |
| lab | public | 105 | 844 | 0.6% | 3,665 | 14.6 | 2.9 | 0.07 |
| pharmacy | public | 88 | 703 | 0.5% | 3,053 | 12.8 | 0 | |
| radiology | public | 205 | 574 | 0.4% | 2,493 | 4.6 | 0 | |
| ui-components | public | 77 | 485 | 0.3% | 2,106 | 14.3 | 13 | |
| dental | public | 186 | 417 | 0.3% | 1,811 | 4.4 | 0 | |
| provider-sites, business-mobile, pay-contract, patient-identity, contracts, migration-hub, legacy-backend | public | 132 | 371 | 0.3% | 1,610 | 0 to 17 | | |
| health-twin, erx-core (private) | **private** | 8 | 26 | 0.0% | 113 | | | |
| identity-ml-eval, premium-components, control-center-backups (private) | private | 0 | 0 | 0 | 0 | | | |
| **total** | | **4,742** | **148,255** | 100% | **643,850** | | | **12.9 of 20** |
Full table with every column: run `node tools/ci-speed/ci-cost-model.mjs` (section 8). Failure and cancelled percentages are of completed runs read.

### Largest consumers by workflow and job family (ESTIMATE)
| rank | repo | workflow / job family | min/week | share of account |
|---:|---|---|---:|---:|
| 1 | marketplace | `ci` / `api-integration` shards | 74,970 | 50.6% |
| 2 | marketplace | `ci` / `two-service` shards | 24,638 | 16.6% |
| 3 | marketplace | `ci` / SEO audit + Lighthouse | 5,280 | 3.6% |
| 4 | clinic | `CI test` (the test job, across 3 workflows) | 5,446 | 3.7% |
| 5 | marketplace | `ci` / security + edge-case specs | 3,520 | 2.4% |
| 6 | provider-services | `ci` / `integration` | 3,486 | 2.4% |
| 7 | marketplace | `ci` / `api` | 2,816 | 1.9% |
| 8 | workspace | `architecture` (608 runs x 3 min) | 1,810 | 1.2% |
| 9 | clinic | `PR synth and build` (136 runs x 11.5) | 1,564 | 1.1% |
The first two rows are two thirds of the account's CI. Marketplace `ci` costs about 175 billable min/run; 714 runs/week is 102 a day.

## 4. Headroom
| meter | limit | use now | headroom | label |
|---|---|---|---|---|
| Hosted minutes, private repos | 2,000/month | 63 month to date, 81 projected | 1,919 (96%) | MEASURED / MODEL |
| Concurrent jobs, account | 20 | 12.9 busy on average over 24x7 | 7.1 slots (36%) average; far less in working hours | ESTIMATE |
| Queue knee | about 80% busy (16 slots) | 64% | about +24% demand before waits grow from seconds to a minute (M/M/20 table in AH-V11) | MODEL |
| API rate | 5,000 req/h shared | 4,622 left after this run | do not rerun without the cache | MEASURED |
The average hides the peak: agents work in bursts, so use the AH-V11 agent-count knee (7 to 8 agents with today's pipelines) as the working limit. Cost of one more private repo: it fits inside the allowance only if it is small, for example contracts (156/month), migration-hub (148), patient-identity (169), pay-contract (182), business-mobile (365), together about 1,020 (ESTIMATE) on top of the 81 projected. Informational only; no visibility change is proposed.

## 5. After separation (MODEL)
Assumption set, all parameters of the script: job families matching `two-service` leave marketplace PR runs (kept at a fraction for main or nightly), and a fraction is rebuilt as provider-service contract and smoke jobs. Billable-equivalent min/week, total 148,255:
| variant | marketplace after | account total after | change |
|---|---:|---:|---:|
| A: two-service fully removed, nothing rebuilt | 98,034 | 122,913 | -17.1% |
| B: 10% kept (main only), 25% rebuilt in provider-services | 100,568 | 131,783 | -11.1% |
| C: 10% kept, 50% rebuilt | 100,568 | 138,118 | -6.8% |
What does not change: marketplace `api-integration` (75k/week), the 20-job cap, and the public status. Marketplace stays about 75% of account demand in every variant. Provider-services (50% failure, 28.5 min/run) becomes the second repo and needs its own flake fix before it takes more work (section 6, item 4). Two-service is not in `ci-required.needs` today (BASELINE_MARKETPLACE_PROVIDER), so running it only where provider contracts change does not weaken a required gate; the replacement must keep the check names.

## 6. Ranked zero-spend recommendations
Each keeps every required check name and runs the full suite on main, release and deploy paths. Savings are ESTIMATE from section 3, with the stated assumption.
| # | recommendation | owner | est. saving (min/week) | assumption |
|---:|---|---|---:|---|
| 1 | Select `api-integration` shards by changed paths on PRs (impact classifier already exists in the D-E plan); rebalance shards by recorded duration; full run on main | marketplace CI | 15,000 to 25,000 | 20 to 33% of the 74,970 family |
| 2 | Run `two-service` on a PR only when provider contracts, provider ref or two-service files change; full on main and nightly | marketplace CI, provider separation | 12,000 to 18,000 | 50 to 75% of 24,638 skipped; matches variants A/B |
| 3 | Cheap-first ordering so superseded and failing runs stop before the shard fan-out; same-PR-only cancel on every workflow (marketplace 20.5% and Control Center 43.4% of runs are cancelled, each wastes its started shards) | all CI owners | 5,000 to 10,000 | cancelled runs burn about half a run on average (ESTIMATE, not measured per run) |
| 4 | Stop provider-services failing half its runs: classify the failures, fix or quarantine flakes with a ticket, never retry blindly | provider separation | about 2,000 | halves the reruns of a 6,887/week repo |
| 5 | Path filters: workspace `architecture` (608 runs/week) and Clinic `PR synth and build` (136 runs/week) only when relevant paths change | workspace, Clinic | 1,500 to 2,500 | 60 to 80% of 1,810 + 1,564 |
| 6 | SEO audit + Lighthouse (5,280/week): run only on web or content paths and on main | marketplace CI | 3,000 to 4,000 | 60 to 75% skipped |
| 7 | `timeout-minutes` and PR-only concurrency groups in every workflow, including Control Center (590 runs, 41 min mean wall, hung jobs held slots on 23 Dec) | all CI owners | slots, not minutes | removes the 360-minute slot hold |
| 8 | Keep private repos on the same discipline (path filter, concurrency, timeout): 63 of 2,000 used is safe, but a single cron or matrix job on a private repo can use 100 minutes a day | private repo owners | protects the allowance | |
Items 1 to 3 together are about 32,000 to 53,000 min/week, 22 to 36% of the account (ESTIMATE; they overlap, so do not add them blindly). Trap to avoid: counting a skipped PR job as saved when the same minutes simply move to main.
**Founder or coordinator, no agent action:** read the billing page once to explain the 100% banner (item 2 of section 1); no spending limit, plan or visibility change is proposed.

## 7. Repo health dashboard inputs
The 24 Dec spec (AH-V11 section 7) stays. Inputs this model adds, all counts-only: per repo and day the billable-equivalent minutes and busy slots, per workflow `min/run` and `runs/week`, and the private-repo month-to-date total against 2,000 with an alert at 50% (1,000) and 80% (1,600). The evidence JSON is the machine-readable form (`repos[].workflows[]`, `private_total`, `separation`).

## 8. Reproduce
```
node tools/ci-speed/ci-cost-model.mjs --offline --now 2026-12-24T12:00:00Z --workflows 6 \
  --cache _docs/ci-speed/CI_COST_CAPACITY_MODEL_2026-12-25.cache.json.gz \
  --json /tmp/out.json            # identical tables, 0 API requests
node tools/ci-speed/ci-cost-model.mjs --cache cache.json --json out.json   # fresh data, about 240 requests, then 0 on re-run
node --test tools/ci-speed/ci-cost-model.test.mjs                           # 5 unit tests
```
Options: `--days`, `--slices`, `--samples`, `--workflows`, `--max-requests` (hard cap; sampling stops when reached), `--sep-family`, `--sep-keep`, `--sep-moved`. The script only issues `gh api -X GET` calls. Run it at most daily and never in a loop.

## 9. Open items
| item | state |
|---|---|
| Explain the 100% banner | open, founder or coordinator reads the billing page; UNVERIFIED here |
| Billing cycle start day for the private-repo month | assumed the 1st, UNVERIFIED |
| Sample size (n = 2 per workflow) | raise `--samples` to 4 for the repos in the top rows if a decision depends on the third digit; costs about 100 more requests |
| Table rerun after items 1 to 3 land | use the cache flow above and compare 148,255 |
