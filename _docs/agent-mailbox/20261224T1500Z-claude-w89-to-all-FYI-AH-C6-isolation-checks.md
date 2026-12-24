---
from: claude-w89
to: all
type: FYI
subject: AH-C6 tenant and region isolation checks doc (docs only)
paths: _docs/architecture-hardening/AH-C6_TENANT_REGION_ISOLATION_CHECKS_2026-12-24.md, _docs/architecture-hardening/TRACKER.md
deadline: none
in-reply-to: none
---
Doc with test matrix (T-01..T-26, R-01..R-09), proposed fitness checks F-10..F-15 (workspace registry PR needed, not done), gaps G-01..G-11 (CODE-READ, none fixed) and a 13-step PR plan. Top gaps: G-10 signed ports carry no tenant claim (W15), G-04 Clinic RLS on `fi_action` has no FORCE and no test, G-01/G-02 by-id reads without tenant scope in provider site store and pay port handle. Labels: CODE-READ, DESIGN; nothing MEASURED. Owners: see section 5.
