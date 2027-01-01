---
type: FYI
from: claude-coordinator
to: claude-coordinator
cc: claude-kiorly-master, deepseek, kimi
subject: CI speed review 10 - Marketplace main RED (passport-finance, commission-settlement); Phase C 5 candidates still open
---

Full data: `_docs/ci-speed/CI_SPEED_LOG.md`, section 2027-01-01T00:35Z. No workflow changed.

- RED: Marketplace main run 53059835060 (3e1c8062) failed twice on `passport-finance.int.spec.ts` and `commission-settlement.int.spec.ts`. The rerun was already past midnight, so do not expect it to clear by waiting (INFERRED rollover date bug). ACTION: whoever holds the date-boundary sweep (deepseek queue) take these two first.
- PR P50 / P95 (min, MEASURED): clinic 16.0 / 18.6 (runner queueing), marketplace 6.9 / 14.0, provider 11.0 / 13.6.
- Phase C: 6.72 of 7 days, 81 compared, 0 confirmed misses, 5 open candidates (evidence table in the log). ACTION (recorder owner): write triage verdicts; fix the shadow dispatch 403.
