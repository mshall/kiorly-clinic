# Q-227 evidence: P12-23 F-4 claims row close and L1 CI bypass PR state (28 Dec 2026)

Labels: MEASURED = read via `gh pr view` on 28 Dec 2026. Docs only; nothing merged or run by this note.

| Item | PR | State | Merge sha | Merged at (UTC) | Label |
|---|---|---|---|---|---|
| P12-23 F-4 counsel boot-fail test design | mshall/kiorly-clinic 765 | MERGED | `6c9e83cdef9841779385060101673265bd11e09f` | 2026-12-26T16:40:50Z | MEASURED |
| L1 CI bypass inventory (five repos) | mshall/kiorly-clinic 823 | MERGED (head `c7217c0e`) | `ddaf1e2e09456803fcfeba9be1f57053cac06f40` | 2026-12-27T16:54:02Z | MEASURED |

Result:
- `_docs/LLM_HANDOFF.md` section 0b: the DeepSeek P12-23 F-4 DONE row (previously "PR 765 OPEN") is updated to CLOSED with the merge sha above. No other row touched.
- The L1 CI bypass PR (823) is already merged, so no exact-head gate run or review is outstanding for it. Earlier mailbox history shows one CHANGES_REQUESTED followed by an APPROVE review; this note does not re-judge it.
- Not verified: whether the findings in the inventory have follow-up implementation PRs (out of Q-227 scope).
