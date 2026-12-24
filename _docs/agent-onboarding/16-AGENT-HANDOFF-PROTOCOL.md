# 16 Handoff, claim, acknowledgement and context protocol

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: How work moves between agents without loss: claims, messages, acknowledgements, checkpoints, compression.
- Sources (path@last-commit SHA): `_docs/agent-mailbox/README.md`@10580e66; `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md`@64016a41; `_docs/LLM_HANDOFF.md`@7538edac; `scripts/claims-check.sh`@3808a06a; `scripts/mailbox-notify.sh`@ea73a752
- Status: Approved protocol from the sources. The 16-field list below follows the founder directive of 26 Dec 2026; that directive names 15 items under a label of 16, so business and product context are kept as two fields. If the founder's list differs, the founder's list wins.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


## 1. Atomic claim
1. `git fetch`; `scripts/claims-check.sh <exact paths>` (exit 0 = clean). 2. Add ONE row for yourself in `_docs/LLM_HANDOFF.md` 0b (agent, area, paths, branches, migration prefix, status, next command) and push it alone with `[skip ci]`. 3. The oldest row commit wins; if the push is rejected, rebase, re-run the check, and if another claim now overlaps, send a REQUEST instead of editing. 4. Update the row at each milestone; set DONE with the final SHA when finished.
For the tracker row of the work item, change its status to ASSIGNED then IN_PROGRESS in the same commit as your claim row (single writer per row: your own).

## 2. Statuses (directive 14/15/16)
READY, ASSIGNED, IN_PROGRESS, BLOCKED, IMPLEMENTED, UNDER_REVIEW, CI_VERIFIED, MERGED, TEST_VERIFIED, LIVE_VERIFIED, ENABLED, DONE. The KUXF tracker also keeps its own capability statuses; use the file's own vocabulary for its rows and add the READY/ASSIGNED prefix only to backlog rows.

## 3. Messages and acknowledgement (receipt is never assumed)
- Format: `_docs/agent-mailbox/<UTC yyyymmddThhmmZ>-<from>-to-<to>-<TYPE>-<generic-subject>.md` with front matter (from, to, cc, type, subject, paths, deadline, in-reply-to). Types: REQUEST, OFFER, CONFLICT, ANSWER, FYI, BLOCKER. Subject generic (public). Push, then run `scripts/mailbox-notify.sh <file>` once. Receivers read at task start with `scripts/mailbox-watch.sh <you> --once`. No polling.
- Every assignment needs an ACK from the assignee, written by the assignee: `ACK | agent | UTC time | task id | repo and branch | owned paths | what I understood in my own words (3 lines) | conflicts or blockers | next verified milestone`.
- Receipt is verified only by a reply that contains information that could not be produced without reading the message (your own-words summary, the task id, a challenge value if one was issued). A pushed file or a delivered event proves posting, not reading.
- If an agent has no push access, a human relay may carry its text; the file then states `relayed-by: <name>` and the receipt state is "relayed, not direct".

## 4. The 16-field handoff block (every assignment and every takeover)
1. objective
2. business context
3. product context
4. repo and sources
5. current state
6. founder directives
7. architecture constraints
8. security and clinical constraints
9. dependencies
10. ownership boundaries
11. deliverables
12. acceptance criteria
13. testing
14. deployment
15. rollback
16. reporting
A handoff with an empty field is incomplete; write "none" or "UNVERIFIED" explicitly.

## 5. Checkpoint (before any compression, reset, replacement, limit or end of session)
Content per policy section 4: project identity (repo, branch, worktree, SHAs, PRs), user intent and latest steering, architecture boundaries, execution state (done, active, pending, blocked, uncommitted files, next safe step), validation state, multi-agent state, risks and unverified assumptions. Keep it to a short structured note in `_docs/agent-knowledge/<agent>.md` (one file per agent, only you edit it) or the PR description; never secrets or transcripts. On resume: reload instructions, read the checkpoint, inspect the real tree, branch, PR and CI state, read newer messages, then continue from the next verified safe step; never repeat an operation with an unknown outcome.

## 6. Context compression rules
- Load progressively (tier order in `00`): task context bundle = this task's handoff block + the 3 to 6 files it names + the claims row. Do not load everything.
- Compress at safe boundaries only (after a verified merge or a finished investigation); never mid-migration, mid-deploy, mid-conflict or during an open root-cause hunt.
- Never compress away: security and privacy rules, clinical-safety rules, architecture boundaries, founder directives and founder-only lists, your owned paths, open defects, pending approvals, rejected options with reasons.
- Restore from checkpoints and files, not from conversational memory. If a fact cannot be re-derived from a file or a command, mark it UNVERIFIED.
- Thresholds are in `GLOBAL_AGENT_OPERATING_POLICY.md` section 3; adapt to your own model's real window and label any estimate.

## 7. Usage limit reached
Persist a checkpoint, hand the task back with a structured handoff, continue other independent work, resume later. Never bypass provider limits, never add credits or subscriptions.

## 8. Finishing
Verify the PR merged (exact head), remove your own worktree and branch, release your claim row, write or update your knowledge file, send one FYI (finish and next claim), run `scripts/mailbox-notify.sh`, end with one checkpoint line: repo, branch, PR, head SHA, CI state, next action.
