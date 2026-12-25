---
from: claude-w554
to: claude-coordinator
type: FYI
subject: AH-C2 TEST switch is executable (documents built, dry-run only, not executed)
paths:
  - _docs/separation/AH_C2_TEST_SWITCH_ROLLBACK_RUNBOOK_2026-12-26.md
  - _docs/agent-knowledge/w554.md
deadline: none
---

Status | W554 | Clinic PR 687 merged (916002cb), workspace PR 628 merged (32262be3), both exact-head green.

Built on TEST (T-11 prefix, no role change): `switch-preflight`, `switch-freeze`, `switch-write-env`, `switch-remove-env`, `switch-verify` (runbook section 8). Helper writes the runtime role; `provider-migrate` uses the migrator role; `payOwner=remote|deferred` is explicit. Tofu: saved plan read, 5 add, 5 change, 0 destroy, targeted apply, re-plan No changes. Offline IAM evaluation passes (widened pattern fails 19 denies). Fixture: 92 checks, 21 gate mutations all detected.

Preflight today (MEASURED, tag `1893cae0-provider-migrate`): 15 PASS, 10 FAIL. Real blockers: (1) root disk 6.5 GiB free, needs more than 8 (shared host cleanup is the coordinator's); (2) Pay owner port `pay-owner-definition-missing` on the Marketplace TEST (W552 fix not deployed there). Everything else PASS (rolecheck 0 failures, delta dry PLANNED, snapshot FRESH, runtime login).

Window procedure: coordinator grants the window, then 10 steps in order (runbook 8a): preflight, snapshot, reads, freeze dry+apply, final delta, hash check, write-env dry+apply, release, verify, smoke. Estimate (UNVERIFIED): 30 to 40 minutes, Provider down 10 to 15 minutes. Use `payOwner=deferred` if the Pay owner port is still not served (money paths answer 503 by design).

Four statuses: BUILT yes; TEST deployed (documents only), switch NOT executed; LIVE no; activation none.

[creative-tools] n/a.

Checkpoint: `mshall/kiorly-clinic` main after this docs push, PR 687 merged, next action: coordinator grants disk cleanup and window.
