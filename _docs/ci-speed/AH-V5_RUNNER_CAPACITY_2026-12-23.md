# AH-V5 runner capacity and concurrency audit, simulation of 1 to 20 agents (23 Dec 2026)

**Status:** MODEL + MEASURED inputs. Docs and a local tool only: no workflow, required check, runner, billing or visibility setting changed. No GitHub API call was made for this task (all inputs come from existing evidence files).
**Tool:** `tools/ci-capacity-sim/` in kiorly-workspace (PR #531, not merged). Reproduce: `node tools/ci-capacity-sim/run.mjs --every 15,30,60 --seeds 8`, `--study policy`, `--study sensitivity`. Evidence of every number below: `AH-V5_RUNNER_CAPACITY_2026-12-23.evidence.json`.
**Labels:** MEASURED = read from `gh` data by `tools/ci-metrics` (sampled, see `sample_share`); ESTIMATE = my split or assumption; MODEL = simulation output; UNVERIFIED = not checked.
**Founder constraints in force:** GitHub Free personal account, hard cap 20 concurrent jobs account-wide, zero incremental spend, repos stay public.

## 1. Answer in five lines
1. **The cap is already the bottleneck.** Measured demand is about 16,200 runner-min/day, about 22 concurrent jobs over a 12 h working day against a cap of 20 (ESTIMATE/MODEL, D-E snapshot 23 Dec). In the model that is the band of 8 to 12 agents, which is past the knee.
2. **Knee (median job waits over 60 s), current pipelines:** 4 agents if every agent pushes a PR every 30 min regardless of progress (open loop, 8 PRs/h); 8 agents if agents wait for green and think 30 min (closed loop, about 10 merged PRs/h). **After the planned optimisations:** 8 and 12 agents (about 15 PRs/h). MODEL.
3. **One repo decides it:** marketplace is 83 to 88% of the runner minutes and 74 to 81% of all queue wait in the model, because one PR run is 24 jobs wide in a single stage, wider than the cap on its own (MEASURED run minutes 149/run, W68; width from `ci.yml`, CODE-READ).
4. **Optimisations help, policies help less:** the planned optimisations cut runner-min per merged PR from about 120 to about 75 (MODEL) and move the knee up by one step (4 to 8 open loop, 8 to 12 closed loop). Admission and ordering policies only move waiting from the queue to the agent side; they do not create capacity.
5. **Recommended limits (section 7):** at most **6 PR runs in flight account-wide and at most 2 marketplace PR runs** today, **10 and 2** after the optimisations; fixes first, then cheapest first; main push runs are never held and never cancelled.

## 2. Inputs (MEASURED unless marked)
Source: `D-E_SNAPSHOT_2026-12-23T1420Z.evidence.jsonl` (7 day window, 18 repos), `MARKETPLACE_CI_PLAN.md` (W68), `D-E_CI_METRICS_AND_RISK_REGISTER`, `D-E_ADOPTION_MATRIX`, `SELF_HOSTED_RUNNERS_PLAN.md`. Profile file: `tools/ci-capacity-sim/profiles.json`.

| repo | share of agent pushes (7 d runs) | PR run: runner-min (critical job) | stage width | failure rate | note |
|---|---:|---|---:|---:|---|
| marketplace | 29% (666) | 149 (about 22 min) | 24 | 27% | 20 shards (10 api + 10 two-service) + 1 long web/e2e job + 3 small; split into jobs is an ESTIMATE constrained to the measured total and critical job |
| workspace | 27% (610) | 2 | 2 | 15% | cheap |
| control-center | 11% (262) | 7.5 | 2 | 30% (66 to 89% measured, W46 fixes assumed) | |
| backend-components | 9% (215) | 7.5 | 6 | 7% | |
| provider-services | 7% (163) | 25 (12.2 min job) | 7 | 30% (98% measured, distorted by the stall) | |
| clinic | 6% (146) | 36 (20.3 min job) | 2 | 14% | 4 integration shards exist but the measured critical job is one 20 min job |
| account, pharmacy, lab, radiology, dental | 2% each | 7 to 14 | 2 to 4 | 4 to 24% | one 5 to 8 min job each |
| ui-components, business-mobile, small libs | 5% together | 1 to 4 | 1 to 2 | 11 to 18% | |

Account background (ESTIMATE): 20 small scheduled jobs per hour (uptime, mailbox events, dependabot). Main runs: marketplace and others run on a push after merge with the repo's probability; Clinic about 20% (merges use `[skip ci]`). Deploy jobs are part of main runs.

## 3. Model in one paragraph
One global FIFO queue, 20 slots. A run is stages of parallel jobs. A PR cycle is: push, run, fix push after 6 min on failure (failure chance halves each time), green, then a main run with the repo's probability. 25% of pushes get a follow-up push 2 to 12 min later which cancels the in-flight **PR** run (main runs are never cancelled). Open loop = a new PR every X min per agent whatever happens (stress test, finds the knee). Closed loop = X min think time after green (what agents really do; throughput self-limits). 8 h window, 30 min warm-up, 8 seeds pooled, deterministic; neighbouring cases differ by up to about 10% from noise. Queue wait is per job (creation to start), the same definition as `tools/ci-metrics`. Readiness is intent to first green PR run, including the time a push is held by a policy.

**Validation (honest gap):** measured job queue P50 per repo was 6 to 87 s and P95 169 s to 2,777 s (the P95 includes the 23 Dec stall). The model gives P50 100 to 530 s at 8 to 12 agents, so it **over-predicts the median at high load**, probably because real agent activity is not uniform over 8 h and real GitHub scheduling is not strictly FIFO (UNVERIFIED). Use the model for ranking and for the position of the knee, not for absolute waits. A lone agent on marketplace waits about 250 s at P95 in the model, and W68 measured 3.5 to 6.6 min mean wait before shards: same order, because 24 jobs do not fit in 20 slots.

## 4. Simulation results (MODEL)
Columns: queue wait P50/P95 (s), merge readiness P50/P95 (min), mean jobs in flight (utilisation of the 20 slots), share of time with all 20 slots busy. "current" = pipelines as of 23 Dec; "optimised" = planned list (section 5) with 40% of pushes to draft PRs (ESTIMATE).

### 4.1 Agents think 30 min after green (closed loop, realistic)
| agents | current: wait s | current: readiness min | current: in flight (util), at cap | optimised: wait s | optimised: readiness min | optimised: in flight (util), at cap |
|---:|---|---|---|---|---|---|
| 1 | 0 / 230 | 7.4 / 48.7 | 2.3 (12%), 6% | 0 / 254 | 3.4 / 35.9 | 2 (10%), 5% |
| 2 | 0 / 254 | 8.2 / 59.4 | 5.1 (26%), 15% | 0 / 258 | 3.4 / 35.1 | 3.3 (17%), 8% |
| 4 | 0 / 344 | 11.7 / 62.4 | 10.2 (51%), 36% | 0 / 266 | 4.2 / 39.5 | 7.4 (37%), 23% |
| 8 | 100 / 625 | 14.3 / 70 | 16.1 (80%), 70% | 35 / 382 | 7.5 / 51.8 | 14.4 (72%), 57% |
| 12 | 531 / 1459 | 30.1 / 119.7 | 19.3 (97%), 95% | 166 / 726 | 10.6 / 67.6 | 17.6 (88%), 78% |
| 16 | 892 / 2009 | 33.7 / 155.7 | 19.7 (99%), 98% | 377 / 1082 | 19.9 / 87.9 | 19.1 (96%), 92% |
| 20 | 1520 / 2876 | 52.4 / 219.7 | 19.6 (98%), 97% | 598 / 1721 | 30 / 111.6 | 19.5 (98%), 96% |

### 4.2 A new PR every 30 min per agent whatever happens (open loop, stress)
| agents | current: wait s | current: readiness min | current: in flight (util), at cap | optimised: wait s | optimised: readiness min | optimised: in flight (util), at cap |
|---:|---|---|---|---|---|---|
| 1 | 0 / 248 | 8.2 / 60.7 | 3.8 (19%), 11% | 0 / 256 | 3.1 / 34.8 | 2.7 (13%), 7% |
| 2 | 0 / 306 | 11.4 / 71.4 | 8.8 (44%), 31% | 0 / 262 | 3.3 / 38.9 | 4.5 (22%), 13% |
| 4 | 102 / 702 | 15.1 / 75 | 14.7 (74%), 63% | 0 / 288 | 5.7 / 41.2 | 9.6 (48%), 32% |
| 8 | 2246 / 5139 | 70.4 / 302.9 | 19.1 (96%), 94% | 271 / 1218 | 16.4 / 78.5 | 17.1 (86%), 77% |
| 12 | 3777 / 8031 | 97.3 / 419.1 | 19.6 (98%), 97% | 1436 / 3674 | 53.7 / 192.4 | 19.3 (97%), 95% |
| 16 | 7614 / 14209 | 182.9 / 900 | 19.7 (99%), 98% | 2482 / 5404 | 84.2 / 349.5 | 19.5 (97%), 96% |
| 20 | 9627 / 19274 | 208.7 / 1014.1 | 19.7 (99%), 98% | 4035 / 9194 | 123.1 / 594.8 | 19.6 (98%), 97% |

Open-loop rows beyond the knee show an unbounded backlog (waits of hours); real agents would stop pushing, which is what the closed loop shows. They are useful only to place the knee.

### 4.3 Knee by push rate (first agent count with median job wait over 60 s)
| think time or push interval X | open loop current | open loop optimised | closed loop current | closed loop optimised |
|---|---:|---:|---:|---:|
| 15 min | 4 | 4 | 8 | 8 |
| 30 min | 4 | 8 | 8 | 12 |
| 60 min | 8 | 12 | 12 | 16 |

Account utilisation passes 90% at 8 agents open loop / 12 agents closed loop (current, X 30) and at 12 / 16 (optimised). Capacity in PRs: at about 1,200 runner-min/h (20 slots) and 120 runner-min per merged PR (current, incl. fix pushes, main runs and cancelled partial runs) the ceiling is 10 merged PRs/h; at 75 (optimised) it is 16/h. MODEL spread across cases: 109 to 130 current, 67 to 82 optimised.

### 4.4 Who dominates (MODEL, 12 agents, closed loop)
| repo | share of runner-min | share of queue wait |
|---|---:|---:|
| marketplace | 88% current, 84% optimised | 80% / 81% |
| provider-services | 4% | 5% |
| control-center | 2% | 2% |
| clinic | 1.5 to 2% | about 1% |
| backend-components, workspace | 1% each | about 4% each (many small jobs wait behind shard bursts) |

Measured cross-check: marketplace `ci` was 13,297 of 16,178 runner-min/day (82%, ESTIMATE, sample share 0.03). The measured stall of 23 Dec (about 20 hung Control Center jobs with no timeout held every slot, REPORTED in the D-E register) is the failure mode of this same cap: **one workflow without `timeout-minutes` can consume the whole account**, so job timeouts are a capacity control, not hygiene (R1/R2).

## 5. Effect of the planned optimisations (MODEL, 12 agents closed loop unless stated)
| change | wait P50/P95 s | readiness P50/P95 min | runner-min per PR | verdict |
|---|---|---|---:|---|
| current pipelines | 531 / 1459 | 30.1 / 119.7 | 119.5 | baseline |
| all planned items, draft share 40% | 166 / 726 | 10.6 / 67.6 | 75.1 | main gain |
| same, draft share 0% (no draft-skip) | 255 / 885 | 15.1 / 70.7 | 86 | draft-skip is worth about 11 runner-min per PR |
| same, draft share 20% / 60% | 236 / 747 and 200 / 731 | 14.1 / 63.7 and 12.0 / 64.3 | 81.5 and 76 | diminishing past about 40% (within noise) |
| marketplace shards 20 to 16 (work conserved) | 93 / 698 | 9.8 / 60 | 71.5 | best single extra change: stage width 20 fits the cap |
| marketplace shards 20 to 12 | 147 / 736 | 13.4 / 64.9 | 80 | longer shards, not better |
| scan burst (8 weekly scans at once) vs staggered over 40 min | 150 / 679 vs 139 / 643 | 10.2 / 54.1 vs 9.2 / 58.1 | 71.4 vs 70.6 | below noise at this load; cheap, keep (R6) |
| no cancel-superseded (counterfactual) | 664 / 1762 | 28.7 / 126.3 | 126.1 | cancel-superseded for PR runs is worth about 5% of minutes and 20% of wait: keep it |
| marketplace share of pushes x2 / x0.5 (current) | 831 / 2074 and 151 / 821 | 46 / 167 and 12 / 62 | 160 and 70 | the mix is the biggest uncertainty: marketplace volume alone swings the account |

Items in the "planned" list and where each acts in the profile: marketplace shard rebalance (slowest/mean 1.45 to 1.10), artifact reuse and node_modules cache (about 1.15 min per shard, W68 items 3 and 4 and the 34 to 59 s setup measured per two-service shard), impact classifier (35% of marketplace and 25% of provider PRs run a light set; shadow mode first per Decision 12), draft-skip (needs the shared `aggregate` action change and a coordinator OK on required-check semantics, adoption matrix), Clinic build-once (about 3 min). Two caveats: (a) the marketplace critical path is one long web/e2e job of about 22 min (85% of the run, measured critical share), so shard work cuts minutes and queue but **not** wall time; (b) account, pharmacy, lab and provider are one 7 to 12 min job each, so sharding them would shorten wall time but costs runner-min and slots, which is the wrong trade while the cap is saturated.

## 6. Policies (agent and coordinator side)
GitHub offers no queue priority and no "at most K runs" for a workflow. A `concurrency` group allows one running plus one pending run and **cancels the older pending run**, so a repo-wide group would silently drop other PRs' runs. Limits must therefore be applied by the agents and the coordinator before pushing, and by the existing per-PR groups after.

| policy | simulated? | result (12 / 20 agents, optimised unless stated, closed loop) | recommendation |
|---|---|---|---|
| Cancel superseded **PR** runs only, never main, release or deploy | yes | section 5: wait 531 vs 664 s | keep (exists in 15 of 18 repos) |
| Global cap on PR runs in flight, fixes first, then cheapest first | yes | cap 4: wait 104 / 126 s P50 at 12 / 20 agents vs 166 / 598 uncapped; held 3 / 6 min P50; cap 6: 161 / 303 s; cap 8: 127 / 411 s; cap 10 never binds at 12 agents | **yes**, cap 6 now, 10 after optimisations |
| Per-repo cap | yes | marketplace 1: wait P50 0 s but readiness P95 164 / 348 min (agents starve); marketplace 2: wait 68 / 154 s, readiness 8.6 / 12.9 min P50, 78 / 162 P95 | **marketplace 2**; never 1 |
| All repos capped at 2 or 1 | yes | cap 2: wait 75 / 164 s, readiness P95 77 / 163 min; cap 1: readiness P95 171 / 301 min | no (starves small repos) |
| Cheapest-first vs FIFO admission | yes | readiness P50 about 1 min better at 12 agents and 6 to 19 min better at 20 agents (cap 4: 22 vs 41 min), similar throughput; slightly worse P95 for expensive PRs (cap 4: 139 vs 128 min) | yes, with an age limit: a held push older than 30 min goes first |
| Batching (a push to a PR whose push is still held is merged into it) | yes (inside the caps above) | lowers held runs and runner-min per PR slightly | yes: do not push every commit, push when the previous run for that PR is done or a fix is needed |
| Current pipelines with cap 6 + marketplace 2 | yes | 133 / 168 s wait vs 531 / 1520 s uncapped, readiness P50 14.8 / 17.8 vs 30 / 52 min, P95 151 / 323 min (worse tail) | **use now**, tail is the price |
| Staggered schedules | yes | below noise at this load | do it (R6), cheap |
| Draft PRs skip heavy suites | yes (planned) | section 5 | after the `aggregate` change is approved |
| Self-hosted runners | no | policy: private repos only, none registered (SELF_HOSTED_RUNNERS_PLAN) | no capacity relief for the public repos |

## 7. Recommended limits for the coordinator
Two groups of numbers. **Agents** are agents with an open PR whose CI is running or pending; think time about 30 min between PRs.

| limit | now (pipelines of 23 Dec) | after marketplace rebalance, artifact reuse, impact classifier and draft-skip |
|---|---:|---:|
| Agents actively pushing PRs to CI-heavy repos at the same time | **6** (hard stop 8) | **10** (hard stop 12) |
| PR runs in flight account-wide (admission cap) | **6** | **10** |
| Marketplace PR runs in flight | **2** | **2** (with 16 shards) |
| Other single repo PR runs in flight | 2 (clinic, provider) | 2 |
| Fix pushes (red run repair) | always admitted first | same |
| Main push runs | never held, never cancelled; at most one marketplace main run at a time while the PR cap is full | same |
| New agents added beyond the limit | wait for a free admission slot; do not push drafts to burn slots | same |
| Backpressure trigger (R1) | running 18 or more with queued jobs for 5 min: admit fixes only until it clears | same |

Operating rules: (1) one coordinator-owned admission list (no extra API polling: one `gh api` read of in-flight runs per decision window, shared); (2) order = fixes, then age over 30 min, then cheapest repo first; (3) push once per PR per run: no stacked pushes while a run for the same PR is under 50% done unless it fixes a failure; (4) no scheduled job within 10 min of another (stagger weekly scans over 40 min); (5) every unattended job keeps `timeout-minutes` (audit R2); (6) cheap checks first and `changes` before shards (already shared action); (7) revisit limits after each optimisation lands by re-running the tool on a fresh `tools/ci-metrics` snapshot.

## 8. Findings that need a decision or an owner
| # | finding | owner | needs |
|---|---|---|---|
| 1 | Marketplace PR run is 24 jobs wide in one stage, above the cap of 20; 16 shards fits and is the best single extra change in the model | W68 (marketplace CI) | `ci.yml` is claimed; shard benchmark 6/7/8/10 per MARKETPLACE_CI_PLAN item 3, after the separation HOLD |
| 2 | The critical path of a marketplace run is one long web/e2e job; sharding does not shorten wall time | W68 | read job internals, measure first (Decision 12) |
| 3 | Draft-skip and impact classifier are the second biggest lever and need the shared `aggregate` action change (required-check semantics) | coordinator | OK on semantics, as in the adoption matrix |
| 4 | Admission cap and per-repo cap are coordinator process, not workflow code | coordinator | adopt the limits in section 7 in the mailbox protocol (AH-V8) |
| 5 | Marketplace share of pushes swings the whole account (x2 doubles waits); keep marketplace pushes batched | all agents | rule 3 above |
| 6 | Model over-predicts median wait at high load | W72 / CI-speed owner | calibrate with `collect.mjs --sample-concurrency` samples (R1 indicator, not yet running) |

## 9. Limits of this study
Single global FIFO and no runner start latency; failures are whole-run, not per job; the split of marketplace and Clinic into jobs is an ESTIMATE constrained to measured totals; the push mix is the 7 day run count of one busy week that included the separation burst (sensitivity in section 5); background load is a flat ESTIMATE; draft share, follow-up push rate (25%) and fix delay (6 min) are assumptions; GitHub's real scheduler order and the plan's job cap behaviour on bursts are UNVERIFIED docs. Nothing here is DEPLOYED. Nothing was written to any repo except this document, its evidence file, the claims row and the tool PR.
