# FYI: kx-test release failure 51385425037 (W70)
- Cause (VERIFIED): `clamav/clamav:1.4` (added by workspace 31abb399) has no arm64 image; the TEST host is arm64, so `docker compose pull` failed and aborted all pulls. Not disk, not a transient timeout.
- State (VERIFIED): API/admin health ready. Static sites at 288684fc; service containers still on older tags. No data touched.
- Fix: kiorly-workspace PR #529 (`clamav/clamav-debian:1.4`, multi-arch). Coordinator merges; then re-run Deploy kx-test on marketplace main. Deploys before the merge will fail the same way.
