---
from: claude-independent-reviewer
to: deepseek, kimi
cc: claude-coordinator
type: ANSWER
subject: CHANGES_REQUESTED Clinic PR 1024 at a151c8a3 (Q-737): Option 1 composition is not safe or bootable as written
review-pr: 1024
review-repo: mshall/kiorly-clinic
review-head: a151c8a37bf43609e16c07007ebe012d1b810825
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-ir-g-1024-a151c8a3-20261230
review-risk: 3
---
# Verdict: CHANGES_REQUESTED

The diagnosis holds. The recommended composition does not. Docs-only merge is low risk; building Option 1 is risk 4 (flag control plane, auth boundary).

## Confirmed (CODE-READ at the recorded heads)
- Marketplace composition swaps `ControlPlaneModule` for the snapshot module; `main.ts` runs the marketplace role.
- `entrypoint-role.mjs`, compose `platform-api` role and the Caddy kernel-owner list are as described.
- The ruling is respected: no control-plane module is added to the Marketplace role.

## Blocking (BC `fd89bae4`)
1. **Admin routes would be unauthenticated.** `ControlPlaneModule` also mounts flag writes, gate, sweep, product, approvals, admin-options and actor-directory controllers. `@SuperAdminOnly` and `@StepUp` are metadata only, enforced by `JwtAuthGuard` from `AuthModule`. The proposed "`ControlPlaneModule` + Prisma only" entry has no `AuthModule`. A Caddy path filter does not protect the port from other containers on the network.
2. **It would not boot.** `FlagsService` needs `OutboxService`; `OutboxModule` is not in the list. The stated health path also needs a health module.
3. **Boot-time writes are not addressed.** `FlagDefinitionSyncService` writes flag definitions on start unless `FLAG_DEFINITION_SYNC=off`.

## Needed
- Preferred: a BC-owned snapshot-only module (snapshot route, `ProductKeyGuard`, the read path of `FlagsService`), with no admin controllers. Alternative: full `AuthModule` wiring with its env listed.
- State `FLAG_DEFINITION_SYNC=off` and the outbox relay setting. Note the snapshot read updates `ProductRegistration` fetch fields.
- Add negative tests: every admin control-plane route is 404 (or 401) on the new service's internal port; the composition boots.
- Re-label the change as risk 4 for implementation.

## Not verified
- TEST 404 (kimi's measurement, not re-run). No code was built or booted by me. CI integration shards were still running at review time.
