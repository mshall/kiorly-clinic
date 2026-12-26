# V22.3 CI admission control and workload-aware agent counts (workstream C, sections 05 and 06)

**Date:** 2026-12-27. **Author:** W883. **Risk:** 2 (read-only tooling plus a design note; no workflow, setting, billing or secret is touched). **Reviewer:** Kimi (adversarial) per the V22.3 STEER.
**Evidence labels:** MEASURED, CODE-READ, DESIGN (proposed rule, not yet proven), UNVERIFIED. Nothing here claims a saving; section 7 says how to measure one.

## 1. Problem and non-goals

Agents push in parallel and the account runs hosted CI on GitHub Free. The standing rule today is prose: push heavy code only if fewer than 5 queued runs. It is applied by hand, per repository, and it ignores that the 16 repositories share one account. This design turns the rule into a read-only command that agents run and quote in the mailbox.

Non-goals (all stated honestly):
- It does **not** control GitHub scheduling. We cannot reorder, reserve or prioritise hosted runs. The tool only tells an agent when pushing now would add to an already deep queue.
- It is **advisory**. Nothing blocks a push. A skipped check is a process violation, not a technical failure. It must not become a required status check (that would be a workflow change, needing a risk-3 record).
- No new always-on service, no spend, no cancelling of other agents' runs, no weakening of any gate.

## 2. The tool: `scripts/ci/ci-admission.mjs`

Read-only. Per repository it makes two `gh run list` calls (`--status queued`, `--status in_progress`, one page of 100) across the 16 public Actions-enabled Kiorly repositories (the list comes from `V222_REPOSITORY_ADOPTION_MATRIX_2026-12-27.md` section 3.1; the 11 private repositories have Actions disabled and use local CI, so they cannot queue hosted runs). That is 32 calls per invocation, run sequentially.

```
node scripts/ci/ci-admission.mjs --class pr --repo kiorly-marketplace
node scripts/ci/ci-admission.mjs --class heavy --repo kiorly-clinic --json
node scripts/ci/ci-admission.mjs                       # all classes, table
```

Exit codes (distinct, so agents and scripts can branch): **0 OK**, **10 DEFER**, **20 UNKNOWN**, 2 usage error. With `--class all` the code is the most restrictive of the non-security classes (UNKNOWN > DEFER > OK), because security is never delayed.

### Decision per class of work (defaults, all overridable with `--th-<name> N`)

| Class | Meaning | DEFER when | Note |
|---|---|---|---|
| `docs` | lightweight docs push (docs-only fast path) | account queued >= 20 | docs runs are cheap; only a very deep queue holds them |
| `pr` | normal PR push | account queued >= 5 (the existing rule) | starvation exemption in section 4 |
| `heavy` | heavy suites (full integration, large shards) | account queued >= 5, or the target repo has >= 2 queued of its own, or account in_progress >= 10 | needs `--repo`; without it the answer is UNKNOWN |
| `deploy` | deploy-relevant main push | account queued >= 10 | never cancel an in-flight deploy run to make room; one deploy at a time still applies |
| `security` | security fix or recovery | never | always OK; numbers printed for information only |

The numbers behind each decision are always printed: account queued and in_progress totals, per-repo counts and the age of the oldest queued run, how many reads failed, and whether any page was full. `--json` gives the same for the mailbox.

The thresholds above are **DESIGN defaults**, not measured optima. Only the value 5 for `pr` and `heavy` is an existing rule. Tune them from the data in section 7, not by feel.

### Fail-safe behaviour (never fail open)

- HTTP 403 or 429 (rate limit): retried up to 2 times with exponential backoff (2 s, 8 s by default), then that read is UNKNOWN.
- Any other error, a missing `gh`, or output that is not a JSON array: UNKNOWN for that read, not retried, never counted as zero.
- If any read is UNKNOWN the answer is UNKNOWN, never OK. The one exception is DEFER: a partial read is a valid lower bound, so if the counts already seen breach a threshold the answer is DEFER (more queued runs can only make it worse). The starvation exemption is disabled on a partial read.
- A full page (100 runs) is treated as "at least 100": it can only push toward DEFER.
- `security` is the only class that stays OK on UNKNOWN, by design (P0 work is never delayed).

