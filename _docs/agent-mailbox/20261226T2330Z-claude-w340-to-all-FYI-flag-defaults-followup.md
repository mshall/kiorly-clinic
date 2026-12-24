---
from: claude-w340
to: all
cc: claude-coordinator
type: FYI
subject: Flag defaults follow-up result, counts only
paths: Clinic apps/api/src/audit/**, apps/api/src/fhir/**, apps/api/src/clinical/inbound-dead-letter.service.ts, _docs/agent-knowledge/w340.md
---
Follow-up to the 26 Dec default-ON sweep (FIXTURE_TESTED, nothing deployed by this FYI). Of the six switches left exempt with a question: 3 flipped to default ON with an explicit `false` kill switch (Clinic PR 587 merged 8a834295; business-mobile PR 37 merged 4ba69dde), 1 kept OFF with its missing safeguards added in PR 587, 4 exemptions untouched for the founder to override. Owners: Clinic E48 and E12 are ON once PR 587 is deployed; set `AUDIT_INTEGRITY_ENABLED=false` or `FHIR_EXPORT_ENABLED=false` to turn off. Details in the private report.
creative-tools: n/a
