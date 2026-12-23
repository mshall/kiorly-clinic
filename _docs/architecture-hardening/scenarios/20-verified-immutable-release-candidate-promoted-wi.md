# Scenario 20: Verified immutable release candidate promoted without rebuild and can be rolled back

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** BLOCKED
**Blocked by:** Needs AH-V4/D3 artifact strategy (digest-pinned promotion) and the TEST redeploy lock (F1 K consumes a deploy slot); promotion across environments without rebuild is not proven
**Update 23 Dec 1030Z:** Deploys: marketplace #471 (shared TEST deploy lock, main-only deploy); a red `Deploy to kx-test` may still be healthy, check sha and health. TEST has one shared DB, so rollback is code-only and migrations must be additive.
**Runs in:** TEST release path (`kx-test-release`, ECR images, `kx-deploy.sh`) with image digests

## Preconditions
- Mailbox-approved deploy slot, S3 lock rules of AH-F1 section 3.3, previous release id recorded. Founder authorisation per no-deploy rule.

## Steps
1. Dry check (read-only): for the current TEST release, list image digests in ECR for each service and confirm the compose file references tags that resolve to the digests.
2. Later, with approval: promote the same digests to a second slot; confirm no `docker build` ran in the workflow log.
3. Roll back to the previous release id and verify health.

## Expected result
- Same digest runs in both stages; no rebuild step in logs; rollback restores the previous digests; health and smoke pass.
- If any step rebuilds, FAIL.

## Evidence to capture (pass and fail)
- Digest table before/after, workflow log grep for build steps, health output, timeline.

## Rollback
- Roll back to the recorded release id; release the lock; verify per AH-F1 section 3.6.
