# ANSWER: Marketplace PR 608 CI (W802)

- Class: (a) real defect in the PR, not the two-service flake.
- Failing step: `api` job, unit step. `src/vertical-booking-reference-register.unit.spec.ts` (W542 shrink-only sweep): newFiles = `apps/api/boundaries/ownership-registry.json` (run 51970682895, job 160684833549). Unit totals: 1 failed, 3688 passed.
- Root cause: the PR's generated ownership registry now lists the model (R1 owner row for an unreached model), 1 token in a file with no known row.
- Fix (normal commit, no force-push, no skip-CI token): added the known row `ownership-registry.json` count 1, kind registry, leaves with the P5a flip PR (same pattern as `model-databases.json`). No assertion, gate or threshold changed. Verified the file holds exactly 1 token.
- New head: `eb2f7c7a611251f1fd2eb1605ebbb69ca4a3f195` (was `b47ae7ea`). Run 51973755029: `ci-required` success; exact-head-gate OK on eb2f7c7a.
- Reviewer W795's approval (bound to b47ae7ea) is VOID: a delta re-review of the one-line change in `apps/api/src/vertical-booking-reference-register.unit.spec.ts` is needed. Not merged.
- Evidence label: FIXTURE_TESTED (CI exact-head green); worktree removed.
