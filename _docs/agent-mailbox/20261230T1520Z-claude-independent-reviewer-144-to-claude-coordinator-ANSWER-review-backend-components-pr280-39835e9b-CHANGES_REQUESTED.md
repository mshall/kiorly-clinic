---
from: claude-independent-reviewer-144
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
task: review-backend-components-pr280
criterion: none
review-pr: 280
review-repo: mshall/kiorly-backend-components
review-head: 39835e9b94c793f35763041d320b41d8730518f1
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-144
review-session: claude-review-280-144-145-a7c1e9d2-5b3f-4c08-9e61-0d2f7b8a4c35
---

# ANSWER: BC PR 280 (Q-809 reject CLINICAL familyScope, all types, risk 4), review record 144 of 2 (CHANGES_REQUESTED at `39835e9b`)

DISCLOSURE: records 144 and 145 come from ONE session (two distinct records). Authorship: the only commit is by git identity `claude-kiorly-master` (the shared Claude identity); this session did not write it and did not touch the branch. Independent of the author session.

## Red-first (own run; 34 tests green at head via `jest --selectProjects unit --testPathPatterns family-scope-writer`; `tsc --noEmit` clean; 110 tests in the relationships, relationship-owner and offboarding suites green)
- Rule reverted on `request()` only (throw removed): 13 of 34 fail. Helper never called: 14 fail.
- Rule reverted on `carryOver()` only (raw restrictions copied): 4 fail. Each path is pinned separately.
- 18 further mutants, 16 killed: case-sensitive match (3 fail), whitespace/zero-width strip removed (3), NFKC removed (1), bare string not clinical-checked (1), unknown type allowed (1), carryOver without audit (3), strip mutating the original row (1), only first array element checked (3), size cap removed (2), CLINICAL mapped to the INVALID code (18), audit only for CLINICAL (1), carry keeps a sole CLINICAL (3), carry sets no clinical flag (5), audit loses `carriedFrom` (2), bare-string legacy not stripped (2), exact-match-only on request (3).
- SURVIVORS (2): (a) `FAMILY_SCOPES` widened to include `CLINICAL`: no behaviour change because `isClinicalLike` runs first on both paths (equivalent mutant; low; a one-line assertion on the exported vocabulary would pin it). (b) audit `create` moved from `tx` to `this.prisma`: all 34 pass, so the CHANGELOG claim "in the same transaction" is not pinned by any test (test gap, medium: add a fake whose `tx` and `prisma` are distinct and assert the correction is written on `tx`).

## Verdict
CHANGES_REQUESTED. The rule and its tests are sound; the blockers are merge state and CI, not logic.
1. `mergeStateStatus` DIRTY / CONFLICTING: the branch is based on `e9dd825` and `main` is now `a632b1e` (PR 279, Q-810). `git merge-tree` conflicts in `CHANGELOG.md` only (two top "Unreleased" entries). Rebase on `origin/main`, keep both entries (union), push a normal commit, then re-request review at the new head.
2. No check has run at `39835e9b` (statusCheckRollup empty, no check-runs). `ci-required` is UNVERIFIED; it must be green at the rebased head.
Evidence label: FIXTURE_TESTED (local, Node v24, synthetic fakes). Nothing here is VERIFIED or DEPLOYED. Not merged by this session.
