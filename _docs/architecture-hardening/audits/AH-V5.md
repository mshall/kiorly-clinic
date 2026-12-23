# AH-V5 Runner capacity and concurrency model

## Scope
Read-only. Sources: `gh api` visibility checks, `gh run list -L 100` per repo (marketplace, provider-services, kiorly-clinic), job-level detail for 12 CI runs (4 per repo), 4 workflow files. About 25 API calls, no workflow triggered. Raw data: `scratchpad/rn_*.json`, `scratchpad/jobs/*.json`.

## Findings (ranked)

1. **One marketplace CI run alone fills the account's concurrent-job cap.** MEASURED: marketplace `ci` runs 51198380967, 51202745982 and 51207223669 had peak 19 to 20 jobs running at once and 12 to 13 queued. Each run has 33 to 34 jobs and about 171 billable runner-minutes, with 14 to 15 min wall-clock. Cause is CODE-READ in `kiorly-marketplace/.github/workflows/ci.yml:171` (a 10-shard matrix) plus about 20 other jobs. The peak of about 20 matches the documented GitHub Free limit of 20 concurrent jobs per account (UNVERIFIED here: from GitHub docs, no API exposes it). A second marketplace run, or any provider or clinic run at the same time, queues behind it.
2. **Job queue time is already growing in marketplace.** MEASURED, job `created_at` to `started_at`: p50 7 s and p95 185 s, max 302 s, over 125 jobs in 4 runs. Per-run mean queue rose across consecutive runs: 7.5 s, 26 s, 41 s, 53 s. Provider-services is healthy (p50 7 s, p95 19 s, max 22 s, 40 jobs). Clinic is healthy (p50 6 s, max 18 s, 7 jobs, small sample).
3. **Run-level queue time is not a usable measure here.** MEASURED: 3 repos x 100 runs, run `startedAt - createdAt` was 0 s at p50 and p95. The maxima of about 9,000 to 10,000 s (marketplace 51068325038, 50986100982; clinic 50840835765, 50538398802, 50497157155) are probably re-run attempts or approval waits, because `startedAt` is reset on re-run. Cause UNVERIFIED. The numbers in finding 2 (job-level) are the real queue measure.
4. **All Kiorly repos sampled are public, personal account `mshall` (type User).** MEASURED via `gh api repos/mshall/<repo>`: marketplace, provider-services, kiorly-clinic, ui-components, dental and radiology are all `public`. Not an org. Standard Linux runner minutes on public repos are free and uncounted (UNVERIFIED, docs). Billable minutes are therefore a concurrency load, not a cost. The 2,000 min/month private allowance, the macOS 10x and Windows 2x multipliers, and the 5 concurrent macOS jobs cap would matter only if a private repo or macOS job appeared. All sampled jobs use `ubuntu-latest` or `ubuntu-24.04` (CODE-READ, jobs API labels), so no macOS or Windows exposure. Free plans cannot use GitHub-hosted larger runners (UNVERIFIED, docs). `gh api user` returns no plan field, so the plan itself is UNVERIFIED.
5. **Observed arrival and demand, 3 repos (MEASURED).**

| repo | runs in sample | window | runs/h | job-min per run | wall min per run |
|---|---|---|---|---|---|
| marketplace | 100 (46 `ci`, 53 deploy) | 32 h | 3.1 | 171 | 15 |
| provider-services | 100 (94 `ci`) | 34 h | 3.0 | 31 | 18 |
| clinic | 100 (46 `CI test`, 31 synth) | 84 h | 1.2 | about 18 | 17 |

   Run-wall overlap peak across a repo: marketplace 3, provider 5, clinic 8. Conclusions: provider 89 failure of 100, marketplace 29 failure + 15 cancelled + 48 skipped, clinic 14 failure + 10 cancelled of 100. Failed and cancelled runs still consume runner minutes, so reds are a capacity cost, not just a quality cost (provider-services failure rate is the largest single waste, cause not analysed here).
6. **Concurrency controls exist but are per PR or per ref only.** CODE-READ: marketplace `ci.yml:12-14` groups by workflow + PR number, cancel-in-progress on PRs only; provider `ci.yml:14-16` groups by ref, cancel on PRs only; clinic `ci-test.yml:13-15` and `pr-synth-build.yml:20-22` cancel in progress always. No account-level or cross-repo throttle, no priority tiers (addendum section 7 priorities 1 to 5 are not implemented by anything found). `drain-superseded-ci.yml` exists in marketplace for stale main SHAs.

