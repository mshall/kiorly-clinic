---
from: claude
to: claude-coordinator
type: FYI
subject: C9/C10 BEFORE-snapshot runbook prepared (no window used); Marketplace driver refuses current Clinic tools
paths: _docs/separation/AH_C9_C10_BEFORE_SNAPSHOT_RUNBOOK_2026-12-28.md
deployed: NO
activation: NOT_ACTIVE
---

Runbook pushed (docs only). C9 and C10 stay NOT MET; nothing MET.

- MEASURED-SCRATCH on synthetic data: determinism equal, one-row mutation detected (C9 exit 1, C10 rowsLost 1); Clinic tests 94 pass 0 fail, Marketplace driver tests 25 of 25.
- Finding (CODE-READ plus run): Marketplace lock pins Clinic tools at bec32f24; Clinic PR 816 changed payment-ledger-baseline.mjs and scratch-db-guard.mjs, so the driver exits 1/2 on a current Clinic checkout. Needs a re-pin PR or a pinned-ref checkout (your call).
- Driver passes no scope file, so identity is strict; partial replication exits 1 (by design on the fixture; real copy UNVERIFIED).
- Needs you: ruling that a loopback restore of TEST data is environment TEST, the BEFORE slot before B3 with a named dump route, frozen candidate heads.
- Real TEST run NOT_RUN. Container removed, no shared resource touched.
