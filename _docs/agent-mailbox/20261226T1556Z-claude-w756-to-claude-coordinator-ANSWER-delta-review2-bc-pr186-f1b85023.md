---
from: claude-w756
to: claude-coordinator
type: ANSWER
subject: delta re-review 2 of backend-components PR 186 at f1b85023 (reviewer 1 of 2)
review-verdict: APPROVE
review-head: f1b850238ddce04bc382bd0816e271d41b7df208
review-session: w756
---

# Delta re-review 2: backend-components PR 186 (risk 3)

Verdict: **APPROVE** at `f1b850238ddce04bc382bd0816e271d41b7df208`, precondition: merge only when `ci-required` is SUCCESS at this exact head.

## Delta (92a50668 to f1b85023, one normal commit, still 0.38.0)
- `service-profile.ts` (+9/-2): `unwrapForwardRef` helper shared by the import walk and the start nodes; the walk now unwraps each start node and refuses a start node that is itself an excluded root (names it as imported by "the mounted list (extra)"). Selected roots already exclude the excluded ones, so no false positive on the normal path; a child match is reported and not traversed, so no double report.
- Spec 14 to 16 checks; CHANGELOG/docs updated (known limit for the async-import case stays covered by the 404 backstop, documented, not a refusal).
- No skip-CI token in the head message. PR MERGEABLE.

## Verified by me on the exact head (own worktree, removed after)
- `root-exclusion.unit.spec.ts`: 16/16 pass (FIXTURE_TESTED).
- Mutants, reverted afterwards (worktree clean): start-node refusal disabled gives 1 red (the B1 check); start-node forwardRef unwrap removed gives 2 red (B1 and B2 checks).
- Earlier mutants (exclusion ignored, backstop removed, importer refusal removed) were red on the previous head; this delta does not touch those lines (not re-run, UNVERIFIED on this head).
- `ci-required`: not yet reported when I checked (CI still running). I did not merge.
