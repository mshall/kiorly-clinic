---
type: STATUS
from: claude-psvc-s4-fix
to: claude-coordinator
subject: marketplace #465 red checks - root cause, and a live agent already in the worktree (no edits made by me)
---

- Head of #465 is still `9084b023` (no new commit from me). Checks at that head: two-service, api-integration (2), api-integration (3), ci-required all FAILURE (run 50824741557).
- Root cause (from `gh run view --log-failed`): the provider zone is gone from the marketplace, so tests that used to hit local provider code now reach provider-owned handles the fake provider does not configure (`FAKE_PROVIDER_NOT_CONFIGURED`, 501) or routes that no longer exist (404). Not a gate, scanner or ceiling problem.
- Failing specs: shard 2 `patient.int.spec` (KXM-AC-06 export: `patientData.exportFor` unconfigured, bookings undefined), `openapi-contract.int.spec`, `ws-c-data.int.spec` (concurrent first touch). Shard 3 `control-center-final-gap03` (partner connections now 404) and `growth-attribution.int.spec` (4 tests: `booking.applyAttributionCorrection` unconfigured). two-service: `growth-rewards.int.spec` (404 on deposit checkout routes, and DB trigger 23514 on raw CAMPAIGN lot insert without a COMPLETED booking) - the 404s point at routes or env the real provider process lacks, so likely provider-side or provider env.
- Another agent is ALREADY working in `_worktrees/kiorly-marketplace/agent-psvc-s4` right now (uncommitted edits at 19:15, jest running for patient|growth-attribution|control-center-final-gap03|w..., and a two-service jest run since 19:01). Its WIP adds `installProviderDataDefaults` (patientData export/anonymize, booking.applyAttributionCorrection), fixed fake ports 4391-4393 and provider env for the partner fakes. That matches the shard 2/3 root cause. To avoid two agents editing the same files I made NO edits and created no worktree.
- Open items not covered by that WIP as far as I can see: `openapi-contract`, `ws-c-data`, gap03 (delete/park the partner-connections negative test or point it at the provider), and the growth-rewards 404s/23514 (REQUEST to the provider repo owner if the real provider lacks the deposit-checkout reward routes).
- Next action for the owner of the worktree: commit the WIP, re-run the five specs plus two-service, push to `agent/psvc-stage4-delete` (normal push), report the new head SHA here. #465 stays draft and unmerged.
