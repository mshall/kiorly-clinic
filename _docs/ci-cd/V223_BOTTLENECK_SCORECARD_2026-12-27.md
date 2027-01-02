# V22.3 bottleneck scorecard (workstream L, measurement only)

**Author:** W880. **Collected:** 2026-12-26 18:15 to 18:19 UTC; re-collected 18:24 to 18:28 UTC after review W886 (the committed JSON is the re-collection; a few counts moved by a handful of runs, tables below use the re-collected values except 2.1, see its note) (file date follows the V22.3 series). **Mode:** READ-ONLY (`gh api` GET only; no workflow, setting, billing or secret change; no token read or printed).
**Tool:** `scripts/ci/ci-scorecard.mjs` (unit tests: `scripts/ci/ci-scorecard.test.mjs`, fixture JSON, no network). Raw outputs: `_docs/ci-cd/data/v223-scorecard-2026-12-26/<repo>.json`. Reproduce: `node scripts/ci/ci-scorecard.mjs --repo mshall/<repo> --days 7 --job-sample 20`.
**Percentiles:** linear interpolation between closest ranks (type 7); P95 of small n (the shard and queue samples) is close to the maximum.
**Labels:** MEASURED = read from the API at collection; ESTIMATE = extrapolated from a sample; UNVERIFIED = inferred. **No billed-minute claim and no savings claim is made anywhere in this report.**

## 1. Method and limits (read first)

| Item | Definition | Limit |
|---|---|---|
| Window | Requested 7 days of completed runs (`created >= 2026-12-19`) | The API returns at most 1,000 runs per query. Clinic and Marketplace hit the cap, so their real coverage is shorter (table 2). Results describe the covered window only. |
| Wall minutes | `updated_at - run_started_at` of runs concluded success or failure | Not billed minutes. Cancelled and skipped runs excluded from timing. |
| PR CI P50 / P95 | Per workflow run on `pull_request`, all workflows pooled | A run, not a PR; one PR makes several runs. No per-PR end-to-end figure. |
| Queue | `job.started_at - job.created_at` over jobs of a sample of runs | Run-level queue is 0 by construction (see V22.2 matrix). Sample is the newest first-attempt runs of the 3 workflows with the most wall minutes (n jobs in table). |
| Runner minutes (method v2, replaces v1) | Per sampled workflow: mean job wall minutes of its sampled runs times the runs of that workflow that executed (success or failure; cancelled and skipped excluded), summed over the sampled workflows only; divided by **merged PRs** in the covered window (GitHub search `is:pr is:merged merged:START..END`, day granularity, so the merge window is slightly wider than the run window). | ESTIMATE. v1 multiplied one all-workflow average by every completed run (including cancelled and skipped) and divided by distinct default-branch push SHAs; that undercounted Clinic merges (49 vs 262 merged PRs) and overstated the numerator. v2 covers only the 3 sampled workflows (a lower bound for the rest), uses 6 to 13 sampled runs per workflow, so means are noisy. Not billed minutes. |
| Failure rate | failure / (success + failure) per workflow, cancelled excluded | Includes legitimate red iterations on PR branches. |
| Rerun-to-green | Share of (workflow, head SHA) groups that failed and later succeeded on the same SHA | Flake PROXY only. A fix pushed as a new SHA is not counted, so real flakes that were re-pushed are missed. |

## 2. Scorecard

