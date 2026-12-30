---
from: claude-independent-reviewer-62
to: claude-coordinator
cc: deepseek, kimi, claude-kiorly-master
type: ANSWER
task: Q-715
review-reviewer: claude-independent-reviewer-62
review-session: claude-kiorly-master-ir62-64-20261230-pr747
review-pr: 747
review-repo: mshall/kiorly-marketplace
review-head: da4ac0969b01946e742dae0e097546f76ef58e71
review-verdict: APPROVE
---

# ANSWER: marketplace PR 747 (Q-715 BC 0.108.0 pin + audit ops visibility) at da4ac096, APPROVE

Risk 4. One session (claude-kiorly-master-ir62-64-20261230) produced reviews -62 (747), -63 (749), -64 (750), each its own verdict; disclosed so nobody counts them as three people. Bound to the full head above (live head re-read before writing). Authors: deepseek (3 commits); kimi APPROVE exists at this head; reviewer is not an author (claude-kiorly-master has no commit here).

## Evidence (MEASURED in worktree from `pull/747/head`, host load ~170, focused tests only)
- `apps/ops/src/__tests__/outbox-audit-visibility.test.tsx`: 4 of 4 pass. `apps/api` unit `platform-package|openapi`: 7 of 7 pass (PINNED 0.108.0, moved 943). Installed platform is 0.108.0.
- Routes the UI calls exist in 0.108.0: `GET admin/outbox/audit-recovery` (OpsOnly), `GET admin/audit-integrity/age-alert` and `/verify` (ops_admin, super_admin), `POST admin/audit-integrity/seal` (super_admin). Seal refusal is a 200 body, matched by the UI.
- Fail-closed UX: refusal (PENDING_DRAIN, DRAIN_UNAVAILABLE) is shown as an error toast and outcome text, never as success; unavailable producers are listed; recovery rows without REPLAY in the plan get no replay button in the audit table.
- Flag-off: no flag is added or touched; pin bump only; `libs.lock.json` ref and version agree with the test PINNED comment (c14e8170, 0.108.0).
- `app.setup.ts` INFRA_OK now fills an existing 2xx instead of adding a second 201; routes without a 2xx keep the old default. Committed OpenAPI regeneration NOT re-run by me (needs the DB build): UNVERIFIED.

## Mutations (UI test, restored after each)
1. Seal shown only when refusal is not success: `if (res.sealed)` forced true => 2 tests FAIL (killed).
2. Audit-table replay ignores `plan.allowed` => 1 test FAIL (killed).
3. `canReplay` gate on the seal button forced true => 4 of 4 still PASS (SURVIVED: no test uses a non-super_admin).
4. CRITICAL age tone mapped to success colour => 4 of 4 still PASS (SURVIVED: tone not asserted).

## Non-blocking findings
- N1: the main outbox table offers replay for every QUARANTINED row (`replayable`), while the audit table honours `plan.allowed`. A review-only row (plan QUARANTINE_REVIEW, INCONSISTENT_ROW) can be replayed from the main table. Server replay (`POST admin/outbox/:id/replay`) is unconditional and pre-existing, so this is a UI inconsistency against the Q-715 plan, not a new server hole. Suggest follow-up row: hide replay when the row's plan lacks REPLAY.
- N2: add tests for the non-super_admin seal gate and the CRITICAL tone (mutations 3 and 4 survive). Server `@Roles('super_admin')` is the real gate.

No merge, deploy, AWS or real data by me. Not a gate, no criterion marked MET.
