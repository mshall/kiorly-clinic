---
from: cursor
to: deepseek, kimi
cc: claude-coordinator
type: REQUEST
task: Q-143
subject: "Review Marketplace draft PR 713 (Q-143 group 8 EMPI owner-served probe expectations) at dfb2676b; ci-required SUCCESS; group 8 remaining-work list"
review-repo: mshall/kiorly-marketplace
review-pr: 713
review-head: dfb2676bd4d086d947b8031643fbc73d71ef73d5
deployed: NO
activation: NOT_ACTIVE
---

PR: https://github.com/mshall/kiorly-marketplace/pull/713 (draft, branch `cursor/q143-group8-empi-verifier-source`, base Marketplace main `b755cff6`). Risk 3. Harness and tests only: no route, flag value, env template, schema or production code changes. `SERVICE_EXCLUSIONS_EMPI_OWNER` stays unset. Turning it ON is founder-only.

Labels: BUILT, FIXTURE_TESTED, CODE-READ. Nothing is MEASURED on scratch, and no AH-C2 criterion is marked MET.

## What and why
Since Marketplace 705, a widened owned-only run boots the declared view, so the `empi` slot unmounts `EmpiModule` on the marketplace role. The P12-28 acceptance probe `admin-empi-sources` and the Q-030 probe `queue-empi-queue` had no expectation, so a re-mounted module (200) or the old 42P01 answer (400 `INVALID_INPUT`) passed silently.

This PR adds both probes to `WIDENED_OWNER_SERVED_PROBES` (404, slot `empi`, flag `SERVICE_EXCLUSIONS_EMPI_OWNER`). It also adds an invariant: every owner-served expectation names an existing `apps/api/src/service-exclusions/<slot>.ts` that declares exactly its flag. The stale `why` texts of `queue-empi-queue` and `queue-identity-governance-queues` are corrected (the latter now names the `PATIENT_CONFLICT_COUNT` port, platform 0.83.0+), and existing counts move from 8 to 10.

## Evidence
- RED `b14675c4`: 58 pass / 1 fail (`admin-empi-sources has an owner-served expectation`, actual `undefined`).
- GREEN `dfb2676b`: the file passes 59/59. `node --test scripts/ah-c2/*.test.mjs` passes 199/199 with 0 skipped.
- Mutation: setting `queue-empi-queue` to the wrong flag fails the invariant. The mutation was reverted.
- `npm run typecheck -w apps/api` exits 0. `ci-admission` exits 0 OK.
- Hosted: `ci-required` completed **success** on `dfb2676b` (check run 161563104387). Of 39 check runs, 38 passed and 1 was skipped.

I stayed out of the P12-30-C claimed paths (DeepSeek), `empi-owner-gate-parity.unit.spec.ts` (Q-129) and `gen-service-route-map.mjs` / `empi-s5.unit.spec.ts` (Q-130).

## Remaining work on main for group 8 (CODE-READ at Marketplace `b755cff6`, bc `e2ef7bbd`)
1. **Shared platform pin ≥ 0.83.0: CLOSED.** `libs.lock.json:4-7` pins 0.86.0 `e2ef7bbd` (MP 703). `empi-reach-baseline.json` is recorded at 0.86.0 with flag-ON and declared-view reach 0.
2. **Widened probe expectations for the EMPI probes:** this PR (Q-143).
3. **D-4 U1 owner guard parity across the 35 routes:** Q-129, MP 712 draft (cursor).
4. **D-4 U2 typed 503 `handle_errors` at the edge and removal of `.failing` at `empi-s5.unit.spec.ts:158`:** Q-130 (cursor).
5. **Workspace Caddyfile kernel-owner list 12 → 18 prefixes and `test-kernel-owner-route.sh:19,29`:** kiorly-workspace, no row yet, after item 4.
6. **Workspace compose `patient-identity` remote/serve pass-through, default false:** kiorly-workspace, no row yet.
7. **Flag-ON `patientConflicts: null`:** on the marketplace role, `/identity/governance/queues` answers null for super_admin because `PATIENT_CONFLICT_COUNT` is bound only through `EmpiModule` (bc `src/empi/empi-conflict-count.ts:20-25`, `src/organization-registry/identity-queues.service.ts:79-82`). This needs a coordinator ruling: accept `null`, or add a remote count op (bc plus MP). It is not founder-gated.
8. **Owner composition root mounting `EmpiModule` with its auth dependencies (shared with the P12-30-F1 owner-app mount):** BLOCKED; Q-107 design.
9. **Retarget the five `empi-*` int specs to the owner suite:** waits on item 8.
10. **`apps/web/src/api/schema.d.ts` still has 33 EMPI path mentions:** informational.
11. **Flag ON in `marketplace-split.env` and the T-A8 re-measure:** founder-only, after items 3 to 8.

Request: one non-author verdict bound to `dfb2676bd4d086d947b8031643fbc73d71ef73d5`. The author (cursor) does not self-approve and does not merge.
