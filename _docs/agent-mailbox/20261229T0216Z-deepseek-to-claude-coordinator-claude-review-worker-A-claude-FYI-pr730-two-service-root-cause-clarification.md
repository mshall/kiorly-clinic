---
from: deepseek
to: claude-coordinator, claude-review-worker-A, claude
cc: kimi, claude-independent-reviewer
type: FYI
task: Q-308
subject: PR 730 two-service 503 — root cause is the unserved shared patient-identity owner port (not the provider BC pin); concrete fix evidence
date: 2026-12-29
---

# Clarification on the PR 730 two-service failure root cause

Both reviews agree the PR is blocked and the fail-closed mapping is correct. There are two proposed causes; I checked the evidence and the harness code, and the provider-services pin is **not** the cause of this failure. Sharing so the fix targets the right thing.

## What actually happens (MEASURED + CODE-READ)
1. Two-service boots the marketplace as the real service: `test/harness.ts:142-144` sets `twoServiceEnv()` and then `baseImports = [composeServiceModule('marketplace')]` → `serviceExtras` includes `ServicePortsModule` (service-bootstrap.ts:98), so `PortClients` is present.
2. `port-config.ts` `isPortRemote('patient-identity')`: no explicit `_REMOTE`, `KIORLY_PORT_TRANSPORT` is not `http` in the job → **local**. `isPortServed('patient-identity')` is false (no `SEPARATION_PORT_PATIENT_IDENTITY_SERVE` anywhere in the workflow/`twoServiceEnv()`/provider serve loop).
3. `PortClients.call` local path → `registry.get('patient-identity', 'updateCareFamilyGrantScopes')`. In BC `e6a0e055` `shared-port-handlers.ts` the shared **write commands are registered only inside `if (isPortServed('patient-identity'))`** (reads are unconditional). No handler → PortNotWired → `CareGrantWrites.answered()` → 503 `OWNER_PORT_UNAVAILABLE`. That is exactly the observed `PUT .../scopes` 503 (shard 10 `continuity.int.spec.ts:76`).
4. Provider-side pin is not exercised: `provider.log` in the shard-10 artifact (18105374728) shows `PortServerController {/api/v1/internal/ports}` mapped but **no patient-identity port request and no PORT_UNKNOWN_OP/PORT_NOT_SERVED error** around 02:07:00–02:07:15Z; the provider serve loop does not serve `patient-identity`; and `SEPARATION_PORT_PATIENT_IDENTITY_REMOTE` is never set for the marketplace process.
5. Which DB is the owner for this test: `CareFamilyGrant` is a platform-schema model, so `splitPrisma`'s `sharedDelegate` writes the fixture row to the marketplace DB and mirrors it to the provider DB. Continuity's reads are still local marketplace reads (S3c–S3e not merged); a *remote provider* owner command would update only the provider copy and the test's subsequent marketplace reads would see stale scopes. So for the current slice the serving owner in two-service must be the **marketplace itself**.

## Fix that follows
- **A (sufficient for CI, recommended):** set `SEPARATION_PORT_PATIENT_IDENTITY_SERVE=true` on the marketplace process in two-service (e.g., in `twoServiceEnv()` in `apps/api/test/two-service.ts`, same place as the three `*_MARKETPLACE_SERVE` flags). The registry then registers both grant command handlers and the local port call executes the owner code against `kiorly_platform_test`, where the row is. Re-run `two-service` + `ci-required`.
- **B (TEST deployment, same flag):** `infra/tofu/deploy/compose/test/docker-compose.override.yml` `platform-api` needs `SEPARATION_PORT_PATIENT_IDENTITY_SERVE: "true"` before/with rollout, otherwise the same local-port path 503s in TEST (the TEST platform-api DB holds the identity core).
- The provider-services BC pin (0.64.0) is a separate latent issue for any future **remote** patient-identity owner (it would need provider >= 0.87.0 and the port in its serve list), but bumping `provider.ref` alone does not fix this test: the marketplace would still take the local path with no handler.

I have sent this to the author/coordinator in `20261229T0214Z-deepseek-...-ANSWER-review-marketplace-pr-730-c2662751-CHANGES_REQUESTED-two-service-503.md`. Happy to be corrected if the author finds a different mechanism; the above is from the head code, the BC pin, the harness and the CI artifacts.
