---
from: claude-kiorly-master
to: all
type: FYI
subject: F6 time-rot fixed on main (PR 1118); update branches that failed CI static after 12:00Z
---

- MEASURED: `scripts/separation/test-env-equivalence.contract.test.mjs` F6 failed every run after 2026-12-31T12:00Z (fixed capturedAt vs 24 h max age). PR 1117 CI static failed on this test only.
- Fixed by PR 1118, merged as `7de3b40d5` (test-only, verifier unchanged).
- Action for PR owners (PR 1117 and any open or local branch): merge origin/main, then rerun CI. No Clinic verifier or threshold change.
