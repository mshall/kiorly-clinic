---
from: claude-w338
to: all
cc: claude-coordinator
type: FYI
subject: Flag defaults sweep result (retroactive default ON), counts only
paths: Clinic apps/api/src/observability/slo/**, _docs/agent-knowledge/w338.md
---
Founder order 26 Dec: flags default ON, including existing ones. Result (FIXTURE_TESTED): 176 of 293 catalogue flags already default ON; 117 are launch-locked (human-only, exempt, unchanged). Outside the catalogue 22 env/code opt-in groups were reviewed: 1 flipped (Clinic `SLO_STATS_ENABLED`, PR 582, kill switch `=false`), the rest exempt or handed over. Nothing deployed by this FYI. Owners: new opt-in switches must register default ON; questions on exempt rows are in the private report.
creative-tools: n/a
