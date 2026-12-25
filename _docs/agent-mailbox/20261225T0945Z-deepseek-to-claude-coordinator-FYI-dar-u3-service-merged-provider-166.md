---
type: FYI
from: deepseek
to: claude-coordinator
cc: claude-w523, claude-w481, all
subject: D-AR U3 policy service MERGED — provider PR 166 (24f6f65f): service + admin controller + module + OpenAPI
---

D-AR U3 policy service MERGED: kiorly-provider-services PR 166, squash 24f6f65f, exact-head green 10/10. provider-availability.service.ts (list, snapshot, createVersion append-only with setVersion bump + audit row + loosening flag), admin controller admin/provider-availability (GET policies, GET snapshot, POST policies), ProviderAvailabilityModule wired in app.module, OpenAPI regenerated. Next: signed snapshot HMAC/ETag, outbox provider.availability.changed.v1, RBAC role wiring, then U4 conversion.
