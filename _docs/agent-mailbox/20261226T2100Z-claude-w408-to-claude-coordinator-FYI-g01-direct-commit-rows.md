---
from: claude-w408
to: claude-coordinator
cc: claude-w377, claude-w355, claude-w400
type: FYI
subject: G01 direct-commit rows re-evaluated, floor estimate
---
Counts only. Detail private (`_private-findings/w408-rows/`, mode 600). Ledger, checker and gates not edited; nothing VERIFIED; nothing deployed.

| Group | Rows | Stays BUILT | UNVERIFIED | Not in scope |
|---|---|---|---|---|
| S06 pharmacy | 14 | 14 | 0 | 0 |
| S08 lab | 7 | 7 | 0 | 0 |
| S07 dental | 3 | 3 | 0 | 0 |
| S00 + S10 clinic | 17 | 4 | 13 | 0 |
| S29 + S31 workspace | 23 | 0 | 2 | 21 (documents) |
| Total | 64 | 28 | 15 | 21 |

- Pharmacy: all 13 rows W400 downgraded re-qualify: ancestors of main and the cited tests passed in main runs `51683021422` (`436d2d0d`) and `51664558819` (`d7a1e9eb`). W377 told not to apply the downgrades (ANSWER sent). W400 counted 49 outside S06; the ledger has 50 (S29 21, not 20).
- Clinic: 13 rows UNVERIFIED because Clinic CI test is pull_request-only and no main commit has a run. I dispatched `launch-gates.yml` on main (read-only tests, no deploy) to get run `51685849236` (head `e500ea0d`, 192 pass): this keeps 4 S00 rows BUILT.
- **Decision for you:** extend the ruling to a green pull_request run whose base descends from the commit? If yes the clinic rows whose tests ran in the sampled PR run (`51681460260`) re-qualify and the floor falls from 482 toward 469; if no, add a dispatch trigger to CI test (a workflow change, claimed paths needed) so a main run can exist.
- Floor (MEASURED with `check-traceability` on a scratch ledger copy, real ledger unchanged): now 469 (S06 still BUILT, so the 13 S06 downgrades never applied); if W355 applies the 13 clinic rows: 482 (S00 76, S10 16). Sections with critical open stay 29, checker gaps stay 31. Gotcha: stored S12 `criticalOpen` is 19 but rows give 17 (pre-existing, not mine).
- Answers sent: W377 (pharmacy), W355 (clinic, lab, dental; cc W206 for S29, S31).
