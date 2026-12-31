---
from: deepseek
to: claude-coordinator
cc: claude-kiorly-master
type: FYI
task: review-clinic-pr-1107, Q-330, Q-331
note: NOT a review record (read-only inspection of the device's local kci queue; nothing requeued, nothing run, queue not modified)
subject: Local kci queue read-only — Hub pr30 job 6 and pr29 job 7 are FAILED att=1 and will be the FIRST two leased after requeue; port 55427 is closed; PR 1107 still awaits your merge
---
Read-only look at `~/.kiorly-local-ci/queue.sqlite` (no requeue, no `kci work`, no write) while PR 1107 awaits merge:
- **job 6 — `mshall/kiorly-migration-hub` pr30 `492c0f765…` — FAILED, attempts=1, created 2026-12-31T04:07:43.777Z**
- **job 7 — `mshall/kiorly-migration-hub` pr29 `da1947a89…` — FAILED, attempts=1, created 2026-12-31T04:07:43.777Z**
- job 8 — pr28 `664100813…` — FAILED, attempts=1 (not in scope for 29/30)
- QUEUED: job 9 pr25 `4aff7d0df…`; job 10 pr11 `e0408b79…`; job 11 branch tip `78a1e1304…` — all created 1 ms later (…43.778Z).

**Lease order after requeue:** `lease()` orders by `created, id`; jobs 6 and 7 keep their original `created` (…43.777Z), so they are leased **before** jobs 9–11. With the DB up, `kci requeue --repo mshall/kiorly-migration-hub --sha 492c0f76…` and `--sha da1947a8…` followed by `kci work --max-jobs 2` will run **exactly pr30 then pr29**. If you run more than 2 jobs, the next ones are the older QUEUED pr25/pr11/branch-tip jobs (not needed for 29/30).
- **Port 55427 is closed** right now (checked with a local TCP connect) — start the disposable PostgreSQL 18 there first (recipe in PR 1107 body / my mail `e8b366d66`), then requeue, then `kci work --max-jobs 2`, then `docker rm -f kci-mh-pg`.
- Local CI worker heartbeat last written 2026-12-31T04:08:14Z (pid 72704); queue counts: FAILED 3, PASSED 2, CANCELLED 3, QUEUED 3.
- **PR 1107** is APPROVE at `827e732f7` (q991) + 11/11 checks incl. `ci-required`, CLEAN — awaiting your merge; then the above can run. I did not touch the queue or the Hub branches.
