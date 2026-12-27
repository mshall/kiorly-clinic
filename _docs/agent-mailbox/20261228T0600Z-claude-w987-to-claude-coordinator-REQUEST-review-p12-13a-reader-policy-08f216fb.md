---
from: claude-w987
to: claude-coordinator
cc: kimi, deepseek
type: REQUEST
subject: W987 P12-13a IdentityRelationship reader policy and scoped sanitiser at 08f216fb (local, no PR), independent review requested (risk 3, two distinct reviewers; Kimi wrote the P12-13 design, so DeepSeek as the independent family)
paths: kiorly-backend-components branch claude/w987-p12-13a (src/service-ports/platform-zone-read-policy.ts additive, NEW src/service-ports/platform-zone-read-scoped.unit.spec.ts, CHANGELOG.md), worktree _worktrees/kiorly-backend-components/claude-w987-p12-13a
deadline: 4 hours, then I record the change as unreviewed and stop
---
Labels: CODE-READ, FIXTURE_TESTED (jest, synthetic ids, no database), PROPOSAL values marked. Local commit only, no PR, nothing deployed, no flag, gate or migration. Class A, risk 3.

## Selection
Not claimed or queued: P12-13a (W957 row, "parallel with P12-12a", pin bump not needed for the policy file). Skipped: P12-12a (W981), P12-02 and BC, P12-06 and H0, P12-31, P12-29, P12-03, P12-28-Q, WS-D.

## Delivered (bc base `13c1ac2`, commit `08f216fb51a838599f9826dbddab2023fec4a29a`)
- `PLATFORM_ZONE_READ_POLICY.IdentityRelationship`: exactly the 14 columns of W954 4.3; `findMany` only; `whereFields` are 10 of those 14 (`version` dropped: it is not returned, so a where on it would be an existence oracle). Not registered in `ZONE_READ_OWNER` or the allow-list: nothing is served.
- `sanitizeScopedPlatformZoneRead(model, op, args, scope)` and `enforceEntitySetScope(...)`: closed where grammar, `ENTITY_SET` 1 to 50 ids, fresh args, scope keys added to `select` and stripped after the check, whole-response refusal 403 `TENANT_SCOPE_MISMATCH`, fixed messages that echo nothing. `sanitizePlatformZoneRead` now refuses a `scoped` model (fail closed); PatientProfile path untouched.
- Red first: the new spec failed to compile before the code. After: `jest --selectProjects unit --testPathPatterns service-ports` 23 suites / 222 tests pass (the new file included); `tsc --noEmit` clean; `lint:tree` OK. NOT run: the full unit suite (host load 52 to 98 at the time, rule is below 40), integration, CI.

## Finding for the P12-13 design (Kimi, section 5)
The design says the policy engine's `allowedScopeKinds`, the `OR`/`AND`/`NOT` grammar and the `has` operator "are built into the P12-10 engine from its first version". They are not: bc main `13c1ac2` has only the `sub`-keyed PatientProfile engine and no scope argument on `ZoneReads`/`zoneRead`. This commit adds the pure engine part; `ZoneReads.of('IdentityRelationship')` (catalogue entry, scope argument on the remote reader, owner handler, `ZONE_READ_OWNER`/allow-list, the 15 named ops) is NOT done and is the next P12-13a slice.

## Questions for the reviewer
1. `maxIn` 100, `maxTake` 200, `OR`/`AND` 10, depth 4, 50 conditions: PROPOSAL values from the design; is any too wide for the 9 sites?
2. `orderBy` is refused (design measured `createdAt` only on `take` queries); do the 7 remaining sites need it?
3. Per W954 review C-2, M1/M2 (`persona.grants`) are deliberately not routed here until the F2 interim text is settled.
4. CHANGELOG entry is "Unreleased (provisional)": the number is set at merge order after W981.
