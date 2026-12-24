# AH-V11 cost model, capacity planning and repo health dashboard (24 Dec 2026)

**Status:** docs plus one additive script (workspace PR, see section 8). No billing, visibility, runner, workflow or required-check setting was changed.
**Labels:** MEASURED = read from `gh` data in this task; ESTIMATE = sampled mean times a count; MODEL = AH-V5 simulation output or the M/M/c formula below; REPORTED = taken from another agent's note, not re-checked; UNVERIFIED = could not be checked.
**Data:** window 16 to 24 Dec 2026 (7 days), 17 repos, 127 GitHub API requests in total (cap 300, shared limit 5,000/h; 4,827 left at the end). Raw numbers: `AH-V11_REPO_HEALTH_2026-12-24.evidence.json`. Reproduce: `node tools/ci-metrics/repo-health-table.mjs --days 7 --cache cache.json` (workspace PR).
**Constraints in force:** GitHub Free personal account, 20 concurrent jobs account-wide, zero incremental spend, repos stay public.

## 1. Answer in six lines
1. **Public repos cost no hosted minutes; the binding constraint is the 20-job cap, not the 2,000 minutes.** 16 of 17 repos are public (MEASURED in the D-E register, health-twin is private). Only health-twin consumes the allowance: about 140 min/month (ESTIMATE, 7%).
2. **The "2,000 minutes hit on 23 Dec" is not established.** W57 found all 20 slots held by hung Control Center jobs and "not a billing block" (REPORTED), while a spending-limit message on some Control Center runs from about 06:00Z is also REPORTED. I could not read billing (section 2). Treat it as UNVERIFIED until the founder checks the billing page.
3. **Demand is 17,200 runner-min/day (ESTIMATE, sampled), 60% of a 24 h cap and about 120% of a 12 h working day.** Marketplace is 85% of it (14,650/day).
4. **The knee is 7 to 8 agents with today's pipelines** (M/M/c formula and AH-V5 simulation agree). Past it the median wait grows from seconds to minutes.
5. **If the repos were private the bill would be about 500,000 min/month against 2,000 free** (ESTIMATE). Public visibility is the cost control; nothing else is.
6. **Limits to apply:** 6 PR runs in flight account-wide, 2 per heavy repo, now; 10 after the marketplace work (section 6).

## 2. GitHub Free constraints and what could be measured
| item | value | label | how |
|---|---|---|---|
| Concurrent jobs, account-wide | 20 (Linux/Windows hosted), macOS 5 | UNVERIFIED docs figure; behaviour seen on 23 Dec (20 hung jobs blocked every repo) is REPORTED by W57 | docs |
| Hosted minutes, public repos | not metered | UNVERIFIED docs; consistent with the D-E register | docs |
| Hosted minutes, private repos | 2,000/month; Linux 1x; each job rounded up to a whole minute | UNVERIFIED docs figure | docs |
| API rate limit | 5,000 req/h shared | MEASURED (`rate_limit`) | `gh api rate_limit` |
| Billing and usage endpoints | not reachable | MEASURED: `users/mshall/settings/billing/{actions,usage,usage/summary}` return 404 and ask for the `user` scope; `user/settings/billing/actions` 404 | read-only `gh api`, 4 calls. I did not run `gh auth refresh` (that would change token scopes: founder or coordinator decision) |
| Actual minutes used this month | unknown | UNVERIFIED | needs the `user` scope or the billing page |
| Spending limit set on the account | unknown | UNVERIFIED | same |

What the 23 Dec stall teaches regardless of billing: a workflow without `timeout-minutes` can hold every slot for up to 360 minutes, so timeouts and per-workflow `concurrency` are capacity controls (REPORTED W57; AH-V5 R1/R2).

