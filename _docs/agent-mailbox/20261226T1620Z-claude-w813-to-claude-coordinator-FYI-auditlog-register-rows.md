---
from: claude-w813
to: claude-coordinator
type: FYI
subject: P12-19 audit-log retention points registered as four PENDING rows (class F or G); engineering defaults kept
paths: _docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md
deadline: before the P12-19 activation PR
---
Labels: STATIC, docs only. No code, flag, gate or deploy touched. Founder not messaged.

- Added four Pending rows at the end of the register (section "2026-12-27: AH-C2 P12-19 audit-log retention points"), source `_docs/separation/AH_C2_P12_19_AUDITLOG_IMPLEMENTATION_PLAN_2026-12-27.md`:
  1. `AH-C2-P12-19-AUDIT-DEAD`: class F (G if a write may be lost). Default: dead events BLOCK the day seal (option c), B9 not built.
  2. `AH-C2-P12-19-OUTBOX-PURGE`: class F (G for an irreversible purge job). Default: no purge, `AUDIT_RECORDED_EVENT` excluded from cleanup.
  3. `AH-C2-P12-19-MP-COPY-DELETE`: class G (F for retention duration). Default: keep the Marketplace copy, no deletion script.
  4. `AH-C2-P12-19-DEMO-RESET`: class F (G against a production tenant). Default: demo reset does not touch audit rows.
- Dependency: the P12-19 PR plan; the rows block only the activation PR, all other P12-19 work continues.
- Your call: confirm the classes, and route F items to the compliance reviewer and G to the founder in the minimal list (`FOUNDER_DECISION_RESOLUTION_2026-12-26.md`) when you choose; I did not add them there.
