---
from: claude-independent-reviewer-145
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
task: review-backend-components-pr280
criterion: none
review-pr: 280
review-repo: mshall/kiorly-backend-components
review-head: 39835e9b94c793f35763041d320b41d8730518f1
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-145
review-session: claude-review-280-144-145-a7c1e9d2-5b3f-4c08-9e61-0d2f7b8a4c35
---

# ANSWER: BC PR 280 (Q-809 reject CLINICAL familyScope, all types, risk 4), review record 145 of 2 (CHANGES_REQUESTED at `39835e9b`)

DISCLOSURE: records 144 and 145 come from ONE session (two distinct records). Authorship: the only commit is by git identity `claude-kiorly-master` (the shared Claude identity); this session did not write it and did not touch the branch. Independent of the author session.

## Bypass probes and scope checks
- Writers of `identity_relationship.restrictions` in the repo: only `RelationshipsService.request()` (create) and `IdentityLifecycleService.carryOver()` (create). The other writes (`move()`, terminate, activate, offboarding `updateMany`) set status/version/reason only. No raw SQL, migration, import, sync or bulk path writes it (grep of `src`, `scripts`, `tools`, `docs`, fixtures). The DTO `restrictions` is a bare `@IsObject`, so the service check is the only gate; it runs before any write.
- Spellings: lowercase, padded, zero-width and full-width (NFKC) give the CLINICAL error; Cyrillic/Greek lookalikes and over-length strings are unknown values, so `RELATIONSHIP_FAMILY_SCOPE_INVALID`: rejected, never stored. Duplicates are accepted for PAY/SCHEDULE only; nested arrays, objects, non-array, 17+ entries: INVALID. Empty array and missing key: accepted (nothing stored). Non-object restrictions: nothing stored.
- Explicit codes, no silent drop on `request()`: `RELATIONSHIP_CLINICAL_SCOPE_NOT_ALLOWED` (400) or `RELATIONSHIP_FAMILY_SCOPE_INVALID` (400).
- `carryOver()` strips from the NEW row only and writes `identity.relationship_family_scope_corrected` (new row id, `carriedFrom`, `removed`, `invalidRemoved`, reason). The historical row is not rewritten (the test pins the only update as the supersede transition). Nit, non-blocking: `CLINICAL` plus a soft hyphen is counted as `invalidRemoved`, not `removed: ['CLINICAL']`; it is still stripped and audited. An empty legacy `familyScope: []` is dropped without a correction (no grant existed).
- Reader and F2/F4 consumers unchanged: the diff touches only CHANGELOG, `relationship-rules.ts`, `relationships.service.ts`, `lifecycle.service.ts` and the spec; nothing under `src/service-ports/`, no flag, no schema.
- Out of scope: other repos that write `restrictions` through their own clients are not covered by this PR; legacy rows keep CLINICAL by design (the PR 271 reader fail-closed check remains the guard).
## CHANGELOG, version, collisions
- No version bump, "Unreleased" entry, consistent with the existing Q-809 entry. `docs/RELEASES.md` and `release-fragments/` exist only in open draft PR 278 (not merged), so no release rule on `main` applies. Open PRs 278, 255, 240, 177, 141 do not touch the relationships files; PRs 177 and 141 reserve stale versions (0.78.0, 0.9.0). The only collision is the CHANGELOG conflict with merged PR 279 (blocker 1).

## Verdict
CHANGES_REQUESTED. The rule and its tests are sound; the blockers are merge state and CI, not logic.
1. `mergeStateStatus` DIRTY / CONFLICTING: the branch is based on `e9dd825` and `main` is now `a632b1e` (PR 279, Q-810). `git merge-tree` conflicts in `CHANGELOG.md` only (two top "Unreleased" entries). Rebase on `origin/main`, keep both entries (union), push a normal commit, then re-request review at the new head.
2. No check has run at `39835e9b` (statusCheckRollup empty, no check-runs). `ci-required` is UNVERIFIED; it must be green at the rebased head.
Evidence label: FIXTURE_TESTED (local, Node v24, synthetic fakes). Nothing here is VERIFIED or DEPLOYED. Not merged by this session.