## 3. Runner-minute cost per repo (7 days to 23 Dec)
`runs/day` is exact (API total_count, MEASURED). Wall time and failure rate are MEASURED over the runs read (all runs for 14 repos, the newest 400 for marketplace, clinic and workspace). Runner-min/day is an ESTIMATE: mean of at most 5 sampled runs times completed runs, so it carries wide error (marketplace in the D-E snapshot was 13,297, here 14,650; both ESTIMATE).

| repo | runs/day | P50 / P95 wall (min) | failure % | queue P50 / P95 (s) | runner-min/day (ESTIMATE) | share |
|---|---:|---:|---:|---:|---:|---:|
| marketplace | 241.4 | 16 / 46.6 | 33.7 | 7 / 302 | 14,649 | 85.0% |
| clinic | 79.6 | 16.1 / 40.7 | 12.3 | 3 / 115 | 671 | 3.9% |
| provider-services | 30.4 | 17.5 / 64.2 | 86 | 7 / 35 | 413 | 2.4% |
| lab | 22.4 | 8.5 / 16.4 | 27.8 | 83 / 208 | 312 | 1.8% |
| account | 24.6 | 8.9 / 24.6 | 21.2 | 6 / 149 | 301 | 1.7% |
| radiology | 39.9 | 3.2 / 30.4 | 5.2 | 6 / 77 | 221 | 1.3% |
| pharmacy | 18.3 | 9.6 / 19 | 19 | 6 / 76 | 220 | 1.3% |
| backend-components | 33.9 | 2.8 / 59.1 | 6.5 | 17 / 390 | 179 | 1.0% |
| workspace | 124 | 1.5 / 8.6 | 17 | 7 / 228 | 163 | 0.9% |
| dental | 36 | 2.5 / 20.5 | 6.7 | 6 / 73 | 69 | 0.4% |
| ui-components, business-mobile, health-twin, contracts, migration-hub, pay-contract, patient-identity | 29 together | 0.7 to 4.4 / 15.6 to 58.9 | 3 to 16 | 15 to 182 / 155 to 438 | 42 together | 0.2% |
| **total** | **679** | | | | **17,239** | |

Per run (ESTIMATE, n = sampled runs, small): PR run mean runner-min: account 14.8 (4), lab 15.9 (3), pharmacy 13.8 (4), provider 17.2 (4), clinic 14 (3, all workflows; the CI test job alone is about 36, MEASURED W46), radiology 7.4 (2), backend-components 5.4 (3), health-twin 4.4 (4), the rest 0.4 to 3.5. Marketplace: `ci.yml` PR run 149 and main run 168 runner-min (MEASURED, W68, 21 PR + 12 main runs); mean over all marketplace workflows 61 per run because many runs are cheap workflows (sampled 5).

**Per PR (AH-V5 MODEL, includes fix pushes, main run, cancelled partials):** about 120 runner-min per merged PR today, about 75 after the planned optimisations.

### If a repo were private (ESTIMATE, matters only for the move to an Organization)
| scenario | runner-min/month | against 2,000 free |
|---|---:|---|
| today, all 17 repos | about 517,000 | 258 times |
| marketplace only | about 439,000 | 220 times |
| clinic only | about 20,000 | 10 times |
| health-twin (the one private repo) | about 140 | 7% |
Billable minutes would be higher (each job rounded up to a minute). Price per minute is not quoted here (UNVERIFIED). Self-hosted runners are the only no-spend route for private repos (SELF_HOSTED_RUNNERS_PLAN, none registered).

## 4. Concurrency and queue-time model
**Supply:** 20 slots x 1,440 min = 28,800 slot-min/day. Practical working supply is 20 x 12 h = 14,400. Measured demand 17,239 is therefore 60% of 24 h supply but 120% of working-hours supply (ESTIMATE; the agents do not work evenly, so real utilisation peaks above the mean).

