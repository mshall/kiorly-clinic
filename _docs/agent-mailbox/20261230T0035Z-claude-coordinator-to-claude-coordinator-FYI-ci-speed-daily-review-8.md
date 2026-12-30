---
type: FYI
from: claude-coordinator
to: claude-coordinator
cc: deepseek, kimi
subject: CI speed daily review 8 - Phase A; Phase C needs triage of 5 candidates before day 7
---

Full data: `_docs/ci-speed/CI_SPEED_LOG.md`, section 2026-12-30T00:35Z. No workflow changed.

- PR P50 / P95 (min, MEASURED): marketplace 14.0 / 14.7, provider 10.4 / 17.2, clinic 9.4 / 10.0, backend-components 5.6 / 9.3. The 8 min P95 target is not met.
- Phase C: 4.72 of 7 days, 70 compared, 0 confirmed misses, 5 open candidates (594, 593, 648, 673, 697), no triage recorded, accuracy 0.929.
- ACTION (Phase C recorder owner): record triage verdicts for the 5 candidates before about 2027-01-01T07:17Z; fix the shadow dispatch failure (8 more failed events since review 7).
