---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1311 — post-PR1162 static-job critical path measurement; conditional local split of Repo tooling tests (condition NOT met; nothing built)
note: Read-only `gh run list` / `gh run view` at 2027-01-02T17:37–17:39Z. No workflow edit, no review request, no branch for the split, no installs. Values MEASURED unless labelled ESTIMATE.
---
# Q-1311: post-PR1162 static critical path — condition NOT met, nothing built

## Decision
- PR 1162 (static job split) merged **`2b5fb9820` at 2027-01-02T13:56:19Z**; PR 1161 (shard rebalance) merged **`89e5f812b` at 14:01:12Z**.
- `CI test` runs created after PR 1162: **n=1** — run `53307125693` (pull_request, branch `claude/s06-bookkeeping`, head `273edd112`, created 13:58:03Z, updated 14:06:28Z, success, wall **505s**). No newer `CI test` run exists at 17:39Z.
- **Condition: FALSE.** `static_tooling` = **219s**; `static_unit` = **274s**. `static_tooling` is **not** the longest static job. The second part holds (Repo tooling tests 162s = 74.0% of `static_tooling`), but the required AND fails.
- Therefore **no split was built**, no branch or worktree was created for it, and no review REQUEST is sent. Required check names are unchanged.

## Run 53307125693 — per-job timings (MEASURED; all jobs success)
| Job | Duration | Notes |
|---|---:|---|
| `CI test (integration 1/4)` | 421s | slowest job; 13:58:45Z → 14:05:46Z |
| `CI test (integration 3/4)` | 396s | 13:58:45Z → 14:05:21Z |
| `CI test (integration 2/4)` | 283s | 13:58:45Z → 14:03:28Z |
| `CI test (static unit)` | 274s | 13:58:45Z → 14:03:19Z; longest static job |
| `CI test (integration 4/4)` | 273s | 13:58:45Z → 14:03:18Z |
| `CI test (e2e)` | 254s | 13:58:45Z → 14:02:59Z |
| `CI test (static tooling)` | 219s | 13:58:45Z → 14:02:24Z |
| `CI test (money coverage)` | 208s | 13:58:45Z → 14:02:13Z |
| `changes` | 38s | 13:58:05Z → 13:58:43Z |
| `ci-required` | 31s | 14:05:56Z → 14:06:27Z |
| `CI test` (aggregate) | 5s | 14:05:48Z → 14:05:53Z |

Run wall: 13:58:03Z → 14:06:28Z = **505s**; jobs start at 13:58:45Z (42s after run creation); run tail aggregate/ci-required ≈ 40s after the slowest job.

### static_tooling steps (job total 219s)
| Step | Duration |
|---|---:|
| Set up job | 2s |
| Checkout | 6s |
| Setup Node.js dependencies | 10s |
| Block tracked OpenAI API keys in repo | 2s |
| db-backup Lambda pg_dump client major check (W435) | 0s |
| Passport maintenance gate | 1s |
| CI shard partition covers every integration test file exactly once | 17s |
| Vendored UI kit not edited by hand | 0s |
| Unit tests (web) | 13s |
| **Repo tooling tests** (claims, mailbox, rollback, local CI, passport v2-v4, guides, ci-speed, infra lambdas and edge function) | **162s** |
| Infra unit tests | 4s |
| Post Setup Node.js dependencies | 1s |
| Post checkout / Complete job | 0s / 0s |

### static_unit steps (job total 274s)
| Step | Duration |
|---|---:|
| Set up job / Checkout | 1s / 6s |
| Start Postgres | 20s |
| Setup Node.js dependencies | 13s |
| Run `./.github/actions/ci-test-db` | 30s |
| Typecheck (api + web) | 98s |
| Unit tests (api) | 100s |
| Unit tests (field-visit package) | 1s |
| Post setup / post checkout / complete | 0s / 0s / 0s |

## Integration shard reading (Q-1304)
- Post-PR1162 run `53307125693` shards: **421 / 283 / 396 / 273s** for 1/4, 2/4, 3/4, 4/4; slowest = **1/4 at 421s**; sum 1373s; spread 148s.
- **Q-1304 new-weight reading after PR 1161: still UNMEASURED — 0 runs created after 14:01:12Z.** The only post-1162 run was created 13:58:03Z, before PR 1161 merged, so it carries the old weights; its shard times must not be attributed to PR 1161.
- Prior Q-1304 baseline unchanged: old-weight n=13 (shard medians 375/309/342/305s; slowest median 402s; spread median 128s; 1/4 slowest 8/13) versus one new-weight run `53290852947` (424/367/349/320s; slowest 1/4 424s; spread 104s; wall 733s dominated by static 649s). Re-reading needs ≥3 post-1161 runs; not met.

## Overlap with held local heads (`.github/workflows/ci-test-reusable.yml`)
Heads that touch the workflow (all local-only):
- Q-1250 `7838b2b2c`; Q-1256 `e5f489901`; Q-1258 Lows `4221f4abb`; Q-1260 `9009a4999`; Q-1261 `5f7244b62`; Q-1248 r4/r5/r6 `8211252a3` / `55e2c3938` / `b331097d6`; Q-1282 `9c10dae3d`.
- Q-1283 and its N7 chain (`9988657b9` → `b6c44ee05`) touch **no** workflow file (only `scripts/separation/n7-mutants.mjs` and its test).
- Shared files touched by several of the above: `scripts/ci/ci-test-aggregate.mjs` + test, `scripts/ci/e2e-build-artifact.mjs` + test, `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs`; Q-1256/Q-1258/Q-1260/Q-1261 also `scripts/playwright-ci-webserver.sh`; Q-1282 touches the workflow + drift test only.
- **No split branch was built, so no overlap was created.**
- Required check names (unchanged, none removed): `CI test (static tooling)`, `CI test (static unit)`, `CI test (integration 1/4)`, `CI test (integration 2/4)`, `CI test (integration 3/4)`, `CI test (integration 4/4)`, `CI test (money coverage)`, `CI test (e2e)`, aggregate `CI test`, `ci-required`.

## Gain if the split were built — ESTIMATE only
Splitting Repo tooling tests (162s) into 2 balanced groups would cut ~80–90s from `static_tooling` (≈219s → ≈130–140s), **ESTIMATE** (not built, not measured). On this sample `static_unit` (274s) and `integration 1/4` (421s) are already longer; `static_tooling` finishes at 14:02:24Z, 55s before `static_unit` and 3m22s before the slowest shard. **ESTIMATE run-wall gain ≈ 0s.** It only helps if the static jobs become the critical path.

No build, no code paths touched. Worktree for this report removed after push.

worktrees removed: 1 (this report worktree), kept: 3 (2 owned dirty held: clinic q501, pharmacy w583; 1 canonical provider-services checkout)
