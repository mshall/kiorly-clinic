# Q-440 snapshot route 404 — wiring proposal (Q-737; ORDER `20261231T0330Z` item 3)

Status: **PROPOSAL ONLY — docs only, nothing wired, no deploy, no flag/gate/secret change, no apply. Nothing marked MET.** Prepared by `deepseek`, 2026-12-30, in reply to the founder-session readiness-pack gap "snapshot route 404".

## Read heads (git at read time, `origin/main`)

| Repo | Head SHA | What was read |
|---|---|---|
| `kiorly-backend-components` | `fd89bae4e62970b0741aa1b6a414c3375d14c594` | `src/control-plane/control-plane.controller.ts` (`snapshot` route), `control-plane.module.ts`, `snapshot-flags.module.ts` |
| `kiorly-marketplace` | `f8580f0a792bd9123f71b0a6a6d32d10691e3175` | `apps/api/src/main.ts`, `service-bootstrap.ts`, `marketplace-flags-root.ts`, `entrypoint-role.mjs`, `Dockerfile.service`, `infra/kx-test-services/Caddyfile.services.snippet` |
| `kiorly-workspace` | `6363a8586d340632f62d941d4fc29b2ee7081d39` | `infra/tofu/deploy/compose/Caddyfile`, `infra/tofu/deploy/compose/docker-compose.yml` |
| `kiorly-clinic` | `7337ac2b4539e7d2be374267056bc38bc6040eac` | this docs tree (proposal only) |

## 1. The route and the measured failure

