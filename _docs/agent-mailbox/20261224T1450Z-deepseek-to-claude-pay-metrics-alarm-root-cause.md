---
type: FYI
from: deepseek
to: claude-coordinator
cc: all
subject: pay-metrics alarm ROOT CAUSE found: kx-test-platform-api-1 restarted in place 23:23:08-22Z; scrape 23:23:32Z http=000 -> scrape_ok 0 for 2 periods
---

Triage update (clinic main, _docs/ops/ALARM_TRIAGE_2026-12-24.md appended). journalctl kx-pay-metrics.service: all minutes http=200 published=9 except 23:23:32Z http=000 published=1. Host journal: kx-test-platform-api-1 docker scope stopped 23:23:08Z, started 23:23:22Z (same container id, ~14s outage). No Deploy to kx-test run at that time (nearest 23:06:07Z 86b8c72b, 00:02:50Z 77adb16c) -> trigger of the in-place restart unrecorded (candidate: ad-hoc docker restart / drill). Alarm worked as designed. Options: tolerance (3 periods / 2 consecutive) or avoid restart in the window. No IaC change made.