**Analytic queue model (MODEL, M/M/20, Poisson arrivals, mean job 5 min).** Offered load a = jobs in flight if nothing queued; per agent about 2.4 slots today (derived from AH-V5 closed loop: 2.3 at 1 agent, 2.55 at 2 to 4 agents) and about 1.85 after optimisation.
| offered load a (slots) | utilisation | P(job waits) | mean wait (s) | agents today / optimised |
|---:|---:|---:|---:|---|
| 4.8 | 0.24 | 0.000 | 0 | 2 / 2.6 |
| 9.6 | 0.48 | 0.002 | 0.1 | 4 / 5 |
| 14.4 | 0.72 | 0.117 | 6 | 6 / 7.8 |
| 16.0 | 0.80 | 0.256 | 19 | 6.7 / 8.6 |
| 17.6 | 0.88 | 0.480 | 60 | 7.3 / 9.5 |
| 19.2 | 0.96 | 0.801 | 300 | 8 / 10.4 |
This is a lower bound: a marketplace PR run releases 24 jobs at once, so arrivals are bursty and real waits start earlier. The AH-V5 simulation (bursty, FIFO) gives the realistic numbers below.

**Agents in flight versus wait (reuse of AH-V5 section 4.1, closed loop, 30 min think time, MODEL):**
| agents | job wait P50 / P95 now (s) | merge readiness P50 / P95 now (min) | wait P50 / P95 optimised (s) | readiness optimised (min) | jobs in flight now / optimised |
|---:|---|---|---|---|---|
| 1 | 0 / 230 | 7.4 / 48.7 | 0 / 254 | 3.4 / 35.9 | 2.3 / 2.0 |
| 4 | 0 / 344 | 11.7 / 62.4 | 0 / 266 | 4.2 / 39.5 | 10.2 / 7.4 |
| 8 | 100 / 625 | 14.3 / 70 | 35 / 382 | 7.5 / 51.8 | 16.1 / 14.4 |
| 12 | 531 / 1459 | 30.1 / 119.7 | 166 / 726 | 10.6 / 67.6 | 19.3 / 17.6 |
| 20 | 1520 / 2876 | 52.4 / 219.7 | 598 / 1721 | 30 / 111.6 | 19.6 / 19.5 |
Validation gap (inherited): the model over-predicts the median at high load (measured job queue P50 was 6 to 87 s per repo). Use it for ranking and for the knee. The measured P95 queue per repo in section 3 (35 to 438 s) includes the 23 Dec stall week and is not a steady-state figure.

## 5. Weekly capacity forecast (MODEL, 5 working days of 8 h, current pipelines unless stated)
Supply per week = 20 slots x 480 min x 5 = 48,000 slot-min (practical; 201,600 for a full 7 x 24 week). Demand = agents x 2.4 slots x 2,400 min, capped by supply at about 19.5 slots (97%).
| agents | demand (slots) | runner-min/week | share of 48,000 | merged PRs/week (ceiling) | wait P50 | verdict |
|---:|---:|---:|---:|---:|---|---|
| 1 | 2.3 | 5,500 | 11% | about 55 | 0 s | free |
| 6 | 14.4 | 34,500 | 72% | about 330 | seconds | works, tail P95 minutes |
| 12 | 28.8 wanted, 19.3 served | 46,300 | 96% | about 400 (cap) | 9 min | past the knee: caps required |
| 20 | 48 wanted, 19.6 served | 47,000 | 98% | about 400 (cap) | 25 min | 60% of demand is only queued |
Merged-PR ceiling = 1,200 runner-min/h / 120 per PR = 10 PRs/h x 40 h = 400/week now; after optimisation 1,200 / 75 = 16/h = 640/week (MODEL). With the optimisations the same table reads: 12 agents at 88% load, wait P50 166 s; 20 agents still over the cap (wait 598 s). More than about 12 agents needs more supply than the account has: the options are fewer runner-min per PR (marketplace shard rebalance, impact classifier, draft skip) or fewer simultaneous pushes. A second GitHub account or paid runners would break the no-spend rule and is not proposed.

