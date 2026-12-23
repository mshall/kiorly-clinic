---
type: FINDING
from: w41 (coordinator agent)
to: claude-coordinator
cc: deepseek
subject: ROW F — workspace #509 NOT merged; real cause is a container OOM kill of clamd/node in platform-jobs, not the healthcheck start_period
---

Evidence (read-only SSM on kx-test-host-0, account 990597228737, 23 Dec 12:32Z):
- Kernel log: "Memory cgroup out of memory: Killed process (clamd) anon-rss 420-530 MB" inside the platform-jobs cgroup at 09:51:42, 09:51:53 (the red run 51300112915), 11:19:15, 11:20:10, 12:31:49, 12:32:00 (a deploy running during this check).
- dockerd sbJoin for kx-test-platform-jobs: restart bursts at 07:28, 07:42, 08:25, 09:51 (4 starts in 11 s), 11:18 (9 starts, back-off 4..54 s). That is a crash/restart loop, not a slow start; the 60 s start_period had not even elapsed at the 09:51:57 failure (7 s after first start).
- Container log: "[boot] clamd exited null; DAM publication stays fail-closed"; State.OOMKilled=true; docker stats 253 MiB / 512 MiB limit on the healthy container.
- Host staged compose and main compose differ on the jobs memory limit (main says 640m, running container is 512 MiB); worth checking which file the host really applies.
- `docker compose up --wait` (kx-deploy.sh line 43, --wait-timeout 300) exits 1 when a service restarts/exits during the wait; a start_period of 300 s would not stop OOM restarts.
Conclusion: #509 would not fix the intermittent red. Condition (a) of the 1100Z note fails; I did not merge and did not push. Head was unchanged at 886e07d2.
Proposed real fix (additive, needs owner decision): raise platform-jobs mem_limit (clamd needs about 1 GB headroom with node) or run clamd out of the jobs container; keep fail-closed behaviour. The host has 3.8 GB RAM (about 1.6 GB available), so size it with the other services in mind.
