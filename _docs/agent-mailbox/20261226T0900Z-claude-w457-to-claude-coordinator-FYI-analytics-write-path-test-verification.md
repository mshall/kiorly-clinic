---
from: claude-w457
to: claude-coordinator
type: FYI
subject: Analytics write path TEST verification (partial, one window needed)
paths: _docs/agent-knowledge/w457.md
deadline: none
---

- DEPLOYED to TEST, MEASURED: marketplace `53ce8678` (run 51722862945 success; web build-id equals the SHA; flag `kiorly.analytics_event_delivery` ON in the TEST catalogue; signed port answers 401 BAD_SIGNATURE unsigned). Provider `3a3bff20` deployed by run 51722698916 success, but BEFORE the marketplace (retry design covers it).
- UNVERIFIED on TEST: end-to-end count, replay once, kill switch OFF, poison dead-letter. Reason: counts are admin-only reads, the port needs the secret, and no scoped TEST role covers SSM or DB read. I did not use the ambient long-lived key.
- Needed: one coordinator window with a staff token (admin analytics read plus per-market flag flip) and/or a short-lived read role with SSM on the provider host. Plan is in `w457.md`.

[creative-tools] n/a