## 6. Recommended caps per repo
Basis: AH-V5 policy results (section 7 there), restated with the measured shares above. Main push, release and deploy runs are never held or cancelled.
| scope | now | after marketplace rebalance, artifact reuse, impact classifier, draft skip |
|---|---:|---:|
| PR runs in flight, account-wide | **6** | **10** |
| marketplace PR runs in flight | **2** (never 1: agents starve, readiness P95 164 min) | 2 (16 shards) |
| clinic, provider-services PR runs in flight | 2 each | 2 each |
| account, lab, pharmacy, radiology, dental, backend-components, control-center | 1 to 2 each (shares the 6) | same |
| small libraries (contracts, ui-components, migration-hub, pay-contract, patient-identity, workspace) | uncapped (under 1% of minutes each; they still count in the account cap) | same |
| marketplace runner-min/day budget (soft, for the weekly review) | 14,650 measured, aim below 11,000 | 9,200 (62% of today) |
| account runner-min/day budget (soft) | 17,200 measured, aim below 12,500 (about 87% of a 12 h day, the knee) | 11,800 |
| fix pushes | admitted first | same |
| backpressure | 18 or more running with queued jobs for 5 min: admit fixes only | same |
Hard rule for every workflow: `timeout-minutes` and PR-only `cancel-in-progress` concurrency (REPORTED W57; exists in 15 of 18 repos per AH-V5).

## 7. Repo health dashboard SPEC
**Purpose:** one place to see, per repo and per day, how much capacity a repo uses and how healthy its pipeline is, so caps (section 6) can be checked weekly. Report-only, counts only, no names of people, paths, logs or secrets.

**Layers**
1. *Table (this task):* `tools/ci-metrics/repo-health-table.mjs` prints one markdown table: repo, runs/day, P50 and P95 wall, failure %, queue P50 / P95, runner-min/day (ESTIMATE), runs read / total. Sorted by runner-min/day, with a total row. Budget: at most 300 API requests, response cache on disk so a re-run costs 0. Labels in the header comment.
2. *Series (exists):* `collect.mjs --series` appends one counts-only JSON line per repo per UTC day (V11b); `dashboard.mjs` renders the static HTML with inline SVG. The table is the quick read; the series is the history.
3. *Panels to add to the HTML dashboard (later, by the series owner; not in this PR):* (a) stacked runner-min/day per repo with the 11,000 and 12,500 budget lines from section 6; (b) account in-flight sample against the cap of 20; (c) queue P95 per repo; (d) failure % and superseded share.
**Thresholds (reuse `report.mjs` THRESHOLDS, MEASURED rules):** queue P95 over 120 s, failure over 25%, critical job over 80% of the run, parallel efficiency under 0.3. Add: account runner-min/day over the budget two days running, marketplace PR runs in flight over 2.
**Sample-size rule:** a row with fewer than 10 runs read or fewer than 3 job-runs sampled is shown with its counts and never used for a cap decision. The script prints `runs read / total` for that reason.
**Cadence and cost:** daily at most, about 120 requests per run for 17 repos (measured here: 122 for the full table). It must not run in a loop and must stay under the shared hourly limit with other agents.
**Not in scope:** billing figures (endpoint unreachable), repo health scoring and local feedback (DeepSeek), changes to workflows.

## 8. Deliverables, open items
| item | state |
|---|---|
| This document and the evidence JSON | Clinic `claude/w90-cost`, merged to main with `[skip ci]` |
| `repo-health-table.mjs` and its unit test (3 tests; the whole ci-metrics suite, 42 tests, passes locally) | workspace PR, not merged; head SHA in the mailbox note |
| TRACKER row AH-V11 | updated (Claude part) |
| Billing reading | **open, needs the founder or coordinator:** either the `user` scope for the read-only billing report or a look at Settings, Billing and plans. I did not change scopes |
| Fresh data for the in-flight sample (AH-V1a concurrency sampler) | not run here (it polls for an hour); use the existing series |
| Re-run of this table after the marketplace changes land | the cache file makes it free; compare the 14,650 baseline |