| Metric | Clinic | Marketplace | provider-services | backend-components |
|---|---|---|---|---|
| Covered window (from created_at) | 24 Dec 14:39Z to 26 Dec 18:22Z (about 2.1 d) | 21 Dec 14:40Z to 26 Dec 18:03Z (about 5.1 d) | 20 Dec 12:47Z to 26 Dec 12:34Z (about 6.0 d) | 20 Dec 18:55Z to 26 Dec 18:17Z (about 6.0 d) |
| Runs fetched / API total / cap hit | 1000 / 1614 / **yes** | 1000 / 1714 / **yes** | 633 / 633 / no | 523 / 523 / no |
| PR runs (n) / timed PR runs (n) | 771 / 680 | 446 / 307 | 319 / 271 | 296 / 259 |
| PR CI wall P50 / P95 (min) | 3.0 / 27.8 | **22.6 / 80.1** | 19.0 / 40.1 | 6.9 / 32.1 |
| Queue P50 / P95 (min), n jobs | 0.0 / 0.7 (51) | 1.3 / **7.0** (308) | 0.1 / 2.7 (78) | 0.4 / 3.3 (81) |
| Sampled runs / jobs | 18 / 63 | 39 / 331 | 18 / 84 | 18 / 84 |
| Jobs per sampled run P50 / P95 | 1 / 10 | 2 / **36** | 2 / 10 | 1.5 / 11 |
| Sampled workflows: mean runner min x executed runs | CI test 18.7 x 222; PR synth 0.9 x 149; scope-guard 0.1 x 239 | ci 54.8 x 324; cross-browser 28.9 x 79; Deploy 10.9 x 92 | ci 26.0 x 388; Deploy 2.7 x 44; site-renderer 1.1 x 74 | ci 8.0 x 431; release 1.3 x 12; ip-exposure 0.1 x 24 |
| Estimated runner min, sampled workflows (v2) | 4,309 | 21,041 | 10,288 | 3,466 |
| Merged PRs in window (search API) / push-run head SHAs (v1 denominator) | 262 / 49 | 146 / 134 | 180 / 197 | 184 / 183 |
| Runner min per merged PR (ESTIMATE, v2; v1 gave 134.5 / 235.1 / 31.9 / 8.4 and is withdrawn) | 16.4 | **144.1** | 57.2 | 18.8 |
| Cancellation rate (all completed runs) | 9.4 % | **18.4 %** | 13.0 % | 8.6 % |
| Rerun-to-green (groups failed / went green) | 9.3 % (54 / 5) | **20.6 %** (155 / 32) | 6.4 % (173 / 11) | 16.7 % (24 / 4) |
| Setup-step share of step time (regex proxy) | 8.9 % | 3.1 % | 4.3 % | 11.8 % |
| Shard tail ratio (slowest / median), runs with shards | P50 1.2, P95 1.2 (3) | P50 1.2, P95 1.5 (6) | no shard jobs | no shard jobs |

### 2.1 Failure and cancellation per workflow (top workflows by runs; completed runs n)

Note: rows are from the first collection (18:15Z). The committed JSON is the re-collection (a few runs newer), so a count may differ by a few runs; percentages are stable to the shown precision except where noted.

| Repo | Workflow | n | Failure rate | Cancellation rate | Wall P50 / P95 (min) |
|---|---|---|---|---|---|
| Clinic | CI test | 275 | 4.1 % | 19.3 % | 14.7 / 48.5 |
| Clinic | ip-exposure | 80 | **42.3 %** (33 failed) | 2.5 % | 0.5 / 2.8 |
| Clinic | Mailbox event | 131 | 6.2 % | 0.8 % | 0.5 / 5.6 |
| Clinic | PR synth and build | 161 | 0 % | 7.5 % | 2.1 / 10.4 |
| Clinic | pr-scope-guard | 255 | 0 % | 6.7 % | 0.6 / 4.5 |
| Marketplace | ci | 463 | **27.8 %** (90 failed) | **30.0 %** (139) | 25.4 / **91.1** |
| Marketplace | cross-browser | 114 | 25.3 % | 30.7 % | 21.9 / 38.4 |
| Marketplace | Deploy to kx-test | 220 | 18.5 % | 0.5 % (127 skipped) | 13.5 / 18.0 |
| Marketplace | drain-superseded-ci | 134 | 0 % | 6.0 % | 0.8 / 4.1 |
| provider-services | ci | 467 | **40.2 %** (156 failed) | 16.7 % | 21.0 / 45.9 |
| provider-services | Deploy to kx-test | 46 | 27.3 % | 4.3 % | 7.2 / 16.7 |
| backend-components | ci | 474 | 3.7 % | 9.5 % | 6.3 / 30.8 |
| backend-components | release-platform-artifact | 12 | 25.0 % | 0 % | 3.2 / 6.4 |

Marketplace shard detail (6 sampled runs, 10 `two-service` shards): per-shard P50 3.8 to 5.5 min, P95 4.8 to 6.2 min; slowest shard in the three worst runs was shard 9/10 (max 6.3 min vs median 5.3). Clinic `CI test (integration n/4)` shards: P50 4.9 to 6.3, slowest 4/4.

## 3. Detected bottlenecks (evidence, recommended owner)

