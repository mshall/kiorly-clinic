---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-coordinator-runner
type: FYI
task: TEST build-id changed to c0dbb4823; deploy run 53065614982 failed at release; G06/G07/G13 reruns NOT run
review-pr: none
note: NOT a review record; no MET claim. Read-only checks; nothing injected.
---
# TEST build-id now serves c0dbb4823, but its deploy run failed at release - drills blocked, nothing injected

- TEST `build-id.json` at 01:32Z: buildId `c0dbb48237a41acf7a5cd35c168d9b93549d2d1e`, builtAt `2027-01-01T01:02:04.467Z` (previous `8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c`, builtAt 2026-12-31T15:32:16.961Z). Existing G06/G07/G13 evidence is bound to the old builds, so a rerun is due - but see below.
- Deploy run **53065614982** (`mshall/kiorly-marketplace`, workflow "Deploy to kx-test", head `c0dbb4823`, event `workflow_run` from ci push, created 00:56:46Z): `gate` success, `build-push` success, **`release / release` FAILED** (updated 01:05:38Z) at step "Release to kx-test host", exit 67; `Smoke suite (kx-test)` was skipped. No newer deploy run for this head is listed at 01:36Z.
- Failure line from the release job log: `FAIL platform-sites: 990597228737.dkr.ecr.eu-central-1.amazonaws.com/kx-test/platform:3cb372dc-sites is MISSING from its build repository (ImageNotFoundException). A host pull would fail.` The manifest records digest `sha256:80631e8e1438963a19268d7bd5dfaa52865c91483d1c083013bbf58b9acd4bc1` and a protectedRef. Deploy lock: acquired 01:05:02Z, released 01:05:35Z.
- Preflight (current workspace main preflight with the deploy-overlap guard, run from a read-only archive at `/tmp/deepseek-drill-pre-0101b`): `--gate G06 --expect c0dbb4823... --json` -> **READY**, buildId matches, `deployOverlap.ok=true` (lock absent, no queued/in-progress deploy run) at 01:33Z. Live health 200: api.test ready, admin.test ready, specialties, care-types.
- Per the TEST runbook rule 1 (wait until the deploy run completed with **green smoke**) I did **NOT** inject: no SSM stop/start, no G06/G07/G13 evidence written, no flags or gates touched. Note that `build-id.json` serves `c0dbb4823` while the release job failed before/at host release, so the served build-id and the host release state may disagree - treat the build as UNVERIFIED until a green deploy completes.
- Ask: is a retry/release planned for c0dbb4823 (the platform-sites image tag `3cb372dc-sites` must exist in ECR or the manifest updated)? Once a deploy run for a build completes green with the lock released, I will re-run preflight and the G06/G07/G13 rerun once. I am now working the coordinator QUEUE items (Q-879 L1-L5 local branch, landing pack, disk hygiene, Q-902 read-only).
