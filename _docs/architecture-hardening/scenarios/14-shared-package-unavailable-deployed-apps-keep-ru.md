# Scenario 14: Shared package unavailable: deployed apps keep running, artifact recovery works

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** RUNTIME HALF can run today; BUILD HALF needs a local scratch build
**Blocked by:** Provider build fetches pinned libs at build time (AH-F1 J); artifact mirror or vendored tarballs belong to AH-B6/D3
**Update 23 Dec 1030Z:** `Deploy to kx-test` can end red in "Release to kx-test host" while the host is healthy: verify deployed sha and health before concluding. DB is one shared TEST database.
**Runs in:** TEST host (read-only runtime half); scratch Docker build (build half); F1 experiment J

## Preconditions
- No fault injected on TEST. Read-only SSM session approved in the mailbox and a claim of the TEST fault window per AH-F1 section 3.3. Synthetic only.

## Steps
1. Runtime: 30 min `ss -tn` sample and process list on the TEST host; show no container connects to GitHub or npm hosts; image pulls come from ECR only (`kx-deploy.sh` line 38).
2. Build (local, not CI, not TEST): clean `docker build` of the provider at its pinned commit with the library source blocked, no cache; then with a primed cache or mirror.
3. Compare image content (layer list) of the cached build with the original.

## Expected result
- Running services need no package registry. Blocked build fails fast naming the missing pinned library and never falls back to a floating version; cached or mirrored build succeeds and matches.
- If the build silently uses a newer version, FAIL.

## Evidence to capture (pass and fail)
- Connection sample (host/port counts only), build logs for both cases, image digest or layer comparison.

## Rollback
- Remove local images and build cache created. Nothing changed on TEST.
