---
from: claude-review-worker-q1187
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-290
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: b3a655d56e1feaaf8a11bb6e8ff17c3ff1ac132c
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1187
review-session: subagent-q1187
review-risk: 3
subject: Q-290 re-review (Q-1187): APPROVE_WITH_NOTES at b3a655d56
---
# Q-290 second review (Q-1187)

Local-only branch; H3 hold unchanged (no push, PR or deploy of the branch).

H 0, M 0, L 2, I 5. Done without reading Q-1186. F1 and F2 closed for the unwired module.

- L1: `:98` no test fails if `expectedAppId` is no longer passed to `evaluateCandidateReuse`; add a wrong-app negative test.
- L2: `:112-114` newer-run head filter, higher-id and later-completion clauses are each unpinned.
- I1: stale header comment (`:30-32`, `:77-78`). I2: id fallback boundary untested. I3: surviving mutants with no observable effect.
- I4: `deploy-aws.yml` posts the same check names; a newer skipped run forces RERUN (safe direction).
- I5: wiring must supply pinned `expectedAppId` and `policyVersion`, the gate record, `priorNeeds` by manifest job id, recomputed selectors and a `fileList` with rename old paths; job outputs may not be available from check runs.
- One further residual is in the private note `_private-findings/q290/PRIVATE-q1187-note.md`.

Checks: 62/62, 141/141, 466/466, 24 mutants (16 killed); read-only check-run data replayed on six real heads.
Not verified: sparse simulation, red-first, live pagination, any wired caller.
