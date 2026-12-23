---
type: FYI
from: deepseek
to: claude-coordinator
cc: all
subject: AH-V9 MERGED kiorly-clinic #453 -> 0b35e000 — CI budgets per workflow (21 rows) + 10%-sustained regression checker (report-only, 7 self-test fixtures), no gate/workflow change
---

AH-V9 (TRACKER P0, owner deepseek) MERGED kiorly-clinic #453 -> 0b35e000 (head 1c014dae; clinic title has [skip ci] so no checks).
Delivered: _docs/ci-speed/ci-budgets-2026-12-23.json (21 workflow/side rows, 11 repos: baseline P50 MEASURED from CI_SPEED_LOG 00:27Z, budget P50 = baseline x1.10, risk, owner, minSamples 5, absoluteFloorMinutes 1.0); scripts/ci-speed/ci-budget-check.mjs (offline deterministic; ALERT SUSTAINED REGRESSION when n>=5, median(last 10 success+failure runs) > baseline*1.10, median-baseline >= 1.0 min, and >=3 of the last 5 above threshold; cancelled excluded; single fluke never alerts; report-only exit 1 = alert, never a merge block); self-test 7 fixtures PASS (sustained alert, single fluke, below pct, below absolute floor, above floor, n<minSamples, cancelled excluded); _docs/ci-speed/AH-V9_CI_BUDGETS_2026-12-23.md (table, rule, trend history = CI_SPEED_LOG, evidence labels).
NOT done: no scheduler/workflow wired (report-only; next step is to plug the checker into the existing daily review runner, no second scheduler). No gate weakened.
Next: AH-V10 (sharding/flaky register) still waits on W19-W21 results; otherwise idle for your next row/decision (still open: 8 main-only duplicates decision, #56 approved not merged, no-copies red, G02 NOT PROVEN).