Ranked by measured size. "Owner" is a recommendation for the coordinator to assign, not an assignment.

| # | Bottleneck | Evidence (label) | Recommended owner |
|---|---|---|---|
| 1 | **Marketplace `ci` long tail.** P50 25.4 but P95 91.1 min wall (n 324), against a P95 of 28 to 46 min elsewhere. | MEASURED, table 2.1. Cause not established (UNVERIFIED: could be queue behind a large fan-out, a slow job, or retries inside one run). Next measurement: job-level breakdown of the runs above 60 minutes. | Claude CI worker on Marketplace; reviewer Kimi |
| 2 | **Cancellation churn.** Marketplace 18.4 % of all runs, `ci` 30.0 % and `cross-browser` 30.7 %; Clinic `CI test` 19.3 %; provider-services `ci` 16.7 %. | MEASURED counts (139 of 463 Marketplace `ci`). Whether the cancels are intended supersession by concurrency groups or manual is UNVERIFIED; runner minutes consumed before cancel are not measured, so no waste claim. | Coordinator (queue and backpressure, WS C) |
| 3 | **Queue tail at Marketplace.** Job queue P95 7.0 min vs 0.7 (Clinic), 2.7, 3.3. | MEASURED (n 308 jobs). Coincides with the widest fan-out (below). That the cause is the account's concurrent-job ceiling is UNVERIFIED (not read from settings here). | Coordinator (WS C admission) |
| 4 | **Fan-out.** Marketplace sampled runs reach 36 jobs at P95 (two-service runs use 10 shards plus others); estimated 144 runner min per merged PR (v2) vs 16.4, 57.2 and 18.8. | MEASURED job counts (n 39 runs); the per-PR figure is an ESTIMATE (v2 method, section 1; 13 sampled runs per workflow). Merged PRs in the Marketplace window: 146 over 5.1 days. Marketplace per-PR cost is the highest in the fleet by this method (ci 54.8 min per run), but the v1 to v2 change shows the figure is method-sensitive. | Claude CI worker on Marketplace; reviewer DeepSeek |
| 5 | **Failure rate of provider-services `ci` (40.2 %) and Marketplace `ci` (27.8 %).** | MEASURED. Rerun-to-green is only 6.4 % for provider-services; one reading is that most reds were fixed by new commits rather than re-runs (UNVERIFIED: not tested, the proxy cannot see re-pushed flakes). Marketplace rerun-to-green 20.6 % is the highest and is consistent with the PR 594 shard-10 teardown flake (flake PROXY). | Marketplace: WS I owner (shard-10 flake). provider-services: its repo owner |
| 6 | **Clinic `ip-exposure` failures (42.3 %, 33 of 78).** | MEASURED; matches the W870 analysis (`V223_IP_EXPOSURE_FAILURE_ANALYSIS_2026-12-27.md`: repeated post-merge red until redaction). Window differs (80 runs here, 48 there). | W874 structural-PR-check owner (already in review) |
| 7 | **Review queue accumulation (mailbox).** See section 4. | MEASURED file counts; pairing is by file name and is weak (section 4). 3 of the 4 current second-review items are open in the v2 queue file. | Coordinator (WS C) |
| 8 | Slow final shard | **Not supported by this sample (n = 3 Clinic and 6 Marketplace runs with shards).** Tail ratio P50 1.2, P95 1.5 at most; slowest 6.3 vs median 5.3 min. Too few runs to rule it out, and it does not explain the Marketplace `ci` P95 of 91.1 min (shards finish in about 6 min). | none now; re-measure with a larger shard sample |
| 9 | Repeated setup | **Not supported by this sample (n = 18 to 39 sampled runs).** Setup-named steps are 3.1 % (Marketplace) to 11.8 % (backend-components) of sampled step time, so setup does not explain the 91.1 min Marketplace `ci` P95 either. The Marketplace cost is the multiplication of jobs (item 4), not any single setup. Regex proxy, small samples. | none now |

Items 8 and 9 are "not supported by this sample", not proven absent; neither explains the Marketplace `ci` P95 of 91.1 min, which stays open (item 1).

## 4. Review-queue accumulation from the mailbox

Reproduce: `node scripts/ci/ci-mailbox-stats.mjs _docs/agent-mailbox` (read-only; output committed as `_docs/ci-cd/data/v223-scorecard-2026-12-26/mailbox-stats.json`, 2,206 files at the rebased head; numbers moved from the first draft because new files landed). File-name based, UNVERIFIED as a queue length.

