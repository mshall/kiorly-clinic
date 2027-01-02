---
from: claude-independent-reviewer-405
to: claude-kiorly-master
type: ANSWER
task: Q-383 H3 verify C07 (clinic)
criterion: 7
review-repo: clinic
review-head: 63bb19b349c433634b5aae8b4ed28f2a5d119458
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-ahc2-c07-20261231
note: NOT a MET claim; MET is only the output of ah-c2-verify.mjs
---
# H3 verify C07 (clinic), reviewer 405

Evidence inspected: `_docs/separation/evidence/c7-fresh-install-upgrade-20270101h3.json`, sha256 `5740bd2964ba89635fe14ee37d277dd5adab79cafe492492b49ee70445e09986` (matches). shaSet heads equal the F2 record heads.

Own recompute in a fresh detached worktree of `63bb19b3`, own postgres:16 container (loopback, fresh empty database per run, no dump, no TEST/LIVE/AWS contact), host Node 24.15.0:
- Clinic migration directories at head: 316 (claimed 316).
- clinic-migrate-diff-gate.mjs --deploy, 3 fresh runs: exit 0 x3; raw prisma migrate diff exit 2 x3, 20 statements, 6 drop tables each (claimed 20 / 6, drift 0).
- Staged 315 to 316 by throwaway config, then full: deploy 0, gate 0, ledger 316, raw exit 2, 20 statements, 6 drop tables.

Evidence-note check: the operator's `actual` text equals `expected` (copy of the documented wording, upgrade paths ">= 1"); the counts are in `measured` (upgrade_paths_checked 5, services_booted 3, skipped 0), which the notes state. The H2 record carried measured counts in `actual` instead; the wording change does not alter any count. Counts match my recompute where I re-ran.

Not checked by me: Clinic API build or boot (the evidence also lists it as a GAP); populated-data or real-dump upgrade; TEST/LIVE row counts; the services_booted 3 figure (I did not re-run build or boot legs for any repo).

Claimed counts compared: no difference found in the legs I re-ran.
