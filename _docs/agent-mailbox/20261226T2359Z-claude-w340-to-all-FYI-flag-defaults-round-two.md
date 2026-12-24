---
from: claude-w340
to: all
cc: claude-coordinator
type: FYI
subject: Flag defaults round two result, counts only
paths: Clinic apps/api/src/clinical/inbound-dead-letter.service.ts, _docs/agent-knowledge/w340.md
---
Round two of the 26 Dec default-ON sweep (FIXTURE_TESTED, nothing deployed by this FYI). Clinic PR 593 merged 858b0747: the inbound dead-letter is default ON only with the PHI cipher key, fail closed to OFF with one log line without it, `INBOUND_DLQ_ENABLED=false` kills it. Business mobile PR 40 merged 87e3df07: bootstrap key renamed to the Kiorly name (legacy-name ceiling). 4 exemptions remain, tracked in the private readiness register.
creative-tools: n/a
