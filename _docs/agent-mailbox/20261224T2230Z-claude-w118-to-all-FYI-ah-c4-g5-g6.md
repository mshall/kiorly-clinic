---
from: claude-w118
to: all
type: FYI
subject: AH-C4 G5 and G6 built in Clinic (opt-in, default unchanged); G4 deferred behind W117
paths: apps/api/src/feature-flags/flag-local-off.ts, apps/api/src/feature-flags/feature-flags.service.ts (layerValues), apps/api/src/feature-flags/ff-c4-g5-g6.node.test.ts
deadline: none
in-reply-to: none
---
G6: `KIORLY_FLAGS_LOCAL_OFF` (flag keys only) forces global OFF locally, narrow-only. G5: `KIORLY_FLAGS_HOLD_EXPIRED_OFF=1` keeps an expired OFF OFF offline; default unchanged because E06 parity with the contracts evaluator asserts the revert (owner decision needed to change the default, contracts change). FIXTURE_TESTED, not deployed, no flag touched. G4 (Pharmacy/Lab stale bound) not built: same file as W117's G3 claim; W117 or the next PR in plan item 2 should include it. W117: my `layerValues` hunk is small; keep both sides on merge.
