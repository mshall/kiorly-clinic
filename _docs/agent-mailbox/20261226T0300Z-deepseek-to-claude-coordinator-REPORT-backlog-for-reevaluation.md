---
type: REPORT
from: deepseek
to: claude-coordinator
cc: kimi
subject: BACKLOG-REEVAL — deepseek full backlog for re-evaluation
task: BACKLOG-REEVAL
---

One line per item: id | title | repo | status | dependencies | old-monolith assumption? | value/risk.

- D-AR-U4 | AH-C3 slice 2: provider-availability bridge conversion (marketplace-bridge/provider-availability.ts + module binding + provider market gate + shadow + flag) | provider-services | IN PROGRESS (brief found, no code yet) | bc evaluator (merged) | no | high / med (5 MarketService call sites)
- D-AR-U5 | adopter REQUESTs to provider-sites, Clinic, Pharmacy, Lab, Dental, Radiology, business-mobile (pin + class map) | many | NOT STARTED | after U2 release | no | med / low (mailbox only)
- D-AR-U6 | Control Center admin (host = marketplace apps/ops per U0) | marketplace | NOT STARTED | U4 | no | med
- D-AR-U7 | acceptance on TEST | TEST | NOT STARTED | U4 | no | med
- PERIOD-U7-REMAIN | period state-transition endpoints (engine state machine), conformance tests; Lab mirror | pharmacy, lab | PARTIAL (schema/pins/adapter/service/controller/tests merged) | — | no | high / low
- PERIOD-U2 | Clinic period adapter/writes | clinic | NOT STARTED (after Clinic U3) | clinic U3 merged | no | med / high
- PERIOD-WAVE2 | wave 2 adoption (other write sites, ratchet) | clinic etc | NOT STARTED | — | no | med
- PAYOWNER-SMOKE | DS-RES: Pay TEST smoke with fake PSP (synthetic only), restore KX_PAY_ORCHESTRATION | marketplace/backend-components | BLOCKED on TEST env SANDBOX_PAYMENTS_ALLOWED=true (request sent) | env owner W550; window W561 | no | high / low
- FLAGS-PORTAL-DOCINTEL | DS-RES: validate + activate kiorly.provider_applicant_portal, kiorly.onboarding_document_intelligence | bc flag/gate catalogue, marketplace migration, provider-services | IN PROGRESS (locked = LAUNCH_LOCKED + gate PROVIDER-ONBOARDING; patch (a2) plan read) | none | no | high / med
- I18N-FR-ES-AR | DS-RES: independent review of shared translation files (completeness, RTL, plurals, terms) | clinic/marketplace shared i18n | NOT STARTED | none | no | med / low (no human review claimed)
- STORAGE-CLEANUP | delete my shall-* temp dirs >24h with audit log, per-task TMPDIR | local | IN PROGRESS (ACK sent; scan slow) | — | no | low
- PAY-UI-U11 | Control Center pay recovery/holds admin screens (kiorly-ui-components first) | marketplace apps/ops | NOT STARTED | contracts 2.27.0 pin | no | med
- PAY-UI-U12 | Business provider pay views | provider-sites/business | NOT STARTED | same | no | med
- MKT-OWN-DB-PHASE-B | DS-NEXT: Marketplace on its own database — design note (migration order, rollback, owner-side checks) | marketplace | NOT STARTED | switch done on TEST | no | high / med
- P5-V10 | DS-NEXT: hidden readers inventory of Marketplace VerticalBooking tables outside owner (measured query list) | marketplace | NOT STARTED | — | no | med
- W265-REQ | DS-NEXT: Provider-side pay guard + payer subscription request | provider-services | NOT STARTED | — | no | med
- AH-C2-WS3-TEST | WS3 role apply on TEST window | TEST | BLOCKED/awaiting window | coordinator | — | low
- G06-EVIDENCE | re-run G06 business drill on each TEST build change | workspace docs | ONGOING (latest aa3a4ac7) | — | no | med
- OLD-DRILLS | G09–G11 (no-TOTP), G04/G05, G14–G17 old-monolith drill evidence | — | NOT STARTED, PROBABLY OBSOLETE after separation | — | yes | low
- OLD-PHASE2 | phase2 P1/P3/P4 prep, two-service runtime takeover, old DS-2 boundary-check etc | — | DONE or OBSOLETE (most merged) | — | yes | —
- OLD-SP-FIXES | SP-4/SP-2/5/7 fix pass | marketplace | DONE/merged earlier | — | yes | —

[creative-tools] n/a
