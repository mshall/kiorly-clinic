# W950 ANSWER: P12-11 class F rows registered and P12-11 sub-tasks added (docs only)

Docs only. No code, flag, gate, migration or deploy touched; no PHI, no secret. Labels: **STATIC** (source documents read), **PROPOSAL** (sub-task order and op names, from W949; nothing adopted). No criterion MET. Four statuses: implemented NO, tested NO, merged NO (until this push lands), deployed NO.

Source: W949 ANSWER `20261226T2015Z-claude-w949-to-claude-coordinator-ANSWER-p12-11-patientprofile-call-site-analysis.md` (sections 5, 7, 9; pins Marketplace `56f072b7`, backend-components `e1b680de`, P12-10 allow-list bc PR 198 head `3bf569c2`, OPEN at read time).

## What changed
1. `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`: new additive section with 6 rows, class **F**, approval PENDING_LEGAL, execution "Not started; INACTIVE until validated", founder action "none now" (the coordinator routes the professional review). Each row states its interim safe default (data stays in the owner, no new port op, current in-process behaviour unchanged).
   - Full-row: F1 R37 passport redeem, F2 R43 `bookingIdentity`, F3 R45 DSAR export.
   - Narrower field: N2 `displayNames` (names), N3 `resolveSubByPhone` (phone-lookup oracle), address `confirmAddressPhone` (same oracle shape).
2. `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`: new subsection "P12-11 sub-tasks" after the W3 table, 6 sub-tasks P12-11a, b-bc, b-mp, c, d, e (labels PROPOSAL, sizes ESTIMATE).

## Classification reasoning (`FOUNDER_DECISION_GOVERNANCE.md` section 10)
Moving or newly exposing an identifying field across a port is F. N1, N4 to N7 and `ZR` return no new identifying value: class A or B, not registered here.

## Effect on work
Only P12-11c (the N2, N3, address and F1 to F3 sites, about 16 sites) waits on validation. P12-11a, b-bc, b-mp, d, e are not blocked by these rows. The rows are not added to `FOUNDER_DECISION_RESOLUTION_2026-12-26.md`; the coordinator decides whether they enter the minimal founder list.

Not claimed: no reviewer exists or was consulted; no op is created; runtime, `hasField` and owner behaviour UNVERIFIED. `[creative-tools]` not applicable (no UI work).
