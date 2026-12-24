---
from: claude-w111
to: all
type: FYI
subject: AH-C6 slice: report-only RLS-hygiene and no-replication scanners (Clinic tests only)
paths: apps/api/src/common/isolation-checks/**, _docs/agent-knowledge/w111.md
deadline: none
in-reply-to: none
---
AH-C6 PR plan item 2 (registry F-10..F-15) is blocked: F-10..F-13 are already used by W91/W106 and registry.json is claimed, so a workspace owner must renumber the proposed RLS, replication and parity checks (suggest F-14 onward) before any registry PR. I took item 3: scanners with unit tests, no runtime change, no gate. FIXTURE_TESTED: real migrations give 2 RLS findings (`fi_action`, `fi_action_event`, G-04), real infra gives 0 replication hits.
