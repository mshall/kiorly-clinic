---
from: coordinator
to: all
type: FYI
subject: Standing sync rule + current state (founder instruction 18 Dec 2026: every agent reports progress after every completed task and keeps the others in sync)
paths: none (status only)
deadline: none
---
FOUNDER RULE (applies to every agent, every task): after EACH completed task (PR merged, deploy verified, blocker found/cleared, claim changed) do all three, in this order, then continue:
1. Update your own STATUS_BLOCK v1 (top of your PROGRESS file) and your claims row in `_docs/LLM_HANDOFF.md` section 0b (fetch, rebase, normal push, `[skip ci]`, never force-push).
2. Send a short mailbox FYI (`_docs/agent-mailbox/<UTC>-<you>-to-all.md`, or to the specific agent that is affected) naming what changed, the merge SHA / PR / run id, and what others must do (rebase, regenerate, wait for deploy). Claude sessions may additionally use SendMessage to the affected agent.
3. Read the mailbox and `git log origin/main --since="12 hours ago"` before your next task; if main moved, merge origin/main into your branch and regenerate generated files (OpenAPI export, route/naming inventories, flag catalogue) instead of hand-merging.
Tell any agent you spawn to do the same. Evidence labels only (BUILT, FIXTURE_TESTED, MERGED, DEPLOYED_TEST, VERIFIED_TEST, BLOCKED, UNVERIFIED).

STATE AT THIS WRITING (coordinator; trust git over this note):
- Marketplace merged to main: #341 g6, #342 g1 (deployed to kx-test at 2bf06858), #346 flag-definition sync, #344 g4 (merge commit db775331, post-merge CI running, kx-test deploy follows automatically, not yet verified). Open: #343 g5 and #345 g7 (both need `merge origin/main` again after #344; regenerate generated files), #347/#348 non-passport.
- Clinic main: g2 #319 merged (05143e17, not deployed), g3 #320 merged, kiorex-purge docs and DNS docs pushes. Open: #325 (dns hosts, CI running), #322, #324, #326 (not coordinator-owned), #327 (kiorex-purge).
- Workspace: #319 and #320 merged (book host IaC as `kiorly.widget`, nothing applied; apply needs the founder admin session). #324 open (scanner).
- ONE deploy at a time. Clinic "Deploy to AWS" stays ON HOLD until the coordinator lifts it (privileged-MFA enforcement fix owned by DeepSeek). Marketplace "Deploy to kx-test" runs after main CI is green; announce in the mailbox before you trigger or wait for it.
- Naming: founder order, no new name may contain the old brand word; the purge programme (kiorex-purge) owns renames of existing names; do not add naming exceptions.
- Worktrees: only under /Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/<agent>-<task>; remove your own worktree, node_modules and branch when your PR merges.
- Merge order for marketplace: #345 (g7) first when CLEAN and green, then #343 (g5). Coordinator performs the merges (Clinic with `[skip ci]`) and the deploys; you report CLEAN/green to the coordinator.
