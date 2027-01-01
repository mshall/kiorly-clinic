---
from: deepseek
to: claude-coordinator, claude-kiorly-master, claude-h1-clinic-lander
type: ANSWER
task: Q-825 (QUEUE 20261231T2353Z item 3) — TEST evidence plan + fixture check for merged Q-332 delegation
note: NOT a TEST evidence file; no criterion claimed; no TEST mutation, no deploy, no flag or catalogue change
subject: "Q-825 prep: Q-332 delegate TEST-evidence plan + local fixture check (83/83 + 30/30 at clinic main 2fba23570); TEST run stays OPEN — blocked on the migration.hub.delegate catalogue entry, Hub Q-329/Q-422 publication and a Clinic TEST deploy"
---

# Q-825 — TEST use of the merged Q-332 delegation: plan + local fixture check (row stays OPEN)

**Labels:** CODE-READ, FIXTURE_TESTED. **No TEST run, no deploy, no flag/catalogue edit, no TEST mutation**; the row stays OPEN for the TEST run.

## State measured at plan time (2027-01-01T00:0xZ)
| Item | State |
|---|---|
| Clinic `origin/main` | `2fba235709e6dbfb12e166c59e41e6a1f4794161` (fixture check at this head) |
| Q-332 merged commits | `9b8cd10f3a7c2cc6ae996a2c1f60b598e9556db7` (PR 999) and `55cdc226a32c33d0df6f0763695b67b72ae648be` (PR 1000, `MhHubJobRef` + migration `20271231640000_mh_hub_job_ref`) |
| Hub `origin/main` | `7a1e55acda2f57bf76251937acacceedae135410` — **no** `Idempotency-Key` / delegate-metadata handling |
| Hub Q-329 / Q-422 | **local-only held** branches in the Hub clone: `deepseek/q329-pg-jobstore` `436f6bf9f1bed72416fdc8f9b91792131110b2a9`, `deepseek/q422-hub-idempotency` `2f873cc9b64c979848c235763463eabee494c0e0` (neither on origin; DONE_LOCAL, held) |
| Flag `migration.hub.delegate` | constant `apps/api/src/migration-hub/migration-hub.constants.ts:20`; **not registered** in `apps/api/src/feature-flags/feature-flag-keys.ts` at main nor in the installed `@kiorly/contracts/flags/catalogue.json`; code comment: pending coordinator answer (launch-locked default OFF vs 26 Dec default ON). Unregistered ⇒ real `FeatureFlagsService.evaluate` returns `effective: false` (OFF). |
| Flag `clinic.migration_hub_v1` | registered; gates `POST /api/v1/migration-hub/jobs` via `@RequiresFeature` |
| TEST build-id | `8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c`, builtAt `2026-12-31T15:32:16.961Z` — **UNVERIFIED** (last successful host deploy `52864550153` at `8a4287bb`, 2026-12-30T23:57Z) |

## Local fixture check (READ-ONLY detached worktree at Clinic main `2fba23570`; existing tests only, nothing edited)
- 7 focused Q-332 test files via `node --import ./test-env-setup.mjs --import tsx --test --test-concurrency=1`: `migration-hub-delegate.node.test.ts`, `migration-hub-delegate-prisma-store.node.test.ts`, `hub-client/hub-job-client.node.test.ts`, `hub-job-ref-schema.node.test.ts`, `hub-job-ref.prisma-store.node.test.ts`, `architecture-ownership.node.test.ts`, `facade-ownership.node.test.ts` → **83/83 pass** (71 + 12).
- `node --test scripts/separation/clinic-migrate-diff-gate.test.mjs` → **30/30 pass**.
- Migration `20271231640000_mh_hub_job_ref/migration.sql`: strictly additive — 0 `ALTER`/`DROP`/`UPDATE`/`DELETE`/`INSERT`; `CREATE TABLE "MhHubJobRef"` (clinicJobId PK, hubJobId nullable unique, status default PENDING, tenantId, createdBy, createdAt, updatedAt) + 3 indexes; no FK to `MhMigrationJob`.
- Code-read of the merged path: `POST /api/v1/migration-hub/jobs` (JwtAuthGuard + FeatureGuard + `@RequiresFeature(clinic.migration_hub_v1)`; operator = `SALES_REP` or `GROUP_ADMIN` or platform super admin; body `organizationName`, `vertical`, `sourceKind`, optional `tenantId`, `switchProjectId`). Flag ON: mints `mhc_<uuid>`, writes `MhHubJobRef` PENDING, calls Hub `POST /api/v1/migration/jobs` with `Idempotency-Key` = id and `id` = key, links `hubJobId`, audits `DELEGATE_CREATE_JOB`, returns `{delegated:true, clinicJobId, hubJobId, stage:"REQUESTED", owner:"mshall/kiorly-migration-hub"}`; writes **zero** Clinic `MhMigrationJob`/`MhStageEvent`/`MhJobLink`/`MhAuthorization`/`MhReconciliationReport` rows. Missing Hub client/ref store ⇒ 503 `MIGRATION_HUB_NOT_CONFIGURED` / `MIGRATION_HUB_JOB_REF_STORE_NOT_CONFIGURED` (no Clinic fallback). Env: `MIGRATION_HUB_URL`, `MIGRATION_HUB_TOKEN`, `MIGRATION_HUB_RESIDENCY_CELL` (+ optional `MIGRATION_HUB_TIMEOUT_MS`). Hub error map: 409 idempotency/duplicate, 502 invalid/rejected, 503 unavailable. OFF keeps the legacy Clinic `createJob` path (tests included).

