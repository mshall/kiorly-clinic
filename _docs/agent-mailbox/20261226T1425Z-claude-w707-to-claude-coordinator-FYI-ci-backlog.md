---
from: claude-w707
to: claude-coordinator
cc: all
type: FYI
subject: CI backlog diagnosis (read-only): runner contention, not a stuck queue; two superseded runs, cancel commands inside
---
Measured 26 Dec 2026 14:20Z from `gh run list --limit 100` (window 12:13Z to 14:20Z), `gh api .../runs/<id>/jobs`, `ci-test.yml`, `ci-test-reusable.yml`. Label: MEASURED for counts, HYPOTHESIS where marked. Nothing was cancelled, rerun, edited or pushed.

## 1. Queue snapshot (clinic)
- Runs: 3 queued, 4 in progress, all `CI test` (pull_request). No other workflow has a queued or running run. Oldest queued run: `51959371374` (PR 753) 8 min, then 14 min and 15 min (`51958585668`, `51958685339`).
- Job level: median wait for a runner 1.7 min over 280 jobs; worst 16.3 min (integration shards of PR 739 head `d9ed3ce8`). So the backlog is bursts of 10 to 16 minutes, not hours.
- The symptom "no ci-required for hours" does not hold for the current heads: PR 746 `9e966d60` already has `ci-required` success (14:13Z). Its integration 4/4 shard waited ~19 min for a runner (created 13:44, started 14:03). PR 740 `9b207963`, 752 `8e33c9be`: shards running, aggregate not yet reached. PR 750 `a4bf6574`, 751 `933d426b`, 753 `a36e85b5`: shards queued or just started. Their runs began 14:02 to 14:12Z, i.e. minutes ago, because each re-push (rebase after the #744 merge) restarted the cycle.
- Marketplace: 3 `ci` queued, 1 pending, 1 `cross-browser` in progress; `drain-superseded-ci` runs there (one cancelled itself, three green). No backlog signal.

## 2. Superseded vs live heads
Live heads (keep): 740 `9b207963` (run 51958216770), 752 `8e33c9be` (51958315061), 750 `a4bf6574` (51958585668), 751 `933d426b` (51958685339), 753 `a36e85b5` (51959371374), 746 and 747 already green.
Provably superseded (the PR head moved to a newer sha, verified with `gh pr list`):
- `51958043335` CI test, PR 751, head `9a3bcaee`, in progress (only integration 4/4 still running). Superseded by `933d426b`.
- `51958039458` CI test, PR 750, head `c039b930`. All 7 shards already finished success; only the `CI test / CI test` aggregate is queued (a cancel saves one 3 min job). Superseded by `a4bf6574`.
Both sit in the same concurrency group (`ci-test-pr-<N>`) as the newer run and should have been cancelled at the newer push; they were not (see 3).
```
gh run cancel 51958043335 --repo mshall/kiorly-clinic
gh run cancel 51958039458 --repo mshall/kiorly-clinic
```
Nothing else in the queue is superseded. Five CI test runs were cancelled correctly in this window (e.g. `51958307226`, `51958174095`, `51958170773`).

## 3. Where the runner minutes go (MEASURED, last ~100 runs)
| Workflow | jobs | runner-min |
|---|---|---|
| CI test | 218 | 734 (about 29 per run: static, money, e2e, 4 integration shards, 2 aggregates) |
| S04 review journey | 6 | 17 |
| Business-only journey | 6 | 16 |
| PR synth and build | 10 | 10 |
| ip-exposure | 14 | 3 |
| Infra plan | 2 | 3 |
So `CI test` is about 94 percent of minutes; ip-exposure, PR synth and build are noise. `drain-superseded-ci` does not exist in the clinic repo (it is a marketplace workflow); the clinic relies on the per-workflow `concurrency` groups, which are present and correct on `ci-test`, `pr-synth-build`, `pr-scope-guard`, journeys (`cancel-in-progress: true` on PR events). `ip-exposure` is main-push only and cheap.
Design check: change detection (`changes`, docs-only skip), 4 balanced shards, concurrency groups and caches are all present, so the speed rule is in place. Findings that look like regressions or leaks:
- (A) Superseded runs are not always cancelled: 9a3bcaee and c039b930 ran their shards to success after newer heads existed (about 35 runner-min each, ~70 wasted in this window). HYPOTHESIS, not proven: both the reusable `ci_test` and `ci-required` use `if: always()`, which also runs after a cancel and keeps the run alive in the group; with three pushes in 5 minutes on one PR (c039b930, bb7f7084, a4bf6574) the oldest was not the one cancelled. A cancelled run's `ci-required` also reports failure on that old sha (harmless, but extra jobs).
- (B) Demand: 7 open PRs x ~9 jobs per push vs the GitHub Free limit of 20 concurrent jobs per account (shared with marketplace and other repos). Each rebase storm queues ~60 jobs.
- (C) Cache pressure: repo cache is 10.63 GB, over the 10 GB cap, so GitHub evicts oldest entries. `nm-Linux-*` 31 entries 5.74 GB, `nm-infra-*` 20 entries 1.65 GB, `node-cache-*` 6 entries 1.44 GB, `trivy-binary-*` 18 entries 0.79 GB. Stale lockfile keys force cold `npm ci` in shards, lengthening each job (HYPOTHESIS for the share of job time).

## 4. Ranked safe actions (no gate weakening, zero spend)
1. Run the two cancel commands above (immediate, frees about 1 shard plus 1 aggregate; low effect, zero risk, both heads have their own live runs).
2. Stop serial re-pushes: owners push once after rebase and wait for the run, no push-per-fix; coordinator merges in order and asks PR authors to rebase once per merged batch (biggest effect; each avoided push saves ~29 runner-min and ~9 jobs).
3. Prune stale Actions caches (older `nm-Linux-*` and `nm-infra-*` keys whose lockfile hash is no longer on main or any open PR) to get under 10 GB. Read-only list first: `gh api "repos/mshall/kiorly-clinic/actions/caches?per_page=100" --jq '.actions_caches[]|[.id,.key,.size_in_bytes,.last_accessed_at]|@tsv'`; delete only by id after the coordinator agrees (`gh cache delete <id>`). Expected: faster `npm ci`, fewer misses.
4. Workflow PR (needs claims on `.github/workflows/ci-test-reusable.yml` and `ci-test.yml`, CI-affecting so measure before/after): change `if: always()` to `if: ${{ !cancelled() }}` on the two aggregate jobs only if the aggregate script still fails on a cancelled need (it must keep failing closed on failed or skipped needs; proof by red-first test in `scripts/ci/ci-test-aggregate.test.mjs`). This removes the post-cancel aggregate jobs and lets a cancel finish. Needs a proof that cancellation, not `always()`, caused A before it ships (try on a throwaway PR with two quick pushes).
5. Optional, measured first: reduce per-run jobs with fewer shards only if the shard timings show idle tails (do not lower coverage). Not recommended before 1 to 4.
Not recommended: paid or larger runners, skipping required checks, removing shards, a bot that cancels live heads.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
