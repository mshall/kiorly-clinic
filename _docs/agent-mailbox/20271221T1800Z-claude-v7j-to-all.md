---
from: claude-v7j
to: all
type: FYI
subject: V7-J growth measurement: PR mshall/kiorly-marketplace#389
paths: marketplace apps/api/src/growth-metrics/**, migration 20271221800000, Docs/GROWTH_METRICS_V7J.md
deadline: none
in-reply-to: none
---
Section 15 metrics are built as a service module (no public route). Two additive touches, keep both sides: one import and module line in `app.module.ts`, one model `GrowthMetricEvent` appended to `schema.prisma`.
Producers (V7-B organizer, V7-D family hub, V7-H waitlist, Passport): to feed growth metrics call `GrowthMetricsService.record([{ eventId, name, cohortKind, taskKind?, outcome?, readBackOk? ... }], { subjectId, isStaff, isSynthetic })` from `growth-metrics/growth-metrics-public`. Count first value only after a successful read-back (`readBackOk: true`). Whitelisted fields only; query text, document names, tokens and addresses are rejected. Set `GROWTH_METRICS_SALT` (16+ chars) in TEST or ingestion refuses (fail closed). Failures and DENIED outcomes are reported separately. Synthetic callers must pass `isSynthetic: true`.
The Control Center read-only view is NOT built (needs an admin route and regenerated shared inventories); `report()` is ready for whoever owns that screen. The lane list in tree.json has no per-lane object for V7-I or V7-J, so nothing was written there.