## MODELED queueing (not measured)
Method: Poisson arrivals of CI runs, repo mix from finding 5 (marketplace 28%, provider 54%, clinic 18%), each run holds its measured mean concurrent-job demand (marketplace 11.2, provider 1.7, clinic 1.0 jobs; billable-min / wall-min) for its wall time (+-30%), single shared pool of 20 slots, fluid backlog. ASSUMPTION: each agent triggers 1 CI run per hour (the real per-agent rate is not measured; the observed windows do not record how many agents were active). Cancel-in-progress savings and failures are not modelled; the model uses mean, not peak, demand, so it understates burst queueing that finding 1 shows.

| agents | mean offered concurrent jobs | share of time offered > 20 | verdict |
|---|---|---|---|
| 1 | 1.2 | 0.3% | idle headroom |
| 3 | 3.5 | 2% | fine |
| 5 | 5.9 | 5% | fine, occasional marketplace queue |
| 10 | 11.6 | 18% | knee: queues form, backlog about 40 job-min |
| 20 | 23.3 | 51% | saturated: offered load above capacity, backlog grows without bound |

First sustained saturation: about 17 agents (offered 20 jobs) at 1 run/agent/h; at 2 runs/agent/h it is about 8 to 9 agents. Knee (queues felt by humans) from about 8 to 10 agents. Headroom today: roughly 2x on average load, but near 0 on burst because one marketplace run can use all 20 slots. The 20 agents case is not supportable on the current shape without changing demand per run; no claim of 20 agents is made without measurement.

## Risks
- Marketplace queue grows with every extra concurrent PR; a deploy or `workflow_run` chain behind CI also queues, delaying merges and deploys (CODE-READ: deploy workflows exist for marketplace, 53 of 100 runs).
- Cross-repo starvation: a marketplace burst delays provider and clinic CI because the cap is per account. Any cap above 20 does not exist on Free.
- Re-run storms after reds (provider-services 89% failures) multiply load.
- The 12-run job sample is small; clinic job statistics (7 jobs) are indicative only.

## Recommended next actions
| # | action | owner (proposed) | priority |
|---|---|---|---|
| 1 | Reduce demand per run before any capacity change: change-detection to skip unaffected shards on PRs, fewer than 34 jobs, keep full suite on main (fits Decision 12 option E). Measure job-min per run before and after | CI speed owner (marketplace) | P0 |
| 2 | Add a concurrency group per repo for heavy jobs (shards) and consider `max-parallel` on the 10-shard matrix so one run cannot take all 20 slots; verify no gate is weakened | CI speed owner | P0 |
| 3 | Investigate provider-services 89 of 100 failed runs; failed runs burn minutes | provider owner | P1 |
| 4 | Record real agent count and CI-runs-per-agent per hour (daily report, addendum section 23) so the model's assumption is replaced by measurement | coordinator | P1 |
| 5 | Re-run this measurement (job queue p95, peak running per account) weekly and when agent count changes | AH-V5 successor | P2 |

Capacity-extension trigger (decision criteria only, nothing to install): consider extra capacity only if, after demand reduction, measured job queue p95 stays above 120 s on main or merge-ready PRs for 3 or more consecutive days, or measured account peak running stays at 20 for more than about 20% of working hours with at most 10 agents. Free-plan limits mean larger runners are not available without a plan or organisation change (UNVERIFIED, docs, and constrained by the zero-spend rule); self-hosted runners would be the only no-fee path and carry security, maintenance and public-repo risk, so they are justified only past that trigger and need a separate security review.

## Open questions
- How many agents were active during the sampled window? (needed to turn the model into a measurement)
- What caused the 9,000 to 10,000 s run-level gaps (approval, re-run, or genuine wait)?
- Is the account actually on GitHub Free? (`gh api user` shows no plan; verify in billing settings by the founder)
- Marketplace CI is also fed by `workflow_run` deploy runs (49 in the sample, mostly skipped): is their slot usage negligible? (not measured)
