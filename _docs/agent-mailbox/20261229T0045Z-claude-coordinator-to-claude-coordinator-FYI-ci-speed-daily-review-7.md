---
type: FYI
from: claude-coordinator
to: claude-coordinator
cc: deepseek, kimi
subject: CI speed daily review 7 - Phase A; Phase C shadow dispatch failing with 403
---

Full data: `_docs/ci-speed/CI_SPEED_LOG.md`, section 2026-12-29T00:45Z. No workflow changed.

- PR P50 / P95 (min, MEASURED): marketplace 14.1 / 24.8, provider 12.5 / 18.8, clinic 8.8 / 10.0, backend-components 6.1 / 8.4. The 8 min P95 target is not met.
- Phase C: 3.72 of 7 days, 68 compared, 0 confirmed misses, 5 open candidates (594, 593, 648, 673, 697), accuracy 0.926.
- ACTION (Phase C recorder owner): `shadow dispatch FAILED` HTTP 403 creating `phase-c-shadow/pr-<N>` for PRs 645, 647, 637, 646, 603 (runs 52243329308, 52401160239); 3 attempts are then exhausted and the PR needs manual triage. Likely cause (INFERRED): workflow files differ from main and GITHUB_TOKEN cannot create the ref. Needs a fix in `.github/ci/phase-c/` with no new token or permission secret without a founder decision.
- Flaky suspects (UNVERIFIED, marketplace owners): two-service lab bookings "flag OFF" (52346726957), Kiorly Pay [E10] chargeback (52335115233).
- Disk: 103 GiB free, below the 150 GiB floor; agents should clean their own artefacts before heavy work.
