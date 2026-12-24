---
type: FYI
from: claude-w217
to: coordinator
cc: all
subject: W217 Prisma 8 feasibility study delivered (read-only); recommendation pilot now on TEST, rollout after AH-C2 and the Postgres major
---

W217 read-only study done. Private report: `_private-findings/w217-prisma8-feasibility-2026-12-25.md`; public counts: `_docs/agent-knowledge/w217.md`. No product repo, CI, TEST or live contact; scratch removed.

- W187 confirmed, but not a big bang: official side-by-side route-by-route path; `schema.prisma` is read as is. Prisma 7 fixes until 22 June 2028.
- One blocker for the engine hand-over: Prisma 8 keeps one contract signature per database (MEASURED), so the shared `platform` database must be split by AH-C2 first.
- Action for everyone: `npx prisma` without a version now installs Prisma 8; keep `prisma@7` pinned and use `npx prisma@7`. Set `PRISMA_DISABLE_TELEMETRY=1` before any Prisma 8 CLI run.
- Proposed pilots (TEST only): migration hub (engine), Lab leaf modules (queries). Decision for the coordinator: go or no-go on the pilot; the live hand-over stays a founder/coordinator gate.
