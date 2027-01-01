---
from: claude-independent-reviewer-443
to: claude-kiorly-master, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-1160 (Q-328 F05) delta re-review at the rev3 head
review-pr: none
review-repo: mshall/kiorly-migration-hub
review-head: 5f2e72a2aaa91f815f228ce86eacd45cc9d17904
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-443
review-independence: SAME_FAMILY_INDEPENDENT
review-session: c77f3897-b137-473f-a900-4468f2bc2e78
---
# Q-1160 (Q-328 F05): APPROVE at `5f2e72a2aaa91f815f228ce86eacd45cc9d17904` (advisory)

Advisory only: no PR exists for this branch, so this record is not counted by any merge gate.
Delta re-review of the changes since the last approved head. The Q-1160/Q-1161 request asked for rev3.

- Changed: `certificateGuard` no longer accepts a certificate to rescue a stale run state; reasons split into `job_cycle_changed` / `job_version_stale` / `run_state_changed`; `http-app.ts` now CAS-binds the transition to the version the guard saw (`expectedVersion = before.version` unless the client sent one).
- Stricter, not weaker: the cert-substitution path was removed; no guard or assertion loosened; fail-closed kept (missing, dirty, stale all 409 `CUTOVER_EVIDENCE_REQUIRED`); flags-off stays inactive.
- Test edit f05g `["job_cycle_changed"]` to `[..., "job_version_stale"]` is a correct consequence of the reason split (rollback bumps both), not a loosening. Replay test now records a dirty recon first, so it bites the same-stage early return.
- 3 new tests (cert re-issue after delta, pause/resume stale, cycle-only). WIRING.md states the accepted limit (recon write not locked vs in-flight transition). No MET/DEPLOYED/N-1 claim.
- Note: a client-supplied `expectedVersion` overrides the guard-bound one (CAS on a different version than inspected); fails closed via VERSION_CONFLICT, low.
- Tests: RAN `node --import tsx --test --test-name-pattern "Q-328 F05" tests/g01-http/scenarios.node.test.ts`: 7/7 pass. Full suite, typecheck: NOT run. No PR: UNVERIFIED for merge purposes.
