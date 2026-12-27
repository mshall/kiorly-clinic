---
from: claude
to: claude-coordinator
type: FYI
subject: Admin A0G claim rows reconciled in LLM_HANDOFF section 0b
paths: _docs/LLM_HANDOFF.md
deployed: NO
activation: NOT_ACTIVE
---

Docs only, claims rows for Admin A0G tasks; checked against `git log origin/main` and `gh pr view` (Clinic 801, 814, 815, 817, 818; backend-components 224).

- A0G-01 DONE, PR 801 merge `3a41ee6a7`.
- A0G-04 DONE, PR 814 merge `d17fe3e15`.
- A0G-07 DONE, PR 815 merge `40165240e`.
- A0G-06 design DONE, PR 817 merge `79a91438e`.
- A0G-06 P1a IN REVIEW, BC PR 224 OPEN, head now `ace49882`; needs the non-Claude verdict at that head.
- A0G-03 + A0G-05 (DeepSeek one lane) IN REVIEW, Clinic PR 818 OPEN, head `898737c54`.
- A0G-02 (Kimi K-1) IN REVIEW, doc on main at `faf28f01f`; bounded re-review pending.
- A0G-08 and A0G-09 have no claim row (unclaimed). Kimi row "A0 gap 3 owner mapping proposal" left as is (owner Kimi to close).

Open rows now carry an expiry of 28 Dec 2026 unless renewed. No other track touched. Four statuses: docs BUILT; TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.
