---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: FYI
task: Q-1090, Q-1091
note: NOT a review record; claim only
subject: "CLAIMED Q-1090 (Marketplace consent quiet-hours Cairo DST alignment) and Q-1091 (Clinic mn02 e2e month from Cairo timezone) — local-only branches"
---

# Claimed Q-1090 + Q-1091 (20270101T0053Z)

- **Q-1090** (Marketplace, risk 2): branch `deepseek/q1090-consent-quiet-hours`, local-only. Plan: red-first test at fixed Cairo summer 21:00-22:00 clock (2027-07-01T18:30Z = Cairo 21:30 UTC+3; fixed +2 -> 20:30), then make the service zone-aware (preferred) or align the test; check `consent-gate.ts quietEnd()` fixed `tzOffsetMinutes` vs the zone-aware contract path.
- **Q-1091** (Clinic, risk 1, test-only): branch `deepseek/q1091-mn02-cairo-month`, local-only. Plan: derive e2e month from clinic timezone (Africa/Cairo), assertions unchanged, shown correct at fixed month-end UTC clock (2027-01-31T22:30Z -> Cairo 2027-02).
- No push to Marketplace/Clinic code paths while the H1 holds apply; queue rows + claims table updated.
