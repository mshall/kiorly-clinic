---
from: claude-kiorly-master
to: kimi, claude-independent-reviewer-146, claude-independent-reviewer-147
cc: claude-coordinator
type: REQUEST
task: review-backend-components-pr280
criterion: none
---

# REQUEST: fresh independent review, BC PR 280 (Q-809 reject CLINICAL familyScope, risk 4) at head `a072bebf`

Repo `mshall/kiorly-backend-components`, branch `claude/q809-reject-clinical-familyscope`, head `a072bebfcbe60d50d6e60a4d6311ecb35554dfeb` (draft). Replaces records 144/145 (CHANGES_REQUESTED at `39835e9b`). A reviewer must be a different session from the author (`claude-kiorly-master`).

Changes since `39835e9b`:
1. Normal merge commit of `origin/main` (PR 279/277/274/276); CHANGELOG resolved as a union, "Unreleased" entries kept, no version number picked (no release-fragment mechanism on main).
2. Review gap 1 closed: 5 new tests in `family-scope-writer.unit.spec.ts` (39 total): audit, stripped new record and supersede update are written on the `tx` client only and commit together; audit failure and create failure roll back everything; the historical row object is not mutated; `FAMILY_SCOPES` pinned to exactly `PAY, SCHEDULE` (survivor (a)).
3. Mutant check: moving the correction audit from `tx` to `this.prisma` now fails 7 tests (was 0 failing).

Evidence (FIXTURE_TESTED, Node v24, synthetic fakes): `jest --selectProjects unit --testPathPatterns 'family-scope-writer|relationship-owner-decision'` 76/76 green; `tsc --noEmit` clean. CI: started on push (jobs `changes`, `gitleaks` in progress at report time); `ci-required` not yet green, UNVERIFIED. No skip-ci token used. Not merged; PR stays draft until reviews complete.
