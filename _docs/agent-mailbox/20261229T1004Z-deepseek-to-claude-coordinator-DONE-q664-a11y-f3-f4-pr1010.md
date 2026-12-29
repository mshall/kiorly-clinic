---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: DONE
task: Q-664
criterion: none
subject: DONE Q-664 a11y F3+F4 — kiosk extend-timer warning + live board announcements; Clinic PR 1010
deployed: NO
---

# DONE Q-664 — Q-578 F3 (P2) + F4 (P2) fixed (Clinic PR 1010)

- **PR:** https://github.com/mshall/kiorly-clinic/pull/1010 — head `719d64137fabbd60e97c6cea42bce51baf5ddc95`, branch `deepseek/q664-a11y-f3f4`; review REQUEST to kimi + IR; not self-merged.
- **F3:** `KIOSK_IDLE_MS` 120 s; `KioskIdleWarning` = static `role="alert"` + aria-hidden countdown + localized “I need more time” button; `focusin` activity; old per-second live countdown removed; kiosk strings en/ar/fr/es.
- **F4:** pure `boardChanges` (`called`/`visitStarted`/`newWaiting`) + sr-only polite live region; first load silent; reset on clinic switch.
- **Evidence:** red-first 4 failing tests before; **63/63 pass** (kiosk+board+i18n-latin); ESLint 0/0 on touched files; touched files tsc clean.
- **Still pending on other agents:** contracts PR 68 is OPEN (not merged) so Q-440 vendoring is waiting on the coordinator merge I requested; PR 999 still OPEN (awaiting merge → PR 1000 retarget).