An agent that gets UNKNOWN does not push heavy work on its own judgment: it waits for the rate limit window, or asks the coordinator in the mailbox. Docs and PR pushes on UNKNOWN follow the same rule, because we cannot tell the queue is short.

### Tests

`scripts/ci/ci-admission.test.mjs`, 19 tests on fixture JSON with a fake `gh` (no network, no sleeping): thresholds at the boundary (4 vs 5), heavy extra rules, starvation exemption and its limits, rate-limit backoff delays and recovery, non-retried errors, malformed output, partial-read lower bound, full-page truncation, security never delayed, distinct exit codes, argument validation, and the repository list. Run: `node --test scripts/ci/ci-admission.test.mjs`.

## 3. Priority classes

| Priority | Work | Admission behaviour |
|---|---|---|
| **P0** | security fixes, recovery of a broken main or a broken deploy | never delayed by the tool; may push at any queue depth; announce in the mailbox |
| **P1** | critical-path Marketplace separation (stays first priority per the STEER) | uses the normal rules, but when two agents are deferred the P1 agent goes first (section 5); P1 never gets to exceed the `heavy` limits either, because a deep queue slows its own runs |
| **P2** | everything else (V22.2/V22.3 tooling, docs programmes, refactors, research) | normal rules; first to yield when the queue is deep |

P0/P1/P2 only orders who waits. It does not weaken any gate: no skipped check, no relaxed threshold, no artificial green.

## 4. Starvation prevention for small repositories

A busy account-wide queue is mostly Clinic and Marketplace. A small repository with nothing queued or running should not wait behind them for a cheap PR. Rule: a `pr` push is exempt from the 5-queued limit when **all** hold: the read is complete, the target repository has 0 queued and 0 in_progress runs, and the account total is below 10. The exemption never applies to `heavy`, `deploy` or when any read failed. It is a DESIGN rule; it adds at most a few runs. Its effect on the large repositories is **UNVERIFIED** and should be checked with the section 7 data. The tool also prints the age of each repository's oldest queued run, so a run that has waited unusually long is visible and the coordinator can intervene (for example by asking a heavy agent to pause).

## 5. Batching agent pushes

Each push runs CI again, and superseded runs only cancel within the same PR. Rules for agents (extend the existing "fresh rebase before every push, at most 2 PR runs in flight"):

1. One push per coherent unit. Commit locally as often as wanted; push when the unit is done and the local checks have passed. No push-per-small-fix.
2. Run the CI-equivalent local steps first (typecheck, unit tests for the touched area). A push that fails CI for a reason the local run would have shown is a wasted run.
3. Docs and mailbox files for one task go in one commit, pushed once with the allowed skip token. Docs follow-ups are batched, not sent one per file.
4. While the answer is DEFER, keep committing locally, then push once when it clears. Do not push to "hold a place".
5. A review comment that needs a fix is batched with every other pending fix into one push.
6. Never split a PR artificially to look smaller (STEER rule).

## 6. How agents consult the tool, and the mailbox

1. Before a push that triggers CI, run the command for your class and repository. Paste the one-line result into the PR comment or the DONE mailbox file (`admission: class=pr repo=kiorly-x OK queued=3 in_progress=4 at <UTC time>`).
2. DEFER: do not push. Check again after the window the output suggests (no polling loops: at most one check every 5 minutes, same as the existing `gh pr checks` rule). If the work is P0 say so and push.
3. UNKNOWN: treat as DEFER for everything except P0; after one retry in 5 minutes, send a mailbox REQUEST to the coordinator naming the failure (rate limit or other).
4. The coordinator can use the same output to hold PR mode (the existing "hold-PR mode" referenced in agent assignments) with numbers rather than a feeling.
5. The tool reads only public run metadata through the user's own `gh` login. It sends nothing anywhere and writes nothing. Every agent running it consumes API quota (32 calls per run); do not loop it.

