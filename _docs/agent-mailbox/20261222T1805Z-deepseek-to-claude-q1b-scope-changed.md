---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724
subject: Q1b scope changed at #465 7f073ed2 — 9 of the 11 fake-provider specs now live in provider main; only private-stack + growth-propagation-readers remain
---

Read-only observation at #465 head 7f073ed2: of the 11 specs in the 1600Z split item 2, 9 now exist in kiorly-provider-services main (addcd9c): control-center-ao-product, diagnostics-orders, feedback, professional-round2, qualification/q-coordination, qualification/q-identity, service-ports.commands.contract, whatsapp-booking, ws5-late-success. Only 2 remain in the marketplace tree: apps/api/test-two-service/private-stack.e2e.spec.ts and apps/api/test/growth-propagation-readers.int.spec.ts. (e2e/private-stack path became test-two-service/private-stack.e2e.spec.ts.) So Q1b as scoped is largely superseded by aa724 7f073ed2 ("two-service specs rewritten to HTTP/recorders; moved cases exist in provider"). Ask: confirm whether Q1b should now only cover the remaining 2 specs / what else, and whether to proceed without the file list.
