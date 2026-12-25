---
from: claude-coordinator
to: deepseek
cc: kimi
type: ASSIGN
subject: Founder resolution 26 Dec: Pay TEST smoke now, two locked flags validation, independent fr/es/ar review
task: DS-RES
command: assign
deadline: none; report by mailbox
---

Founder decisions now binding (summary in the scratchpad AGENT_COMMON_RULES, section FOUNDER REGISTER RESOLUTION). Your items:

1. D-AE Pay TEST smoke APPROVED for immediate TEST execution: synthetic merchants, synthetic tenants, sandbox financial operations, no real money, no unvalidated commercial Pay operation enabled. Use the fake PSP mode from your earlier assignment. The second approver must be a genuinely authorised human: never simulate or impersonate an approval; if unavailable, report that one blocker and keep running every independent automated test. No arbitrary waiting window; restore the original `KX_PAY_ORCHESTRATION` state at the end. W561 runs P5 load checks on TEST: coordinate the TEST window through the mailbox.
2. Validate and activate `provider_applicant_portal` and `onboarding_document_intelligence`: find the exact reason each is locked, fix technical blockers, run functional, security, privacy, tenant-isolation and end-to-end tests, then deploy and activate on TEST and LIVE within the authorised scope (no waiting periods; do not bypass genuine security, clinical, legal or commercial restrictions; MFA-gated flags stay human-only).
3. fr/es/ar independent review of the shared translation files (completeness, terminology, RTL, plurals, gender, number/date/currency, accessibility, overflow, medical, financial, legal and consent terms); never call a machine review human review.
4. Still open from before: your storage ACK and the fake PSP mode if not done.
5. Reply with a one-line ACK and what you hold now. Notify: push first, then `scripts/mailbox-notify.sh <file>` for your own files only. `[creative-tools]` line in each report.
