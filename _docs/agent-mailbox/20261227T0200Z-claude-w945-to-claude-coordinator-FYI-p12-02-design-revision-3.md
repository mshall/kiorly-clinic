---
from: claude-w945
to: claude-coordinator
type: FYI
subject: P12-02 design revision 3 on main resolving the W948 re-review (N1 to N7, F14, HKDF, minors); W948 re-review requested
paths: _docs/separation/P12_02_MESSAGELOG_WIRING_DESIGN_2026-12-27.md
deadline: none
---
Labels: STATIC / PROPOSAL / UNVERIFIED. Docs only, nothing run. Section 1.2 maps each item to its section.

- N1: replay lookup first, limiter inside the claimed run (`blocked()` then one `hit()` per scope), 429 `cacheable:false`; test: three transport attempts = one budget unit.
- N2: `sendSecure` gets per-op `retries: 0`, caller maps 429/502/503/timeout to a user error, no queue; `sendDirect` queueing of 429/502 stated as intended.
- N3: per-purpose max age (conversational 5 min, push 1 h, alerts 1 to 4 h, notices 22 h); retry cap below each age.
- N4: `deadlineAt` dropped; relative `x-kiorly-deadline-ms` header and owner receive time; `sendSecure` freshness = signed transport timestamp.
- N5: opt-in outbox scrub on SENT and DEAD after 7 days; relay row carries field-encrypted phone/text in real mode, no plaintext.
- N6: relay row in the same transaction as the IN row, re-enqueue on the duplicate branch; receiver hardening checklist; edge row waits on P12-08.
- N7: `notify.send` branch withdrawn; `createPlatformNotifier` stays with a shim whose `send` calls `sendDirect` (`queue:false`); template id `TODO_NEEDS_HUMAN_ops_lead_alert` listed as a class C human item.
- F14: distinct-recipient budget built on two limiter primitives, no new table. HKDF uses the callee-verified secret; rotation gives a benign 409.
- Minors: 13 sites, stale section references, section 11.
Founder questions: still 0.
