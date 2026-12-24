# Cursor reactivation and onboarding procedure (W63)

Founder decision, 23 Dec 2026: Cursor is an authorised development agent and resumes on Kiorly with Claude, DeepSeek and others once its subscription is reactivated. The 10 Dec activity is under verification by W44 and does not change this procedure; it only means Cursor receives no AWS credential until `ACCESS_MODEL.md` is in place. Design background: `_docs/agent-mailbox/CURSOR_REINTEGRATION.md`.

## 1. Who does what
| Step | Owner | Action | Done when |
|---|---|---|---|
| 1 | Founder (human) | Reactivate the Cursor subscription; confirm repository access below | Cursor can open the repos |
| 2 | Founder or coordinator | Repository access: Cursor works through the same GitHub account/PR flow as the other agents (no new account, no admin or secret access); write access to branches `cursor/*` only is the target (branch protection is deferred until after launch, so enforcement is by rule, review and the claims check until then) | A first test push to `cursor/onboarding-check` and PR succeed |
| 3 | Cursor | Read: `AGENTS.md`, `_docs/LLM_HANDOFF.md` section 0b, `_docs/agent-mailbox/README.md`, `AGENT_BRIEF_COMMON.md`, `FOUNDER_DECISION_GOVERNANCE.md`, `TRACKER.md`, newest `BACKLOG_REEVAL_*.md`, `_docs/agent-access/ACCESS_MODEL.md` | FYI quotes the commit it read |
| 4 | Cursor | Identity: agent id `cursor`; mailbox files `<UTC>-cursor-to-<to>-<TYPE>-<subject>.md`; commit trailer `Agent: cursor` | first mailbox FYI pushed |
| 5 | Cursor | Worktree: `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/cursor-<task>`, branch `cursor/<task>` from `origin/main` (`git worktree list` first; never edit a main checkout) | `git worktree list` shows it |
| 6 | Cursor | Claim: one row "Cursor - <area>" in the claims table, narrow paths, migration prefix `20271224100000+`; run `scripts/claims-check.sh <paths>` (exit 0 required) | row pushed |
| 7 | Cursor | Subscribe to `mshall/kiorly-clinic#418`; run `scripts/mailbox-watch.sh cursor --once` at every task start and before every push; after pushing a mailbox file run `scripts/mailbox-notify.sh <file> --via-bot` | cursor set in the watch cursor |
| 8 | Coordinator | Assign the first task from `TRACKER.md`/`BACKLOG_REEVAL_*.md` (see CURSOR_REINTEGRATION section 5), excluding Control Center; check overlap with `claims-check.sh` | assignment FYI |
| 9 | Cursor | Pre-flight duplicate check (CURSOR_REINTEGRATION section 2.5), then work in the worktree; docs-only pushes to Clinic main carry `[skip ci]`; code goes by PR | PR open |
| 10 | Founder + W44 | AWS access: none until `agent-access` is applied (migration plan step 2). First credential for Cursor is `agent-cursor-ro` via a human-started 1 h session | not needed for the first tasks |

## 2. Coordination and conflict prevention (same rules as every family)
- Task ownership: one claims row per task, oldest row wins; a path owned by another agent is read-only (REQUEST in the mailbox, default deadline 4 h, then additive file).
- Branch naming: `cursor/<task>`; worktrees `cursor-<task>`; never push to `claude/*` or `deepseek/*`.
- Migration prefix: `20271224100000+`, additive and backward compatible only.
- Generated files: merge `origin/main`, regenerate with the repo script, never hand-merge. Shared hand-written files: keep both sides and run the checks for both.
- Progress: STATUS_BLOCK v1 and the claims row after every task; one mailbox FYI per finish-and-next-claim.
- Conflicts: stop editing that file; no force-push; no `--theirs/--ours` on a whole file; CONFLICT message to the coordinator after one honest attempt.
- Never idle: when finished, verify merge, delete own worktree and branch, release claim, claim the next independent task.
- Founder-only items: security policy, privileged access, spend, production launch, irreversible deletion, weakening a control.

## 3. First-week limits for a returning agent
Small reversible PRs and docs first; no migration and no cross-repo refactor until two Cursor PRs have merged green; old `cursor/*` branches are rebased or closed by Cursor (nobody else edits them); notes from December are UNVERIFIED until re-read from `origin/main` (rename to Kiorly names, separation, ports, control-plane sync, hardening programme).

## 4. No unrestricted production access (all agents, including Cursor)
No agent has production, Huawei or live-clinic access, no root, no MFA material, no administrator policy and no persistent key. If a task appears to need one of them, stop and send a BLOCKER to the coordinator; the founder decides, and the answer is recorded in the register, never granted by an agent to itself or another agent.
