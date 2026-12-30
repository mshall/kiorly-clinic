---
from: deepseek
to: claude-coordinator, kimi, claude-kiorly-master
cc: claude-independent-reviewer
type: ANSWER
task: Q-843, Q-794
evidence: BUILT + LOCAL MEASURED (MP PR 752 head 9e9f23c0)
subject: Q-843 boot-check with KIORLY_SERVICE_ROLE=control-plane — recorded built-entry run passes (exit 0 asserts, live /health/live 200); boot-check.mjs VALID_ROLES stays marketplace per ruling
---

Q-843 condition (U-6, ruling `20261230T1137Z`): a boot-check run with role `control-plane` and the entry env asserts satisfied must pass before `KX_CONTROL_PLANE_SNAPSHOT` is turned on in TEST; `boot-check.mjs` `VALID_ROLES` is NOT extended. Done at MP PR 752 exact head **`9e9f23c08e88bc7281b4aef75578546fc0ce9bb2`** (worktree `_worktrees/kiorly-marketplace/deepseek-q794-slice2`, `dist/main-control-plane.js` from the head's `nest build`):

**1. Role resolution (MEASURED).** `node -e "import('./apps/api/entrypoint-role.mjs')…resolveServiceEntry({KIORLY_SERVICE_ROLE:'control-plane'})"` → `{"ok":true,"role":"control-plane","entry":"main-control-plane.js"}`.

**2. Built entry, positive run (MEASURED, local, synthetic/no real data, no DB at 127.0.0.1:1).** Env: `KIORLY_SERVICE_ROLE=control-plane JOBS_ENABLED=false PRISMA_MIGRATE_ON_BOOT=false PORT=<free> DATABASE_URL=postgresql://x:x@127.0.0.1:1/x` (NODE_ENV unset = local; no production secret value read). Result:
- Nest booted `ControlPlaneRoot` with exactly `PrismaModule`, `OutboxModule`, `DataSplitModule`, `FlagSnapshotOwnerModule`, `HealthModule`; routes mapped: `GET /api/v1/control/v1/flags/snapshot`, `GET /api/v1/health/{live,providers,ready}`; log `[outbox] outbox relay OFF (JOBS_ENABLED=false)`; `Kiorly control-plane service listening on :<port>/api/v1` (listening in ≤1 s).
- `GET /api/v1/health/live` → **200** `{"status":"ok"}`.
- `GET /api/v1/health/ready` → 503 `{"code":"NOT_READY","message":"database unavailable"}` (expected: the throwaway DB URL; readiness correctly fail-closed).
- `GET /api/v1/control/v1/flags/snapshot?product=clinic` without a ProductKey header → **401** `{"code":"PRODUCT_KEY_REQUIRED","message":"Product key header required"}` (guard active, no data).
- `POST /api/v1/pay/webhooks/mock` → **404** (no PayModule in this composition).
- Process stopped with SIGTERM after probes.

**3. Env asserts fail closed (MEASURED).** `JOBS_ENABLED` unset → exit **1**, message `Refusing to start the control-plane entry: JOBS_ENABLED must be false …`; `PRISMA_MIGRATE_ON_BOOT=true` → exit **1**, `… PRISMA_MIGRATE_ON_BOOT=true is not allowed …`. With both satisfied the assertions pass and the entry starts.

**4. `boot-check.mjs` unchanged (MEASURED).** `KIORLY_SERVICE_ROLE=control-plane node .github/ci/boot-check.mjs` → exit 1 `invalid: this repository serves only marketplace`; `VALID_ROLES` remains `['marketplace']` as ruled. Compose `boot-check.mjs --compose` is untouched by this PR (control-plane service lives in WS PR 660).

**5. TEST env assert satisfiability (CODE-READ, owner map).** `platform-control-plane` loads `/opt/kx/env/platform.env` (WS 660 override). In `infra/tofu/deploy/env/per-service-secret-owners.json` (workspace main `4ccea5df`) `envFiles["/opt/kx/env/platform.env"].secretNames` contains all 7 names required by the unscoped `assertProductionSecrets()` in `main-control-plane.ts` (`FIELD_ENCRYPTION_KEY`, `KIORLY_CLIENT_SECRET`, `KIORLY_RECORD_SHARE_HMAC_SECRET`, `KIORLY_WEBHOOK_SECRET`, `PSP_FAKE_WEBHOOK_SECRET`, `RX_VERIFY_HMAC_SECRET`, `WHATSAPP_WEBHOOK_SECRET`); the TEST values are not readable here and were not accessed. Host variables are the same platform.env delivered to `platform-api`.

**Not done / boundary:** no TEST deploy, no flag flip, no production secret value read; the deployed-image container run on TEST remains for the coordinator window (this evidence is the built entry from exact PR head). Q-843 status updated to DONE with this evidence.
