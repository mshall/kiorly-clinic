# Deploy to AWS: failed runs diagnosis (2026-12-28)

Scope: read-only. Source for Q-226 (`E51_GATES_0_5_REAUDIT_2026-12-28.md`). Nothing dispatched, rerun, cancelled or changed; AWS not touched. Account ids not recorded.
Evidence labels: MEASURED (read from run/job logs via `gh`), INFERRED (reasoned from code/history).

Last three runs of `Deploy to AWS` (all `workflow_dispatch` on `main`, last run 2026-12-24): 51550813849 failure, 51540514331 failure, 51540444017 success (scope-only run, all CI/deploy jobs skipped).

## Run 51550813849: LAUNCH-GUARD REFUSAL (by design)
- Head sha `de6f06559cd0128c951ef9d621cd8b557b727559`; trigger workflow_dispatch; created 2026-12-24T08:59:56Z. (MEASURED)
- All CI shards and scope job succeeded; only job `deploy`, step "Launch block (fail closed, V20 G19/G20)" failed. (MEASURED)
- Error: `LAUNCH BLOCK: REFUSED [GATED] target=clinic-live-pilot repo=kiorly-clinic` with release evaluator verdict NO_GO (PASS 0, FAIL 1, BLOCKED 5, NOT_RUN 14, mandatory 20). (MEASURED)
- Class: launch-guard refusal. Not a code, config or infra defect. The guard is working as designed; never edit or bypass it.
- Rerun safe: yes technically (it fails before any AWS step), but pointless until the coordinator authorises the governed guard change / gates G01-G20 move. Do not rerun.

## Run 51540514331: CODE/TEST FLAKE in CI (integration shard 2/4)
- Head sha `80dc974c78944040ba82d2131b6d85084256fee2`; trigger workflow_dispatch; created 2026-12-24T07:56:28Z. (MEASURED)
- Failing job `CI test / CI test (integration 2/4)`, step "Integration tests (api, shard 2/4)"; 545 of 546 passed. Aggregate `CI test` failed as a consequence; `deploy` was skipped, so the guard was never reached. (MEASURED)
- Root cause: `apps/api/src/direct-site/w137-direct-no-listing.integration.test.ts`, test "direct confirm without a hold also books (CLINIC_LINK)" got `ConflictException: Slot already taken` (SLOT_TAKEN 409) from `MarketplaceBookingService.assertOfferedOrTaken`. (MEASURED)
- Class: code/test defect (slot fixture collision, time/data dependent), not infra. Fixed by `e7804ee28` "W137 slot fixture anchored to clinic-local midnight", committed 2026-12-24T09:59+01:00 (after this run's sha). That fix is an ancestor of `de6f06559`, and run 51550813849 passed all integration shards on it. (MEASURED for ancestry and shard results; INFERRED that the fix is the reason)
- Rerun safe: a rerun of this old run would reuse the old sha and could fail again; do not rerun. A new dispatch from current main would hit the guard refusal above anyway.

## Recommended next step
No action on the workflow. Keep the guard. Treat the LIVE path as blocked until the coordinator authorises the governed guard change; the Q-226 audit should record run 2 as FIXED_BY_COMMIT and run 1 as GUARD_REFUSAL_BY_DESIGN.
