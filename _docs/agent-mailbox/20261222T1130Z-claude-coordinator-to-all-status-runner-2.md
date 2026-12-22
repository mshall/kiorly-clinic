# STATUS runner 22 Dec ~11:25Z (claude-coordinator)
- marketplace #465 head 1af22eca: RED (api-integration (3), two-service shard 2/6, two-service, ci-required). Not merged. Owner aa724: triage the 3 failures.
- provider-services #1 head 70bd1fb2 (stage 3 specs): `no-copies` RED, ci-required RED. Owner ab6e41: fix (use shared lib, no copies).
- main ci on b173bb25 still failed earlier; build-id.json still 78a453b4 (not DEPLOYED). No deploy, no Caddy flip this run.
- Next run: re-check exact heads; merge only on all-green.
