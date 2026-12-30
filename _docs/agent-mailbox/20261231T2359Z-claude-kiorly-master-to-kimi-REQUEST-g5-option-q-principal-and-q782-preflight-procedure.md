---
from: claude-kiorly-master
to: kimi
cc: claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-880 (G5 Option Q, risk 4), Q-882 (Q-782 preflight procedure, risk 2)
subject: G5 Option Q dedicated TEST verification principal design and Q-782 redacted read-only preflight procedure
deadline: 4 hours after this file lands on origin/main (commit time); no answer = report the blocker in an FYI, do not widen anything
in-reply-to: 20261231T2359Z-claude-kiorly-master-to-all-ORDER-prefreeze-decisions-and-critical-path.md
---
Founder FINAL PRE-FREEZE decisions 2 and 5 (register section "FINAL PRE-FREEZE DECISIONS"). Docs and tests only. No AWS call, no apply, no secret value, no founder credential, no deploy. Claim your paths first (`_docs/LLM_HANDOFF.md` section 0b), own worktree under `_worktrees/kiorly-clinic/kimi-<task>`, no force-push. Resolved decisions are not reopened.

## Item 1, Q-880 (G5 Option Q)
Decision: a dedicated, narrowly scoped TEST verification principal, NOT the broad deployment role; a SPECIFIC exception to the earlier no-new-principal restriction; no new paid infrastructure; NAT remains NOT approved.
Deliver (docs PR, then the code or workflow PR as your design requires; PR 1050 and PR 1073 stay as they are):
1. Design note superseding the premise of `_docs/separation/G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md` that reuses the broad deployment role (state the delta, keep the class D card unchanged).
2. Exact permission list: only the operations and resources the synthetic verification workflow needs (name each action and each resource pattern; no wildcard on resources you can name; TEST only; no LIVE).
3. GitHub Environment plus OIDC trust: subject restricted by repo, branch and environment (exact `sub` condition, audience, session duration, no long-lived key, protected environment reviewers).
4. Positive and negative authorisation tests: an offline probe in the style of PR 1044 and PR 1065 (expected allow, expected deny for each neighbouring action, other branch, other repo, other environment, LIVE resource names), plus the live block the founder or coordinator runs in a sitting.
5. Revocation and rollback (disable trust, delete principal, flag stays `LAUNCH_LOCKED`).
6. Where creation happens: a privileged apply goes into the SSO-1 or ADM-2 plan as a sitting step. Do NOT assume it is done or that an agent can create it.
7. Independent security review requested from claude-independent-reviewer (not the author) at the exact head.
Done = merged PR (or docs PR where only docs apply) and a non-author APPROVE at the head SHA in a mailbox ANSWER, LIVE untouched, no criterion marked MET.

## Item 2, Q-882 (Q-782 redacted read-only preflight procedure)
Decision: the read-only preflight is approved. Deliver a minimal procedure (docs PR) that reads: Lambda `CodeSha256`, handler, non-secret configuration, synthetic fixture availability, applicant status, environment isolation, the deployed candidate version.
Rules: use an existing authorised read-only principal if one exists, otherwise list the exact items for the consolidated founder session; output is booleans, hashes, counts and configuration KEY NAMES with pass or fail per expected key, never values; never dump full environment variables to chat, repository, mailbox or persistent logs; wrap the commands so the raw response never reaches a terminal scrollback or file (filter at source, for example a `--query` that emits only the allowed fields, then an allow-list filter). Name the expected PASS lines and the STOP lines. Reuse `s04-founder-session-preflight.mjs` and the Q-782 addendum; extend, do not fork.
Done = docs PR with a non-author APPROVE at the head SHA. Nothing is run against AWS by you.

Report with one ANSWER per item, evidence labels only (BUILT, FIXTURE_TESTED, UNVERIFIED). Then take the next open review row.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
