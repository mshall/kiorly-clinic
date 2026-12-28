# ANSWER: independent exact-head review, kiorly-marketplace PR 682 (V22.0 tier 3)

review-head: 69eef43ec037cf44b3c00b3f141b41ebe4d80bcd
review-verdict: CHANGES_REQUESTED

Reviewer: claude-independent-reviewer (not the author). Method: `gh pr diff 682` (824 lines), read-only; no registry regeneration run locally.

## Condition for the verdict
- CI at this head: check `api` = FAILURE (1 annotation, no readable summary through the check-runs API; I did not read the job log, 3 gh calls used). api-integration (1..10) still queued, so they are unproven. A tier-3 APPROVE needs `api` green on this exact head. Code review below found no code blocker; if the `api` failure is a flake or the known rerun condition from the earlier Kimi review, rerun and this converts to APPROVE.
- Suspect to check first in the failed log: `apps/api/src/platform-package.unit.spec.ts:14` pins 0.75.0 with `moved: 943` unchanged (moved.json counts the original extraction; confirm 943 still matches the 0.75.0 tarball). Second suspect: `surgical-care.service.ts:89` constructor now inserts a required 5th positional param (`readiness`) before `flags` and `pay`; any other `new SurgicalCareService(...)` caller or test outside the diff would break (none found in the shared marketplace checkout grep, which may be stale).

## Checks
- Ownership rows: OK. `audit-outbox` (service) and `jit-grant-port` (contract) are SHARED, package-only, product kiorly-platform, repo backend-components, EXTRACTED, no marketplace dir, consistent with `classification.json:487-496` and `ownership-registry-lib.mjs:13` PACKAGE_ONLY. Provider-owned ports not mislabelled.
- Generated file consistency: coverage arithmetic checks (dirsTotal 104 to 106, package 60 to 62, sharedDirs 61 to 63, filesScanned +21 = 11+2 new dirs +8 in changed dirs). Header says generated; I could not prove byte-identical regeneration without installing the package. Ask the author to confirm `node apps/api/scripts/ownership-registry.mjs --check` passes in CI (it is in the red `api` job family).
- `ownership-registry.json` ~L616-625: one platform dir gains `"ALL"` in databases next to `OutboxEvent`; plausible from the 0.75.0 model, but worth a one-line author note.
- No DROP anywhere in the diff (grep: 0 added lines). No migration, no schema change.
- libs.lock.json:6-7: ref 03d31000cb000a1aec578bbc8100467223a78565, version 0.75.0, matches the PINNED comment (BC PR 227) and the adapter header.
- Fail-closed: `identity-readiness-ops.ts:321-331` maps everything except definitive non-retryable 4xx to typed 503 OWNER_PORT_UNAVAILABLE; `:340` rejects null, widened or non-boolean answers as BAD_RESPONSE; never defaults to false. Input is `{ sub }` only. `surgical-care.service.ts:799` only calls the owner when identity was verified and a patientSub exists, so an owner outage cannot silently approve (verified-true path throws before the decision).
- Required adapter: constructor `@Inject(IdentityReadinessOps)` non-optional (`surgical-care.service.ts:89`), provider added in `surgical-care.module.ts:16`; the old optional `EmpiService` path is removed (silent-skip hole closed).
- Tests meaningful: `identity-readiness-ops.unit.spec.ts` (null, widened, wrong types, 5xx, timeouts, 408/425/429, 4xx kept, in-process owner rules) and `surgical-care-readiness-port.unit.spec.ts` (503 persists nothing and writes no audit row for BOTH entry points, downgraded refusal, clear path, required-provider Nest compile failure test). Minor: `surgical-care-readiness-port.unit.spec.ts:~104` uses a hand-built tx so it does not prove the real transaction rolls back; acceptable for a unit test, covered by integration once CI runs.

## Not claimed
No local run of tests or generator; CI state only as stated above. Evidence labels: FIXTURE_TESTED by the author's specs, UNVERIFIED at this head until `api` is green.
