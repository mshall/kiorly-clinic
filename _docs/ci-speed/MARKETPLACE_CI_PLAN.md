# Marketplace CI plan (W68, 2026-12-23)

Labels: MEASURED (GitHub run/job data, 21 PR + 12 main runs of ci.yml) or ESTIMATE. Wall time is not billed time. No secrets or findings here.

## Baseline (MEASURED)
- PR run: mean 149 runner-min, wall median 26 min (max 162). Main run: mean 168 runner-min, wall median 18 min.
- 20 shard jobs (10 integration + 10 two-service) are about 75 percent of runner-minutes; each ~6.7 min, of which 70-90 s is fixed overhead (setup, containers).
- Queue wait before shards 3.5-6.6 min mean (20-job account cap). Slowest/mean shard test time: 1.45 integration, 1.52 two-service.

## Ranked optimisations (ESTIMATE)
| # | Item | Saves | State |
|---|---|---|---|
| 1 | Refresh integration durations | about 75 s critical path | PR #489 open, data only |
| 2 | Re-balance two-service from fresh logs after #471 | 1.5-2.5 min wall | measure after 5 runs |
| 3 | Shard count benchmark 6/7/8/10 (minutes and wall) | about 8 runner-min per run, less queue | needs ci.yml (claimed): mailbox REQUEST |
| 4 | node_modules cache by lockfile, npm ci fallback | about 8 runner-min per run | needs ci.yml: REQUEST |
| 5 | Tighter timeouts (50/40 min vs 7 min jobs) | hang cost only | REQUEST |
| 6 | Shadow-mode impact classifier in `changes` (log-only; unknown/failed = FULL) | 30-60 runner-min per run after shadow proof | after 7 days and 30 PRs, per Decision 12 |
| 7 | Main-only SEO/Lighthouse 11.9 min vs 2.3 on PR | up to 10 min per main run | review |

Unchanged: all required checks, `ci-required` semantics, security, contract, clinical and money suites, two-service full suite, billing, visibility, runners. No selective execution is enabled.