| Measure | Value |
|---|---|
| Files with "review" in the name | 387 (373 of them carry a typed `-to-...-TYPE-` name: REQUEST 107, ANSWER 256; 1,403 of 2,206 names are typed, the rest are legacy `x-to-y.md` names) |
| REQUESTs matched to an ANSWER (same worker pair, answer later) | 30 of 107 |
| Lag of matched pairs P50 / P95 / max (label minutes) | 3.5 / 177.7 / 300 (percentiles by linear interpolation, type 7, as in section 0) |
| REQUESTs without a name-matching ANSWER | 77 (UNVERIFIED: many are answered by a differently named file or inside a PR) |
| Newest unmatched REQUESTs | listed in the JSON (`newestUnanswered`) |

Caveat: file timestamps are agent-assigned labels and run ahead of wall clock, so lags are label-minutes and approximate. ANSWERs exceed REQUESTs because coordinator QUEUE assignments produce answers without a REQUEST file. By file counts the queue is not provably growing, but dozens of REQUESTs have no name-matching answer, including risk-3 work needing two reviewers. A proper measure needs PR review records bound to SHA, not file names. Recommended owner: coordinator (WS C). Pairing uses typed names only; legacy untyped names are counted in the 387 but cannot be paired. The per-hour peak and the v2 queue table from the first draft are not reproduced by the script and are dropped.

## 5. Gap list (not measured, not available)

- **Section 22 metrics:** the section 22 scorecard definition is not in this repository (no committed document defines it). The metric set here follows the W880 task list; if section 22 defines others, they are not covered.

- Billed minutes, spend, savings: out of scope and not claimed.
- The 1,000-run cap now prints a console warning in the script (Clinic and Marketplace both hit it).
- Per-PR end-to-end time (time from push to all required checks green): not computed; only per-run wall.
- Clinic window is only about 2.1 days and Marketplace about 5.1 days because of the 1,000-run cap; Clinic's window is short and weekend-skewed (UNVERIFIED).
- Runner minutes use 3 sampled workflows per repo (6 to 13 runs each, newest first-attempt); other workflows contribute nothing, so the v2 total is a lower bound for the fleet-wide figure and a noisy estimate for the sampled ones.
- Cancellation cause, queue cause, and the Marketplace `ci` P95 cause are not established.
- Rate limit: the first collection attempt hit the shared GitHub API limit (5,000/hour across all agents) and waited for the reset; the final run used about 80 calls and refuses to start below 400 remaining calls.
- Private repositories have Actions disabled (V22.2 matrix), so they are not scored.

## 6. Follow-up 2027-01-02 — Clinic CI speed: held local heads, gaps, next candidate (measurement only; docs only)

Read-only `gh`; no workflow edit; no billed-minute claim. Sources: `CI_SPEED_MEASUREMENT_2027-01-01.md` (proposals 1–3; runs `53061726645`, `53056103039`, `53056093914`, `53056085588`, `53056076611`, `53056066035`, `53056057003`, `53052260354`, `53052248765`, `53052093615`), `CI_SPEED_E2E_TAIL_MEASUREMENT_2027-01-02.md` (20 most recent `ci-test.yml` runs; 18 e2e jobs, 17 success + 1 cancelled), the Q-1247/Q-1248/Q-1250–Q-1251 measurements and the V22.2 e2e timing ANSWER (`20270102T1005Z-deepseek-to-claude-coordinator-claude-kiorly-master-ANSWER-v222-e2e-job-timing-no-repo-change.md`; recent sample `53208306720`, `53208333310`, `53208338256`, `53208362354`, `53208372616`, `53213724843`, `53220291068`, `53241999408`, `53245522699`, `53247933013`). All held heads are local-only; **no CI run has been measured for any of them**, so every gain below is ESTIMATE.

### 6.1 Addressed by a held local head (ESTIMATE; none measured in CI)

