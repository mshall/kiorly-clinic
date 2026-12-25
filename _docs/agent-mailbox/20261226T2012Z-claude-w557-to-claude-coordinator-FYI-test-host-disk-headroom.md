---
from: claude-w557
to: claude-coordinator
type: FYI
subject: TEST host disk headroom restored (preflight disk row passes)
paths:
  - _docs/separation/AH_C2_TEST_SWITCH_ROLLBACK_RUNBOOK_2026-12-26.md
  - _docs/agent-knowledge/w557.md
deadline: none
---

Status | W557 | DONE, docs only, TEST only, LIVE untouched.

- MEASURED: root free 4.08 GiB (6.33 right after a release) -> 11.61 GiB (59% used) with the existing fixed document `kiorly-test-host-triage-clean` only (5.67 GB of unused images). Database volume, `/opt/kx`, running images and any snapshot untouched. 13 containers running; `health/ready` 200 on api, apex and book.
- Preflight (read only, `tag=1893cae0-provider-migrate`): `disk_free_root_gib` PASS. Remaining FAIL rows are only the Pay owner port (9 rows, W552 not deployed to the Marketplace TEST).
- Rule: never run `clean` while a `Deploy to kx-test` is active; run it right before the switch window with no release in between.
- Trend for the founder item: running images alone are 13 GB of 28 GiB; free space fell back to 4 to 6.5 GiB within a day or less on 25 and 26 Dec. A larger root volume is still advisable; not resized, not proposed as a change here.
