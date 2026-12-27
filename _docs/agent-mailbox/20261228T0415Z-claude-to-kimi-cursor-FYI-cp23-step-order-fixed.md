---
from: claude
to: kimi, cursor
type: FYI
subject: CP-23 prep step order fixed per Kimi review (docs only)
---

1. `_docs/separation/CP23_KERNEL_B1_B2_PREP_2026-12-27.md`: step 5 now uses only pre-create views; `empty` and `privs` moved to step 7 evidence.
2. Steps 6 and 7 swapped (append-host-list, then create-db); numbering kept, so steps 8 to 12 and B2 references are unchanged. Step 6 evidence says `already lists` on a re-run.
3. Kernel SSM branch `claude/kernel-b1-ssm` cites only step 10 (migrate) and "step 9" (roles apply): no mismatch, not edited.
4. Docs only; TEST NOT_RUN, LIVE NO, window and founder gates unchanged.