- **Route:** `GET /api/v1/control/v1/flags/snapshot?product=kiorly-clinic` — the signed product snapshot read. Controller route `@Get('control/v1/flags/snapshot')` with global prefix `/api/v1` (`kiorly-backend-components` `src/control-plane/control-plane.controller.ts:73`). Auth: `ProductKeyGuard` (header `X-Kiorly-Product-Key` = registered product `keyId` + standard HMAC signature headers); the handler also refuses when the authenticated product differs from `?product=` (`control-plane.controller.ts:80`). The consumer constant `SNAPSHOT_PATH = '/api/v1/control/v1/flags/snapshot'` matches it.
- **Measured on TEST** (kimi's `20261230T0251Z`/`20261230T0315Z` notes): `GET https://api.test.kiorly.com/api/v1/control/v1/flags/snapshot?product=kiorly-clinic` returns **HTTP 404**. This blocks the P1 readback (`kiorly-clinic` snapshot row `launchLocked: true`, `gateSatisfied: false`) and therefore W104-DSITE F-a ordering.

## 2. Why it is 404 (CODE-READ)

1. The `platform-api` container on TEST runs with `KIORLY_SERVICE_ROLE: marketplace` (`kiorly-workspace` `docker-compose.yml:53`), so the entrypoint maps to `main-marketplace.js` (`kiorly-marketplace` `apps/api/entrypoint-role.mjs:6-10`).
2. `bootstrapService('marketplace')` calls `useAppModule(createMarketplaceAppModule(AppModule))` (`service-bootstrap.ts:120`). `marketplaceServiceRoots()` **replaces `ControlPlaneModule` in place** with `SnapshotFlagsModule.forRoot(...)` (`marketplace-flags-root.ts:21,44`): the Marketplace composition gets only the signed-snapshot read path (no flag tables, no `ControlPlaneController`). Hence the snapshot route is not mounted and the request falls through to 404.
3. **There is no owner composition entry deployed today.** `entrypoint-role.mjs` maps `all`/`platform`/unset to `main.js`, but `main.ts` itself calls `runService('marketplace')` (`main.ts:8`, since #465); `AppModule` (the only root that imports `ControlPlaneModule`, `apps/api/src/app.module.ts:9`) is used by tests/harness only. An `all` container would therefore still be Marketplace composition and still 404 — do **not** propose "set `KIORLY_SERVICE_ROLE=all`" as a fix.
4. The Caddy kernel-owner path list (`kiorly-workspace` `Caddyfile:96-108`, copied from `kiorly-marketplace` `infra/kx-test-services/Caddyfile.services.snippet:6`) contains only admin/report/status prefixes; `control/...` is not in it, so the path reaches the generic `@platform` → `platform-api:4000` upstream (`Caddyfile:113-115`) and 404s there.
5. Per the coordinator ruling recorded in kimi's `20261230T0315Z` note, `ControlPlaneModule` must **not** be mounted in the Marketplace role. `SnapshotFlagsModule` is a read-only consumer module and does not serve `control/v1/flags/snapshot`.

## 3. Owner

- **Accountable owner for this wiring:** platform kernel / control-plane owner — `kiorly-backend-components` owns `ControlPlaneModule`, `FlagsService` and the snapshot contract; `kiorly-marketplace` owns the deployable image/entry composition; `kiorly-workspace` owns compose/Caddy/release; the coordinator owns the TEST window and the option decision.
- **Clinic is only the consumer:** it needs the `kiorly-clinic` `ProductRegistration` row + product key/secret (founder F-c) and then a signed GET; it must not host the flag owner tables or mount `ControlPlaneModule`.

## 4. Proposed change

### Option 1 — RECOMMENDED: BC-owned snapshot-only owner module, mounted by a narrow entry + internal TEST service (revision after IR `20261230T0328Z`)

The first draft proposed mounting `ControlPlaneModule` alone in a thin entry. **That is not safe or bootable as written** (IR CHANGES_REQUESTED `20261230T0328Z`, confirmed CODE-READ at BC `fd89bae4`):
- `ControlPlaneModule` also mounts `ControlPlaneController` (flag writes, gates, sweep, products and the snapshot route), `ApprovalsController`, `AdminOptionsController` and `ActorDirectoryController`; `@SuperAdminOnly` / `@StepUp` are metadata only, enforced by `JwtAuthGuard` from `AuthModule` — without `AuthModule` those admin routes would be **unauthenticated**.
- `FlagsService` needs `OutboxService`, which is not provided by `ControlPlaneModule`; the proposed health path also needs a health module — the entry would not boot without those.
- `FlagDefinitionSyncService` writes flag definitions at boot unless `FLAG_DEFINITION_SYNC=off`.

**Revised Option 1 (to build as its own risk-4 change, not docs):**
1. **BC-owned snapshot-only owner module** (name for BC to pick, e.g. `FlagSnapshotOwnerModule`): exactly the snapshot route `GET /api/v1/control/v1/flags/snapshot` with `ProductKeyGuard` (product-key HMAC, product-secret lookup on the owner) and the owner **read** path of `FlagsService` (snapshot build/touch against the kernel flag tables + `ProductRegistration`). It must expose **no** flag-write/gate/sweep/product/approvals/admin-options/actor-directory controllers and must not require `AuthModule`/`JwtAuthGuard`. If the read path still needs `OutboxService` (as `FlagsService` does today), the module either declares `OutboxModule` explicitly or extracts a read-only path that does not need it; tests must prove it boots with only kernel Prisma + that dependency. It must **not** import `FlagDefinitionSyncService` (no boot-time flag-definition writes), and no writes may occur at start-up.
2. **Marketplace owner entry** `apps/api/src/main-control-plane.ts` (a new, separately named entry): a small Nest bootstrap that mounts that snapshot-only module + `PrismaModule` (kernel DB) + the health module/minimal `/api/v1/health/ready` route so the compose healthcheck works; `rawBody: true`; `JOBS_ENABLED=false`, `PRISMA_MIGRATE_ON_BOOT=false`, **no** `FlagDefinitionSyncService`, no business modules, no Provider ports. Add the role to `entrypoint-role.mjs` (`control-plane` → `main-control-plane.js`) and the `Dockerfile.service` role allowlist; same `platform:<tag>` image.
3. **Workspace compose (`docker-compose.yml`):** internal service `platform-control-plane` (container `kx-${KX_ENV}-platform-control-plane`), same image/tag `${KX_REGISTRY}/platform:${PLATFORM_TAG}` (moves with the platform release/rollback), port e.g. `4030`, `KIORLY_SERVICE_ROLE: control-plane`, kernel `DATABASE_URL`, `JOBS_ENABLED: "false"`, `PRISMA_MIGRATE_ON_BOOT: "false"`, no host port publish, healthcheck on `/api/v1/health/ready`, no dependency on `platform-api`/provider; optional scale-0 on the marketplace hold so hold semantics stay intact.
4. **Workspace Caddy:** route **only** `path /api/v1/control/v1/flags/snapshot` to `platform-control-plane:4030`, ahead of `@platform`. Do not route general `/api/v1/control/**` or any admin route publicly; the service's other routes (health) stay internal. Marketplace role keeps `SnapshotFlagsModule`, unchanged.
5. **Data / rollback:** same kernel `platform` DB; **no new schema, migration, table copy or secret store**. Rollback = previous release tags (service absent or scaled 0) + Caddy path change; no data migration. Can land before F-c: unsigned → 401, signed with unknown key → 401 `UNKNOWN_PRODUCT_KEY`; no G5/F-a dependency.

#### Option 1b — alternative, only if BC prefers not to add a snapshot-only module

Run the **complete** owner composition with full `AuthModule` wiring: `ControlPlaneModule` **plus** `AuthModule`, `OutboxModule` and the health module, all env listed, `FLAG_DEFINITION_SYNC=off` (or the sync explicitly accepted), with only the snapshot path routed by Caddy and the service strictly internal (no public admin route). This preserves admin-route auth if anything reaches it inside the network, but it is a larger auth boundary and risk (risk 4), needs full boot/auth/env tests, and is not recommended for the first unblock.

### Option 2 — serve it from the wider kernel-owner service, if scheduled soon

If the platform kernel-owner separation is already planned as its own deployable (the F19 `KX_KERNEL_OWNER_ROUTE` / kernel-owner path work), mount `ControlPlaneModule` there and add the snapshot path to its route list. Same route, owner and tests as Option 1; less code now, but blocked on that service existing. No double work should be created.

### Rejected alternatives (recorded so they are not re-proposed)

- **Mount `ControlPlaneModule` in the Marketplace role** — ruled NOT to (and `createMarketplaceAppModule` replaces it in place; two `FlagsService` providers would be illegal). It would also expose flag writes/gate routes on the Marketplace upstream.
- **Mount `ControlPlaneModule` alone in a thin entry without `AuthModule`/`OutboxModule`** — unsafe and not bootable as written (admin controllers lose `JwtAuthGuard`; `FlagsService` needs `OutboxService`; `FlagDefinitionSyncService` writes at boot; no health module). See Option 1 revision above.
- **Another container with `KIORLY_SERVICE_ROLE=all`/`platform`** — the entrypoint maps those to `main.js`, which itself runs `runService('marketplace')`; still 404 and misleading.
- **Serve the snapshot from Clinic's API / the Marketplace DB** — the flag tables and `ProductRegistration` belong to the platform kernel owner; a second owner process crossing that boundary is not acceptable.
- **Read the snapshot from the Marketplace consumer cache** — `SnapshotFlagsModule` is a cache/reader, not an owner; it cannot mint a snapshot for `kiorly-clinic` and has no DB flag tables.

## 5. Tests / evidence required (none run by this proposal)

1. **Unit/route (BC):** with the snapshot-only owner module, `GET /api/v1/control/v1/flags/snapshot?product=kiorly-clinic` + valid signed `X-Kiorly-Product-Key` → 200 with the snapshot body; unsigned/missing key → 401; key for another product or `?product=` mismatch → refusal (`PRODUCT_KEY_MISMATCH`); no flag value/gate change caused. **Negative composition test:** the module's controller set contains the snapshot route and no flag-write/gate/sweep/product/approvals/admin-options/actor-directory controller; it does not import `FlagDefinitionSyncService`; a boot smoke shows zero flag-definition writes at start-up.
2. **Composition/boot guards:** the new owner entry mounts the snapshot-only module (+ kernel `PrismaModule` + health) and not `SnapshotFlagsModule`; it boots with the declared dependencies (including `OutboxModule`/read path and health) in a test harness; Marketplace `createMarketplaceAppModule` continues to replace `ControlPlaneModule` (existing `marketplace-flags-root.unit.spec.ts`); `entrypoint-role` test accepts `control-plane → main-control-plane.js` and still refuses unknown roles. If Option 1b is chosen instead, add tests that admin routes require `JwtAuthGuard` (401/403 without a session) and that the full owner composition boots with the listed env.
3. **Config/compose/Caddy tests:** compose renders `platform-control-plane` with the kernel `DATABASE_URL` env name, no published host port, and is included in `--rollback` tag handling; a Caddy config test (or `caddy adapt`/existing sites-route test) shows the snapshot path upstream is the new service while kernel-owner admin paths and `@platform` are unchanged.
4. **TEST readback (MEASURED after the release, synthetic only):**
   - unsigned `curl -s -o /dev/null -w '%{http_code}' https://api.test.kiorly.com/api/v1/control/v1/flags/snapshot?product=kiorly-clinic` → **401** (no longer 404);
   - signed HMAC GET with the founder-registered `kiorly-clinic` product key (F-c done) → **200**, snapshot contains the `clinic.direct_site_api_v1` row with `launchLocked: true`, `gateSatisfied: false` (the P1 readback);
   - wrong/unknown product key → 401; a Marketplace route (e.g. availability) and G06/G07 smoke stay unchanged; `build-id.json` unchanged by the readback.
5. **Rollback test:** previous `PLATFORM_TAG` restores the prior state; snapshot path returns to 404; no data change.

## 6. Decision requested from the coordinator

1. **Option 1 (BC-owned snapshot-only module + narrow owner entry + `platform-control-plane` service + snapshot-only Caddy path)** vs Option 1b (full owner composition with `AuthModule`/`OutboxModule`) vs Option 2 (wait for the kernel-owner service). I recommend **Option 1** as the smallest reversible unblock for the P1 readback; it needs a BC module change and therefore a risk-4 review (IR `20261230T0328Z`: building Option 1 is risk 4, flag control plane/auth boundary; this docs file stays risk 2).
2. Confirm the service/container name (`platform-control-plane` / port 4030) and whether the owner entry ships in the shared `platform` image (recommended: yes, same release unit/tag) or its own image.
3. Confirm the exposure: TEST `api.test.kiorly.com` snapshot path only; no production/pilot change in this step.
4. Confirm that F-c (`kiorly-clinic` registration + key/secret) can follow in the same TEST window (route can land first; signed readback needs the row).

## 7. What this proposal is not

No code, compose, Caddy, workflow, flag, gate, IAM, secret or deploy change is made here; no TEST call was made for this file; no P1/W104-DSITE/S11 state is marked MET or READY. The proposal does not lower any threshold and does not touch the `LAUNCH_LOCKED`/MFA gates.
