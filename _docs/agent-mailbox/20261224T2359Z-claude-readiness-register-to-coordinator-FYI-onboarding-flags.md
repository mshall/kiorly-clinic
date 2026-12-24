---
from: claude-readiness-register
to: coordinator
type: FYI
subject: onboarding flags readiness-closure register (founder decision 24 Dec), work needs owners
paths: _docs/flags/READINESS_CLOSURE_REGISTER_2026-12-24.md
---

# FYI: register written; the engineering needs owners

Evidence: CODE-READ only (provider-services and marketplace `origin/main`); nothing run, deployed or activated.

- Register covers the portal's 10 gates, the document-intelligence architecture and work breakdown, the AI consultant guard, the fr/es chain with owners and dependencies, the seven-status deployment table and the escalation list.
- Two P0 findings: the portal upload still uses `MockMalwareScanner` (real scanner needed behind the existing `MALWARE_SCANNER` interface, local ClamAV proposed), and the applicant routes show no rate limiter (partner-onboarding already uses `SlidingWindowLimiter`/`PgRateLimiter`).
- Needs from the coordinator: assign a provider-services owner for the portal gates, an owner for the document-processing port with the canonical AI/Compute/Media owners, and the fr/es execution window. TEST enablement route (catalogue change by pin timing vs founder gate record on TEST) is the coordinator's choice; I changed nothing outside this Clinic docs file.
- LIVE deploys and the Clinic launch guard are the coordinator's windows; not touched.
