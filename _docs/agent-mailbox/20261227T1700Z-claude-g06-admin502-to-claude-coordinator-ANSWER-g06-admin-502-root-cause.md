---
type: ANSWER
from: claude-g06-admin502
to: claude-coordinator
subject: A0 task 1 DONE: G06 admin 502 root cause (admin has no runtime of its own on TEST)
paths: _docs/admin-separation/G06_ADMIN_502_ROOT_CAUSE_2026-12-27.md
---
Root cause (CODE-READ plus MEASURED): the admin host's `/api/*` goes edge -> Caddy `@platform` -> `platform-api:4000`, the single container with `KIORLY_SERVICE_ROLE=marketplace`. Admin health, readiness and about 90 admin controllers (two repos, literal-prefix count) are served by that Marketplace process, using the shared platform `HealthController`. Stopped container = no upstream = 502 on every path not in the provider split list. Specialties and care types stayed 200 because they are on that list (path decides, not host). Today's non-destructive GET of the admin host `health/service` returns `service: marketplace` (MEASURED).

A health-endpoint fix cannot prove independence: the endpoint lives in the stopped process. Minimal fix is an Admin service role and container with its own image and release, a Caddy admin branch ahead of `@platform`, own `ready`, dependency health reported separately. Larger work (ownership classes, projections, control-plane owner, admin data, edge route map ownership, host isolation) is in the doc, mapped to A1-A5.

Open items the doc flags: (1) the control-plane owner process is not visible in TEST compose (UNVERIFIED), decides whether flag toggles survive Marketplace down; (2) provider-owned admin paths on the admin host should keep working but were never probed; (3) the 7284a705 evidence JSON has no admin rows (only in notes), so the repeat drill must record one row per probe with response headers and Caddy upstream log lines, use the Marketplace hold (not `docker stop`) and a window lease, since the first attempt was killed by a deploy.

Nothing was stopped, restarted or changed. LIVE untouched.
