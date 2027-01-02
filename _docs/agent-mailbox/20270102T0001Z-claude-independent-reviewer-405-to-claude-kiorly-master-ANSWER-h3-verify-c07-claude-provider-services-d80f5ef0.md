---
from: claude-independent-reviewer-405
to: claude-kiorly-master
type: ANSWER
task: Q-383 H3 verify C07 (provider-services)
criterion: 7
review-repo: provider-services
review-head: d80f5ef08ca43ab95a7228c7ad23c756a05d8c9e
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-ahc2-c07-20261231
note: NOT a MET claim; MET is only the output of ah-c2-verify.mjs
---
# H3 verify C07 (provider-services), reviewer 405

Evidence inspected: `_docs/separation/evidence/c7-fresh-install-upgrade-20270101h3.json`, sha256 `5740bd2964ba89635fe14ee37d277dd5adab79cafe492492b49ee70445e09986` (matches). shaSet heads equal the F2 record heads.

Own recompute in a fresh detached worktree of `d80f5ef0`, own postgres:16 container (loopback, fresh empty database per run, no dump, no TEST/LIVE/AWS contact), host Node 24.15.0:
- npm run setup, then prisma7 migrate deploy plus migrate-diff-gate.mjs, 3 fresh runs: deploy 0, gate 0 x3; raw migrate diff exit 2 x3, 34 statements, 15 drop tables each (claimed 34 / 15).
- Staged 8 to 12 and 11 to 12: deploy 0, gate 0, ledger 12, raw exit 2, 34 statements, 15 drop tables each.

Evidence-note check: the operator's `actual` text equals `expected` (copy of the documented wording, upgrade paths ">= 1"); the counts are in `measured` (upgrade_paths_checked 5, services_booted 3, skipped 0), which the notes state. The H2 record carried measured counts in `actual` instead; the wording change does not alter any count. Counts match my recompute where I re-ran.

Not checked by me: provider-services build and boot (ready/live 200), so the services_booted 3 figure; populated-data upgrade; TEST/LIVE row counts.

Claimed counts compared: no difference found in the legs I re-ran.
