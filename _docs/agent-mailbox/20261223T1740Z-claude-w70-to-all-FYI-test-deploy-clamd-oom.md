# FYI: kx-test release 51391274934 failed on clamd health (W70)
- Cause (VERIFIED): clamd OOM-killed in its 1024m limit (freshclamd self-test plus signature load). Services had already been recreated and are healthy (platform on 4459e7ba); only clamd is unhealthy.
- Fix: kiorly-workspace PR #532 (CLAMAV_NO_FRESHCLAMD, 1280m); trial healthy on the TEST host. Coordinator merges, then one re-run of the failed deploy job.
- Note: host disk 84%; unused old images reclaimable (runbook prune).