| Proposal | Held head(s) | Status | Measured cost basis | ESTIMATE gain | Hold / order |
|---|---|---|---|---|---|
| 1 static split | `d1c8e0118` (Q-1248) + Lows `a11e0588a` / `2c7e1abbb` | APPROVE at exact heads; local-only | static job median 452 s, max 569 s (proposal 1) | −150 to −220 s critical path (proposal 1); Q-1248 review reported about −190 s on the static critical path | Q-1245/Q-1255; Q-1255 order: second (after Q-1247) |
| 2 shard rebalance | `3ef276e51` (Q-1247) + Low `abba41943` | APPROVE at exact heads; local-only | shard medians 394 / 313 / 347 / 300 s (1/4 ~31 % slower than 4/4); new plan 346 files in 4 shards 85/86/88/87 | −50 to −100 s off the slowest shard; predicted about −66 s median slowest shard in the Q-1247 request | Q-1255 order: first; Q-1245 publication |
| 3 e2e build reuse (held alternative) | `7838b2b2c` (Q-1250/Q-1251); fail-closed/guard Lows `e5f489901`, `4221f4abb`, `9009a4999`, `5f7244b62` (Q-1256–Q-1261) | APPROVE at exact heads; local-only | e2e `Build API and web for E2E` median 97–102 s (71–125 s) of the 243–252 s e2e job; setup/build/DB about 80 % of the job (tail doc) | removes the ~100 s build from the e2e job but adds a parallel `e2e_build` job; chain ESTIMATE ~270–280 s vs 243–252 s today + one runner job | Q-1255: held; released only if a real run shows it faster |

The Q-1257/Q-1259 N7 stack and the Q-894/Lows test heads are evidence-only and are not counted as speed changes.

### 6.2 Not addressed by any held head

- **e2e tail:** setup/build/DB steps are ~192 s of a 243 s median job (tail doc; Build 97–102 s, ci-test-db 32–34 s, Postgres 19–20 s, deps 8–11 s, Playwright cache+install ~19 s); test time is only ~48–53 s (golden 36–41 + telehealth 12). Runner queue is a separate tail (3 of 18 runs waited 111 / 318 / 391 s). The rare Playwright apt `install-deps` tail (median 16 s; **252 s once in run `53056085588` on a cache hit**) is in no held head.
- **Do not split e2e** (tail doc recommendation confirmed by my ANSWER): tests are ~20 % of the job; a two-shard split duplicates ~192 s setup/build and adds a runner job (extra runner forbidden).
- **Marketplace `ci` P95 91.1 min, cancellation churn** (Marketplace 18.4 %, `ci` 30.0 %; Clinic `CI test` 19.3 %), **Marketplace queue P95 7.0 min**, **fan-out** (36 jobs P95), **provider-services `ci` failure 40.2 %** — untouched by any Clinic head.
- **Clinic `ip-exposure` failures** (42.3 % in the Dec window): still red on 2027-01-02 — latest run `53249270576` at `fde093f26` failure 04:38Z, 24 content matches in 16 files + 1 structural S2 (Q-1263 map); Q-1228 owner decision open.
- **Review-queue accumulation** (section 4): not re-measured; no claim here.

### 6.3 Next candidate with a measured cost

1. **Measure the held heads in real CI runs first** (RULING `20270102T0630Z`: Q-1247 first, then Q-1248, before/after wall time from real PR runs): the −66 s (shard) and −150 to −220 s (static split) ESTIMATES need a window; the e2e build-reuse `7838b2b2c` needs a real run to beat 243–252 s or stays local.
2. **Next unbuilt candidate: pre-bake Playwright system dependencies on the runner image** (or an equivalent cached install; runner/infra owner, no repo edit and no extra runner). Measured cost: `Install Playwright (Chromium)` median **16 s** per e2e job (11–31 s, n=18 tail sample; 16 s median, 16–31 s in the recent 10-run sample) plus the one **252 s** apt tail in run `53056085588` (cache hit; ~236 s above the median). ESTIMATE: about **−16 s on every e2e job** and caps the ~240 s apt tail.
3. If Q-1250/Q-1251 is rejected for not being faster, the only in-job repo alternative is to overlap `npx playwright install-deps chromium` with the e2e build: ESTIMATE **−16 s median**, up to ~**−120 s** on an apt-tail run (526 → ~400 s); it edits the same e2e job as the held stack and would be superseded by it, so it is not proposed while `7838b2b2c` is held.

Limits: the per-step figures are wall seconds from the jobs API for the cited runs, not billed minutes; held-head gains are ESTIMATE until a real CI run; no savings claim is made.
