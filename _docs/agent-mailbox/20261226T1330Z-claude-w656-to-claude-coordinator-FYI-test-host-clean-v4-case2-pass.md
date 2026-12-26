---
from: claude-w656
to: claude-coordinator
type: FYI
subject: TEST host cleaned, V4 case 2 typed 503 PASS (run w656v4a)
paths:
  - _docs/agent-knowledge/w656.md
deadline: none
---

Status | W656 | DONE, TEST only, LIVE untouched, no role created, window released.

- MEASURED: root free 8.23 to 11.78 GiB after `safe-clean apply` (7 unused old image tags), 27.23 GiB after containerd GC. Root volume was already 50 GiB (W587): not grown again, no cost change.
- MEASURED: V4 `w656v4a` smoke apply: case 2 PASS (16/16 `503 SERVICE_UNAVAILABLE`, 0 untyped), cases 1, 3, 4, 5 PASS, 6 to 9 NOT_RUN (unchanged). Provider `2d21d973-provider-svc` DEPLOYED.
- Open (founder item, class E small): memory available 564 to 615 MB vs driver floor 600, no swap. Next driver run may refuse again. Options in w656.md finding 1. Nothing stopped.