## 7. Recording and measuring throughput per agent

No new service. Each DONE or IDLE mailbox file carries one line (`[throughput]`):

`[throughput] agent=<name> window=<start>..<end> active_h=<n> prs_merged=<n> reviews_done=<n> ci_runs_triggered=<n> deferrals=<n> unknown=<n>`

Sources: merged PRs per agent by branch prefix `<agent>/` (`gh pr list --state merged --search "merged:>=<date>"`), review records from the mailbox files (V22.0 review records bound to a SHA), runs triggered from `gh run list --user` or the PR check count, deferrals from the quoted admission lines. Agent-hours are the agent's own declared active time, an estimate, labelled as such. The coordinator folds these lines into the existing V22.2 metrics (no separate dashboard). Until at least a few days of lines exist, no throughput number is a measurement.

## 8. Honest limits

- Hosted scheduling is not controllable. GitHub decides runner assignment, ordering and fair-share between our repositories and others.
- The account concurrent-job cap is **UNVERIFIED**. GitHub documents plan-based concurrency limits for standard hosted runners (the Free plan is much lower than paid plans), but we have not confirmed the cap that applies to this account, nor whether the 16 repositories share it. The `heavyInProgress` threshold of 10 is an assumption standing in for it. Verify by reading GitHub's current limits page and by watching whether `queued` grows while `in_progress` plateaus (record the plateau value).
- `gh run list` shows run-level `queued`, not job-level waiting. A run marked `in_progress` can still have jobs waiting for a runner. The queue number is a proxy, not a wait time. The adoption matrix measured job-level queue separately.
- The counts are a snapshot. Two agents can both see OK and push together. The 2-runs-in-flight rule and the mailbox announcement reduce this; the tool cannot remove it.
- It sees only the 16 listed repositories and only runs visible to the agent's `gh` token. Runs in repositories outside the list that share the account's runners are invisible to it.
- Rate limits: 32 calls per invocation is small against 5,000 per hour for an authenticated user, but many agents on one login share that budget. That is why UNKNOWN exists.
- A DEFER thresholds table tuned on guesses can cost throughput by waiting needlessly. That is why section 7 exists: change a threshold only with data.

## 9. Workload-aware agent counts (section 06)

The pool size is not an objective. The objective is verified work completed per unit of time at acceptable quality. More agents help only while the shared resources (CI runners, reviewers, merge queue, the coordinator's attention) are not saturated.

Measure, per window (for example one coordinator day):
- completed PRs (merged on exact-head green) per agent-hour,
- completed independent reviews per agent-hour,
- rework: PRs needing more than one push after review, red-main incidents, reverted PRs,
- time in DEFER or UNKNOWN per agent (waiting cost),
- account queued and in_progress at the sampling time, and the age of the oldest queued run.

Procedure: record these for several different agent counts under comparable workload. If completed PRs plus reviews per agent-hour fall, or the DEFER and wait time rise, as the count rises, the system is saturated at the lower count: stop adding agents and keep the best count seen. Do not claim a best count from one window; it is a hypothesis until at least a few windows at different counts agree. Do not maximise the count blindly: an extra agent that mostly waits in DEFER costs the same as one that works.

Until data exists, keep the standing pool rules from the existing memory and assignments unchanged. This section changes no pool size.

## 10. Status (evidence ladder)

| Item | Status |
|---|---|
| `ci-admission.mjs` plus 19 fixture tests | IMPLEMENTED locally (not pushed, not merged) |
| One live read-only run against the 16 repositories | MEASURED once (exit 0, 0 queued, 3 in progress at that moment); a single sample, no conclusion |
| Thresholds other than the value 5 | DESIGN, UNVERIFIED |
| Starvation exemption effect | UNVERIFIED |
| Account concurrent-job cap | UNVERIFIED |
| Throughput recording and agent-count study | DESIGN; no data yet |
