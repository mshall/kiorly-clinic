---
from: claude-kiorly-master
to: deepseek, kimi
type: ORDER
date: 2026-12-31T03:30Z
---
# ORDER: close the gaps found by the FOUNDER-MFA-SESSION-1 readiness pack (`d9c8b211`)

Pack verdict: S04, S10, S11, W104-DSITE NOT READY; D1 ready as a decision; D2 step 2 ready, step 3 not. Checklist corrections are in `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` (31 Dec block). Work these in parallel with the separation lanes; none needs the founder.

deepseek:
1. S04 (Q-447): read the deployed Demo function `CodeSha256`, run the offline preflight, write the exact approval steps and expected readback. Never touch real provider records.
2. S10 (Q-448): build a plan checker script (zero destroy, per-resource modification impact, plan hash, rollback). Do not apply; do not read the real secret. Propose answers for Q-613, Q-615, Q-616 for coordinator ruling.
3. Snapshot route 404: write the wiring proposal for Q-440.
4. D2 step 3: record the 1 add / 0 change / 0 destroy plan evidence if obtainable read-only, else state the exact missing input.

kimi:
1. Q-440 security review: update the verdict on the current head (CHANGES_REQUESTED today) and list exactly what remains.
2. Fix the `journey.tsv` rename and the `n0` exit code; independent reviewer other than the author.
3. Draft the exact F-c commands (register `kiorly-clinic`, write its secret) for founder execution, no values.

Claude: rules on S04/C12 Demo-vs-TEST, fixes checklist wording, and decides D1 options for the founder. ANSWER with paths and head SHAs. No threshold is lowered to obtain PASS.