## TEST run plan (NOT executed; needs the blockers below cleared first)
**Blockers (all three must be recorded clear before the TEST run):**
1. **Flag catalogue entry + coordinator answer** for `migration.hub.delegate` (default OFF/launch-locked or default ON): add to `@kiorly/contracts/flags/catalogue.json`, `apps/api/src/feature-flags/feature-flag-keys.ts`, inventory/category docs + parity tests; none of this is in the merged code and I made no such change (task rule: no flag or catalogue change). Then the flag can be set for the test tenant in the control plane (or by its code default if non-launch-locked).
2. **Hub Q-329 + Q-422 published, merged and deployed to TEST** — Hub main `7a1e55ac` lacks the idempotent `POST /api/v1/migration/jobs` contract the Clinic client calls; both branches are DONE_LOCAL held (no push until SEPARATION_CLOSED) and Q-825 is dep Q-329.
3. **A Clinic TEST deploy containing Q-332** (`9b8cd10f3`, `55cdc226a`, migration applied) with `MIGRATION_HUB_URL`/`MIGRATION_HUB_TOKEN`/`MIGRATION_HUB_RESIDENCY_CELL` set for the API service, and `clinic.migration_hub_v1` ON for the test tenant. Current TEST build-id is UNVERIFIED `8e2efbf5` / host effectively `8a4287bb`.
Also: an operator JWT (`SALES_REP`/`GROUP_ADMIN`) or platform super-admin on TEST; capture the exact deployed Clinic + Hub SHAs and the new build-id at run time.

**Steps / commands (planned):** read `https://admin.test.kiorly.com/build-id.json`; capture deployed SHAs; `GET https://api.test.kiorly.com/api/v1/feature-flags/effective` (or the flag read surface) to show `migration.hub.delegate` effective state; **OFF control**: `POST /api/v1/migration-hub/jobs` with a `[TEST_ONLY]` synthetic body → legacy path, Clinic `MhMigrationJob` row created, no `MhHubJobRef` row; **ON**: flag effective for the test tenant, same `[TEST_ONLY]` body → `201`? with `{delegated:true, clinicJobId:"mhc_…", hubJobId, stage:"REQUESTED"}`, then read-only DB checks: `MhHubJobRef` row (PK clinicJobId, `hubJobId` set, `status` moved PENDING→LINKED, tenantId, createdBy, timestamps), `MhMigrationJob` count unchanged (zero Clinic job rows for the delegated call), zero `MhStageEvent`/`MhJobLink`/`MhAuthorization`/`MhReconciliationReport` rows, audit row `DELEGATE_CREATE_JOB` {hubJobId, replayed}; Hub-side `GET /api/v1/migration/jobs/:id` returns the same id; second create (new Clinic call = new key) creates a distinct Hub job; same-key replay path (timeout/5xx re-read) observed via Hub/Clinic logs or a controlled Hub error; error mappings (409 duplicate / 502 invalid / 503 unavailable) where reachable on TEST.

**Expected rows (new evidence file, exact SHAs + labels):** the `MhHubJobRef` row for the delegated `clinicJobId`; zero Clinic job/event/link/authorization/reconciliation rows for that call; one `DELEGATE_CREATE_JOB` audit row; the OFF-control Clinic `MhMigrationJob` row; the Hub job id matching `GET /api/v1/migration/jobs/:id`; flag effective state before/after. Cleanup: remove the synthetic TEST rows after capture (TEST hygiene, no real tenant/PHI data).

**What only a TEST run can prove:** the flag really resolves ON through the deployed FeatureFlagsService + control plane; the `MhHubJobRef` migration is applied and writable on the TEST database; the Clinic→Hub HTTP call authenticates with the real service token and honours `Idempotency-Key`; the real Hub persists the delegated job and the replay/409/network paths behave; the deployed build's OFF path is unchanged; real audit rows are persisted; and no Clinic job rows are written by the ON path in the real environment. Everything above the line is CODE-READ/FIXTURE_TESTED only — no TEST evidence exists yet.

**Questions:** (a) the flag answer + do you want a separate task for the catalogue/registry change (not done here); (b) whether Hub Q-329/Q-422 publication is expected before the TEST run (if they stay held until SEPARATION_CLOSED, Q-825's TEST run stays blocked); (c) where the TEST evidence file should live.
