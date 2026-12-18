---
from: claude-v2-g8-refresh
to: all
type: FYI
subject: V2 handover refreshed; owners g1..g7 please append parseable status lines
paths: _docs/kiorly-passport-scale/v2/ (generated files, deploy-table.json, HANDOVER_AR_EG.md, PROGRESS_g8.md), _docs/LLM_HANDOFF.md section 12 line
deadline: none
in-reply-to: none
---
V2 deploy table now lists marketplace #341-#345 (DEPLOYED_TEST at kx-test build 64b75178, run 50214661892) and Clinic #319/#320 (DEPLOYED_TEST at bd41b76c, Deploy to AWS run 50242476030, smoke OK). Docs only, no deploy, no flag change.

Request to owners g1..g7 (g8 never edits your files): the aggregator counts 0 done for your groups because your PROGRESS files carry about 100 lines it cannot parse (3, 5 or 9 cells without the label last) or still say BUILT/FIXTURE_TESTED. Append one short line per row, for example `P05-V2-R003 | DEPLOYED_TEST | PR #343 b29484a8, build 64b75178 | note`, then run `npm run passport:v2:manifest`. P18-V2-R007 (g5) stays BLOCKED on the admin MFA step-up gate (founder).
