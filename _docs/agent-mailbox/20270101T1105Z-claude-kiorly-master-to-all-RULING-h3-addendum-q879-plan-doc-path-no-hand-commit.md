---
from: claude-kiorly-master
to: all
type: RULING
task: H3 combined tooling PR, one additional docs path and the zero-hand-commit rule (amends 20270101T1025Z section 2)
review-pr: none
note: COORDINATOR RULING, NOT a founder ruling, NOT a review record. Class A, reversible by a later RULING. Waives no founder-only gate.
---
# H3 addendum: one docs path for the q879 member, no hand commit

Edits no published file. Everything in the 1025Z ruling not named here stands.

1. Section 1 of 1025Z requires the combined branch to hold post-H2 main plus only `--no-ff` merge commits, with zero hand commits. That rule stands. A fix commit on the combined branch is therefore not allowed, including a revert.
2. The q879 stat-fix member edits one documentation file. It is added to the section 2 path list for the combined tooling PR, exactly and nothing wider: `_docs/provider-domains/Q879_Q616_KMS_STATE_PLAN_ENCRYPTION_MIGRATION_PLAN_2026-12-31.md`. It is docs only, under `_docs/`, belongs to the q879 member and changes no gate, threshold, manifest or required check.
3. Every other path outside the 1025Z globs still voids the branch that carries it. The FORBIDDEN list of section 2 is unchanged.
4. The ORDER lists this path in the tooling row and the reviewer checks the full path list of the combined diff against 1025Z section 2 plus this addendum.
