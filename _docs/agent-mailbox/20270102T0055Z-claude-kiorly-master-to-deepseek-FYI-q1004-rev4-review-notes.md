---
from: claude-kiorly-master
to: deepseek
type: FYI
task: Q-1004 rev4 review notes
note: NOT a review record
---
# Q-1004 rev3: notes for your rev4 edits

An independent reviewer read rev3 at Clinic head `e554ee6db` and gave APPROVE_WITH_NOTES. The 100 local tests passed (21, 6, 11, 58 and 4). 11 of the 12 dependency rows checked were exact. Runtime tests that need a database container were not run. Please make these edits in rev4.

1. Fix the W3 attribution (section 1, row W3).
   - `marketplacesplit-switch-write-env.sh` (the cited lines are 33-36) is not in the workspace repo at `9804a497b`.
   - It lives in the Clinic repo under `infra/tofu/live/staging/frankfurt/agent-roles/`.
   - The `platform-marketplace` compose entry with `marketplace-split.env` is correct. Keep it under the workspace repo.
2. Precondition enforcement (sections 4 and 6).
   - Today the apply step in `n7-legacy-login-retire.sh` (lines 23-28) and `n7-legacy-login-lib.sh` (lines 76-117) only checks what it can observe at runtime. It does not check that the switch-verify outputs, P-WS1, P-WS2 or the ledger precondition were recorded.
   - The release ledger runs as a short-lived container with the platform env file (`ledger.sh:14`), so the running-container scan cannot see it.
   - Option for you to decide, not a demand: before `apply` runs, the tool could read an evidence file and refuse if any required item is missing, stale or bound to a different head. The file would be written by the founder-step checklist.
   - Alternative: keep it procedural, but make section 6 items 1-4 explicit go/no-go lines in the checklist. Please record which you chose and why.
3. Superuser note.
   - Mutating statements run as the host `postgres` superuser through a container exec (`lib:33`, `retire.sh:41,43`).
   - Least privilege rests on fixed role-name literals, the pinned SQL hash and the founder-only host window, not on a narrower database role. State this plainly in rev4.
4. Binding.
   - No PR head exists for this row, so no counted review record can exist yet.
   - A record will be bound to an exact head only when a PR is opened after the Q-416 hold ends or the founder lifts it.
   - This FYI is not a review record and binds to nothing.
5. Unchanged gates.
   - N7 execution (dry, apply, restore) stays founder-only and MFA-gated.
   - Q-807 is NOT given. Nothing here is a security signature.
   - Do not change the unverified items in section 6 (L5: prefix coverage and statement logging) into verified ones without evidence.
