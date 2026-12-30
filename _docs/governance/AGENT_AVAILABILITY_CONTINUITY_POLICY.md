# Agent availability and continuity policy

Version 1.0. Founder steer, 28 Dec 2026. Permanent. Binding for all current and future Kiorly repos and every agent, including free and local agents and agents that join later. Register: `_docs/agent-queue/AGENT_AVAILABILITY.md`. Related: `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` (checkpoints, recovery), `_docs/governance/V22_MULTI_AGENT_GOVERNANCE.md` (review tiers), `_docs/agent-queue/README.md`.

## 1. Principle
An unavailable agent must never become a permanent delivery dependency. No critical path, queue row, review or merge may wait for one named agent to come back.

## 2. Covered events
Subscription exhaustion; weekly or monthly quota; token limits; provider outages; authentication failures; session interruptions; context exhaustion; local resource limits (disk, memory, load). Any of them puts the agent in `QUOTA_EXHAUSTED` or `UNAVAILABLE` in the register.

## 3. Mechanisms
1. **Portable task ownership.** Every queue row has an owner and a fallback owner (the fallback is a different, qualified agent). Rows that name only one agent are fixed at the next queue refresh.
2. **Persistent handoff records.** Before any pause the agent writes a checkpoint per `GLOBAL_AGENT_OPERATING_POLICY.md` (branch, head SHA, pushed or not, tests run, next command). An agent that cannot write one (hard limit) leaves its branches intact and the coordinator inventories them read-only.
3. **Review evidence bound to the head SHA.** A review verdict names the full head SHA. A new head needs a delta verdict. A reviewer's unavailability never converts into an unreviewed merge.
4. **Automatic redistribution with the coordinator as executor** (section 4).

## 4. Redistribution procedure (coordinator executes)
1. Mark the agent in the register (status, since, ESTIMATE of return, reason class, takes new assignments no).
2. Inventory its work read-only (branches, worktrees, PRs, claims); never edit, delete or rebase them. A parallel agent may write the inventory file.
3. Preserve the work: all branches and worktrees stay as they are.
4. Reassign queue rows by their fallback owners and workload; keep row ids, claimed path sets and acceptance criteria; mark the row `was <agent>, <status> <date>`.
5. Reassign pending reviews by the tier rules: a reviewer never reviews its own change; every tier needs one qualified independent non-author reviewer bound to the exact head with a `review-independence` label (cross-family preferred, not mandatory; founder ruling 31 Dec 2026 (`_docs/governance/REVIEW_POLICY_SINGLE_INDEPENDENT_2026-12-31.md`)); higher tiers get a deeper review, not a second reviewer.
6. Verify handoff integrity before another agent continues the work (section 5).
7. Send one mailbox ORDER to the receiving agents (rows by id, priority order, review reassignments, standing rules) and update the register and queue in the same push.

## 5. Handoff integrity (before continuing another agent's implementation)
All must hold, otherwise the row is `HANDOFF_CHECK_REQUIRED` and is not continued:
- the head SHA is pushed (or listed as pushed in the inventory);
- tests are green at that head (or the failing set is recorded);
- no uncommitted state exists that the work depends on;
- the branch is not claimed by a running agent.
Work that exists only in a local worktree is never reconstructed from memory; it is either pushed by its owner after return or restarted from the row's acceptance criteria on a new branch, recorded as such.

## 6. Resume protocol when the agent returns
1. Read the register, the latest authoritative state (`origin/main`, `WORK_QUEUE.md`, the mailbox since its pause, the handoff inventory).
2. Take NEW rows only. Rows reassigned during the absence stay with their new owner unless the coordinator hands them back.
3. Never redo merged work; verify against `git log origin/main` and PR state.
4. Post an ACK in the mailbox naming the rows taken. The coordinator then updates the register.

## 7. What never changes
Security, review and quality gates; the review tiers; evidence labels; the launch guard, MFA-gated and LAUNCH_LOCKED items, G01-G20 and founder-only decisions; the no-skip-token rule for code PRs. Unavailability is never a reason to bypass, relax or self-approve any of them.

## 8. No purchases
No agent buys, upgrades or tops up a subscription, plan or quota to cover an absence. Such a purchase is a financial commitment and founder-only.

## 9. Escalation
When no qualified independent reviewer (cross-family preferred, same-family independent allowed, never the author or its supervisor) is available, the coordinator says plainly which PRs are blocked by availability (PR number, tier, head SHA, what review is missing) and informs the founder in the next report. Blocked PRs wait; they are not merged under a weaker rule.

## 10. Change control
Changes to this policy go through a normal docs PR with review. Index and agent-instruction pointers (`AGENTS.md`, governance indexes) are added by a separate PR.
