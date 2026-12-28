# Document Capture adopter alignment: Marketplace PR 722 and Pharmacy PR 125 (28 Dec 2026)

Canonical: Clinic PR 929, merge `63b90508f01d23d75bdf132c69f43a49a25ee9b1`, engine `scripts/ci/document-capture-fitness.mjs`,
sha256 `790a20d5effb29d31bfa9ae7c5786bc7e076c5d260a74fed9977db22f6a99933`.
Evidence labels: rollup from `gh pr view` (OBSERVED); failure reasons marked INFERRED where job logs were not read (gh budget).

## Marketplace PR 722 (`mshall/kiorly-marketplace`, head `67f53ff798bb2c77d24987b2232896fed6c44005`, UNSTABLE)
- PR files (OBSERVED): only `scripts/ci/document-capture-fitness.mjs` (sha256 prefix `8a294717`).
- Failing checks (OBSERVED): `api`, `two-service shard 7/10`, `two-service`, `ci-required` = FAILURE; shards 2,3,4,5,10 = CANCELLED (follow-on).
- Reason (INFERRED): `apps/api/src/document-capture-fitness.unit.spec.ts` pins the engine hash (line 34 asserts it) and the pin still holds the old canonical `c443becf...9ac7b`, while the PR head engine is `8a294717`: hash mismatch.
- Local-variant difference vs the old canonical (OBSERVED by diff, 3 lines): only one exemption-class identifier text (header comment, the class list entry, `ORIGINAL_CLASSES`). Canonical now carries the neutral identifier `CALIBRATED_CAPTURE`.
- No config or allowlist change needed (OBSERVED): `document-capture-allowlist.json`, `document-capture-fitness.config.json` and the unit spec contain zero references to either class identifier; the only references are inside the engine.
- Checklist:
  1. Replace `scripts/ci/document-capture-fitness.mjs` with the canonical bytes (`git show 63b90508f:scripts/ci/document-capture-fitness.mjs`, verify `shasum -a 256` = `790a20d5...99933`).
  2. In `apps/api/src/document-capture-fitness.unit.spec.ts` line 20 set `ENGINE_SHA256 = "790a20d5effb29d31bfa9ae7c5786bc7e076c5d260a74fed9977db22f6a99933"`; update the comment on line 19 to `790a20d5...99933`.
  3. No other file. Rebase on `origin/main` (merge, no force-push), commit WITHOUT a skip-ci token, push, expect `api`, `two-service`, `ci-required` green.

## Pharmacy PR 125 (`mshall/kiorly-pharmacy`, head `bd583fd77550f060b70fa85a3561a41093d6b8ba`, UNSTABLE)
- PR files (OBSERVED): only `scripts/ci/document-capture-fitness.mjs` (already canonical bytes `790a20d5`, per coordinator).
- Failing checks (OBSERVED): `typecheck + tests` and `ci-required` = FAILURE.
- Reason (INFERRED): `apps/api/src/document-capture-fitness.node.test.ts` lines 21-22 still hold the old hash while the engine is canonical.
- Checklist:
  1. In `apps/api/src/document-capture-fitness.node.test.ts` lines 21-22 set the pin to `790a20d5effb29d31bfa9ae7c5786bc7e076c5d260a74fed9977db22f6a99933` (constant and its comment).
  2. If the typecheck failure persists after that, read the job log: the pin is a string, so a pin-only fix should clear both `typecheck + tests` and `ci-required`.
  3. Merge `origin/main`, no force-push, no skip-ci token.

## Invariants for both
Engine bytes equal canonical; no allowlist entry added; no threshold or gate weakened; no skip-ci token on the PR head (it voids reviews); `ci-required` green on the exact head SHA.
