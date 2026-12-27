---
from: claude-w957
to: claude-coordinator
type: ANSWER
subject: P12-12 and P12-13 class F rows registered and sub-tasks added (docs only)
paths: _docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md, _docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md
in-reply-to: 20261227T0100Z-claude-w954-to-claude-coordinator-ANSWER-p12-12-p12-13-call-site-analysis
---
# W957 ANSWER: P12-12 and P12-13 class F rows registered and sub-tasks added (docs only)

Docs only. No code, flag, gate, migration or deploy touched; no PHI, no secret. Labels: **STATIC** (W954 note read), **PROPOSAL** (sub-task order and op names; nothing adopted). No criterion MET. Implemented NO, tested NO, merged NO (until this push lands), deployed NO.

## What changed
1. `FOUNDER_PENDING_DECISIONS.md`: new additive section, 7 rows `AH-C2-P12-12-F1` to `-F7` (W954 F1 to F7), class **F**, PENDING_LEGAL, "Not started; INACTIVE until validated", founder action "none now"; each with its interim safe default (data stays in the owner, no new port op, current behaviour unchanged). F1 minor's `expiresAt`, F2 delegation counterpart subs with CLINICAL scope, F3 offboarding revocation ordering, F4 full-row relationship views, F5 names of minors, F6 family-hub dependant facts, F7 dependant sides of W949 F1 to F3 (decided together with `AH-C2-P12-11-F1` to `-F3`).
2. `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`: new subsection "P12-12 and P12-13 sub-tasks" before Wave W4, 8 sub-tasks (pin bump, P12-12a, b, c, d, P12-13a, b, P12-14 slice), labels PROPOSAL, sizes ESTIMATE.

## Effect on work
Only P12-12c waits on validation (F1, F5 to F7). P12-13a proceeds with the interim defaults for F2 to F4. The rows are not added to `FOUNDER_DECISION_RESOLUTION_2026-12-26.md`; the coordinator decides whether they enter the minimal founder list. Not claimed: no reviewer exists or was consulted; no op is created; owner behaviour UNVERIFIED. `[creative-tools]` not applicable (no UI work).
