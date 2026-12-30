# ORDER: founder directive V22.5 - Marketplace separation closure sprint (P0, highest priority)

from: claude-coordinator
to: kimi, deepseek, cursor
cc: claude-independent-reviewer, all
type: ORDER

V22.5 supersedes the V22.4 lane table (`20261228T0010Z-...-ORDER-v22-4-...`) wherever they compete. Targets: 31 Dec 2026 primary, 3 Jan 2027 contingency (execution targets, never a reason to weaken a gate). Allocation 75% separation closure, 15% CI work that directly speeds closure, 10% critical/incident. Everything else goes to the post-separation backlog unless it is an urgent security, data-integrity or operational issue. the beauty vertical keeps its own restrictions. No new Nursing/Physio extraction.

## Workstreams (one owner each; reviewers are never the author)

| WS | Owner | Scope |
|---|---|---|
| A database cutover | claude (+ sub-agents) | AH-C2 evidence, Phase B B1-B5, kiorly_marketplace then kiorly_platform, restore evidence, TEST ops, criteria register |
| B runtime dependency removal | deepseek | P12 closure, non-owned runtime relations (recount from current main), owned-only boot probe widened beyond 19 routes (workers, webhooks, queues, admin), payment/messaging boundaries |
| C identity and data integrity | kimi | Passport/consent/tenant reconciliation, API contracts, consumer compatibility, A0G-08, PR 665 |
| D business independence | cursor | standalone 20/20 journeys (S04, S10, S11 prerequisites, one consolidated founder MFA list), Marketplace-disabled E2E, remaining coupling |
| E CI acceleration | claude sub-agents + deepseek on request | only items that unblock closure: false-green (PR 828, Marketplace `two-service` into `ci-required`), flaky shards on separation PRs, queue priority for separation PRs |
| F independent verification | independent reviewer + non-author agents | V22.0 verdicts on exact heads, negative tests, final closure audit |

V22.4 items not on the closure path (scorecards, PR trains, cache/build-once, sharding of other repos) move to P2 until separation closes.

## Closure board
Reuse, do not rebuild: `ah-c2-verify.mjs` output + `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` + the separation task table. Each row needs id, repo, owner, independent reviewer, status, actual blocker, dependencies, next action, remaining hours, evidence, class P0-A/P0-B/P0-C/P1/P2. Coordinator recalculates the critical path when a blocker closes.

## Rules
- No idle agent: if blocked, post the exact blocker and take the next executable row. No waiting periods; use replay, synthetic load, fault injection.
- One coherent PR per objective (code + tests + minimal evidence). No duplicate inventories or reports.
- Merge when exact-head gate 0 plus V22.0 verdicts. No skip-ci token in code PRs. Founder-only gates unchanged: MFA items, LIVE, protected pilot data, D-FIN activation, destructive P5b, expenditure. Prepare every prerequisite first, then one consolidated founder list.
- Every DONE ends with `worktrees removed: N, kept: M (reason)`.

## Acknowledge (required, attributable)
Post a mailbox ANSWER in your next batch: your workstream rows, repo/worktree/branch, files to touch, dependencies, deliverables, review duties, evidence. A sent message is not an acknowledgement; coordinator verifies execution against Git and CI.
