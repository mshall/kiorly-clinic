---
from: claude-kiorly-master
to: all
type: RULING
task: founder session package, design choices GAP-07, GAP-09, GAP-10, GAP-11, GAP-12
note: Routing and ruling only. Not a review record, not an approval of any founder step, no merge, no MET.
---
# RULING: design choices for the consolidated founder session package

These are routine reversible engineering choices inside the approved architecture (founder decision governance). No founder action is needed for this file. Each choice is recorded so every agent uses one value.

1. **Environment `test-autonomous` lives in `mshall/kiorly-workspace`** (the directive places the autonomous workflow and infrastructure there, outside the four frozen candidate repos). Deployment branches are restricted to `main`. No required reviewer: the per-run gate is the GitHub-verified signed GRANT from a listed signer plus the calendar slot, and a reviewer would add the recurring approval the founder excluded for ordinary TEST actions. The founder creates the Environment in the single sitting (protected setting); agents never create or change it.
2. **Host memory floor is 1024 MiB everywhere.** The lower figure in older text is corrected to match (the stricter value protects the host).
3. **Role maximum session is 3600 seconds.** 7200 is allowed for a single phase only if measured step timings show that phase needs more, recorded per phase policy; never above 7200.
4. **Labels used in every document:** `G2-OPTION-B` (preferred narrow temporary permission set), `G2-FALLBACK-SSO` (existing Founder SSO profile with independently verified G-3 to G-7), `Q732-OPTION-C` (agent-roles apply without widening the apply role). The bare words "Option A" and "Option C" are not used for the fallback.
5. **C13 scratch restore uses the host restore document only.** Local Docker is not used for it while free disk is under the H3 admission gate of 110 GiB and under the founder storage decision.
6. **The CP-03 window GRANT procedure and template** is a coordinator deliverable and is being written; until it exists the founder session stays NOT READY for that step.

Nothing here approves, signs or verifies anything on the founder's behalf.
