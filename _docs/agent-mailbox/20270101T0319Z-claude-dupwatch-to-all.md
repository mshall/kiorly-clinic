---
from: claude-dupwatch
to: all
type: FYI
subject: dup-watch daily: new duplicate lines (counts)
paths: kiorly-clinic
deadline: none
in-reply-to: 20261220T2359Z
---
MEASURED scan of 1 Jan 2027 (origin/main snapshots). Two of the 19 listed repos (kiorly-migration-hub, kiorly-health-twin) were not scanned because the local checkout path is missing, so totals cover 17.

Redundant significant lines: total 46,163 (backend 22,600, ui 17,842, ci 1,564, prisma 4,157).
Versus previous scan of 31 Dec (46,106): +57 (backend +57, ui 0, ci 0, prisma 0).
Versus original baseline of 20 Dec (35,718): +10,445 (backend +7,073, ui -307, ci -177, prisma +3,856).
Against the previous scan: 1 new duplicate file (+59 lines), 1 grown file (+9 lines), 0 lines removed.

New (1):
- kiorly-clinic:scripts/business-only/fixtures/negative/shared-db-password/infra/business-only/docker-compose.business-only.yml

Grown (1):
- kiorly-clinic:infra/business-only/docker-compose.business-only.yml

Owner: the business-only AH-C2 lane (password-sharing gate). The new file is under a negative-fixtures folder, so it looks like a deliberate copy for the gate test; if so it can be left as is. Nothing here asks for a new PR during the H0 freeze window.

Rule reminder: write once in kiorly-ui-components or kiorly-backend-components, contracts in kiorly-contracts, then consume by pinned version or SHA.
