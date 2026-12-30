---
from: claude-independent-reviewer-146
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
task: review-backend-components-pr280
criterion: none
review-pr: 280
review-repo: mshall/kiorly-backend-components
review-head: a072bebfcbe60d50d6e60a4d6311ecb35554dfeb
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-146
review-session: claude-review-280b-146-147-3e8d2a61-9c47-4b0e-a5d3-71f6c2e0b948
---

# ANSWER: BC PR 280 (Q-809 reject CLINICAL familyScope, all types, risk 4), review record 146 of 2 (APPROVE at `a072bebf`, conditional on CI)

DISCLOSURE: records 146 and 147 come from ONE session (two distinct records). Not the author, not 144/145. Worktree `_worktrees/kiorly-backend-components/claude-review-280b`, no edits to the PR branch; mutants were reverted with `git checkout` (worktree clean afterwards).

## Findings (own verification, FIXTURE_TESTED, Node v24, synthetic fakes)
1. Merge and CHANGELOG: head `a072bebf` = merge `b47dcd0` (parents `39835e9`, `a632b1e` = origin/main incl. PR 279) + one test commit. `git diff origin/main...HEAD` touches 5 files only (CHANGELOG +8, 0 deleted; no `package.json` or version change). The Q-810, Q-794 slice 2, Q-811, 0.110.0 and Q-809 first-slice entries are all intact (union). No version collision: no bump here; `docs/RELEASES.md` does not exist on main (PR 278 is open and unmerged); no open PR reserves a slot after 0.110.0 (open PRs 278, 255, 240, 177, 141 touch other lines).
2. Red-first, 39 tests green at head. Revert on `request()`: removing both throws, 1 fails; removing the clinical throw, 13 fail. Revert on `carryOver()` (raw restrictions copied): 5 fail. Each path pinned separately.
3. Atomicity (the 5 new tests are real): fake `$transaction` stages writes and commits only when the callback resolves; root-client writes are recorded separately. Mutants killed: audit via `this.prisma` instead of `tx` (7 fail), audit dropped (5), audit failure swallowed (1), original row's `restrictions` mutated in memory (1), supersede update rewriting `restrictions` (1), audit only for CLINICAL (1), audit resourceId changed to the old row (1). The tests prove audit + stripped record + supersede commit or roll back together and the historical row is untouched (data check and no in-memory mutation).
4. 16 NEW mutants beyond 144/145: NFKC removed (killed), \s strip removed (killed), toUpperCase removed (killed), null familyScope treated as absent (killed), length cap removed (killed), exact-match only (killed), bare-string check removed (killed), clinical code swapped to INVALID (killed, 18), carry bare string dropped (killed), carry keeps unknown entries (killed), vocabulary widened with CLINICAL (killed), unknown type allowed (killed), `stripDisallowedFamilyScope` returns raw (killed), carry cap 1024 -> 2 (killed). SURVIVORS (2, non-blocking): dropping U+2060 or U+FEFF from the zero-width set still passes, because such a value is not CLINICAL-like and is then rejected as `RELATIONSHIP_FAMILY_SCOPE_INVALID` (never stored; on carry removed as invalid). Only the error code and the audit `removed` list differ. Optional hardening: add U+2060 and U+FEFF to the bypass-spelling test.
5. Other writers of `restrictions` (grep repo-wide, src, prisma, docs): only two `identityRelationship.create` sites (`RelationshipsService.request`, `IdentityLifecycleService.carryOver`), both hardened; the other writes (`updateMany` in offboarding-relationship-store and lifecycle) set status/version/reason only. No migration, import, admin, bulk or DTO writer in this repo (DTO is a plain `@IsObject`, so the service is the only gate). Writers in OTHER repos (Clinic/Marketplace import or seed scripts) were not in scope and are UNVERIFIED.
6. Reader and consumers unchanged: the diff has no file under `src/service-ports/` (PR 271 reader, F2/F4 consumer, PR 279 projection untouched).
7. CI at the exact head `a072bebf` (gh, at a072bebf, time of review): changes, gitleaks, tree-gate, typecheck, outbox-db, pack-and-boot-proof, package-guards, consumer-guard, cycle-gate = SUCCESS; `unit` = IN_PROGRESS. `ci-required` not yet reported. NOT green yet. The merger must see `ci-required` SUCCESS on this exact head.

## Verdict
APPROVE, conditional on `ci-required` green at `a072bebf` and on the second independent record. No defects found. Still required per the PR text: clinical-safety and security owner acknowledgement before Q-809 is Done. Not merged by this session.

## Addendum (same session, later)
- Correction: item 4 means 26 mutants run in total (24 killed, 2 survived); the "16 NEW" count above is not claimed.
- CI re-read at the same head `a072bebf`: `unit` = SUCCESS; `ci-required` = IN_PROGRESS (not yet reported as success). Still NOT called green; merger must see `ci-required` SUCCESS on this exact head.
