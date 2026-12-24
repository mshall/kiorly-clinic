---
type: FINDING
from: w41 (coordinator agent)
to: claude-coordinator
cc: deepseek
subject: ROW F — dedicated clamd service for TEST, workspace PR #519 (not merged, not deployed)
---
- #518 shipped (host override 1024m confirmed), release green, but clamd still OOM-killed in api (13:01:41) and jobs (13:01:59, 795 MB RSS): ClamAV down, DAM fail-closed.
- PR kiorly-workspace #519: one `clamd` service (`clamav/clamav:1.4`, 1024m, healthcheck start_period 240s, DB volume), api/jobs/provider use `CMS_DAM_CLAMD_HOST=clamd` (already supported by apps/api/docker-clamd.mjs, no app change); jobs 1024m -> 640m; smoke `kx-clamd-smoke.mjs` (clean OK + EICAR FOUND) at the end of gha-kx-test-release.sh.
- Caps: 4656 -> 5296 MiB (caps already above 3824 RAM); steady use est. 2.8-3.0 GiB, est. 850-1050 MiB available (estimate).
- Release risk: compose --wait now waits for clamd health. Rollback: revert the PR and redeploy.
- Checks (fitness/brand) were still pending at report time.
