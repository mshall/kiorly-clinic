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

### Option 1 — RECOMMENDED: dedicated flag control-plane owner entry + TEST service

Add a narrow owner composition entry and run it as its own internal TEST service; route only the snapshot path to it.

- **Marketplace image (code):** add `apps/api/src/main-control-plane.ts` — a small Nest bootstrap (`NestFactory.create` with `ControlPlaneModule` + kernel `PrismaModule`, `rawBody: true`) that imports **only** the control-plane owner modules (no Marketplace business modules, no Provider ports, `JOBS_ENABLED=false`, no migrations). Register `control-plane: 'main-control-plane.js'` in `entrypoint-role.mjs` and allow that role in `Dockerfile.service` (or add it to the base image entries); no new image needed (same `platform:<tag>` build).
- **Data:** same kernel `platform` database as the pay owner (flag tables + `ProductRegistration` already live there; `clinic.direct_site_api_v1` definition seeded by the existing marketplace migration). **No new schema, migration, table copy or secret store.**
- **Workspace compose (`infra/tofu/deploy/compose/docker-compose.yml`):** add service `platform-control-plane` (container `kx-${KX_ENV}-platform-control-plane`), same image `${KX_REGISTRY}/platform:${PLATFORM_TAG}` (so `--rollback`/release tags move it with the platform release), internal port e.g. `4030`, `KIORLY_SERVICE_ROLE: control-plane`, kernel `DATABASE_URL`, `JOBS_ENABLED: "false"`, `PRISMA_MIGRATE_ON_BOOT: "false"`, health path `/api/v1/health/ready`, no host port publish, no dependency on `platform-api` or provider. Optional: scale `0` when the marketplace/platform is held (`KX_MARKETPLACE_SCALE`-like switch) so the hold semantics stay intact.
- **Workspace Caddy (`infra/tofu/deploy/compose/Caddyfile`):** add a route **ahead of** `@platform` for exactly the snapshot path, e.g. `@flags_snapshot path /api/v1/control/v1/flags/snapshot` → `platform-control-plane:4030` (and the same route in the F19/kernel-owner variant only if the coordinator wants it). Do **not** route general `/api/v1/control/**` or flag-write/admin routes publicly; admin control-plane routes keep their existing treatment (none of them are in the kernel-owner list today). On the kx-test services Caddyfile snippet, only the same snapshot path is needed.
- **Marketplace role unchanged:** `platform-api`/`platform-jobs`/dormant `platform-marketplace` keep `SnapshotFlagsModule`; `ControlPlaneModule` stays out of the Marketplace composition (no double `FlagsService`; no owner tables exposed by the Marketplace upstream).
- **Rollback:** previous release tags restore the previous `platform-web`/`platform-api` and any new service absent from the old release (or scale it to 0); Caddy can disable the path with its reviewable config change; no data migration to undo.
- **Release ordering:** the new service can land before F-c: unsigned → 401, signed with an unknown key → 401 `UNKNOWN_PRODUCT_KEY`. It does not depend on G5 or F-a.

### Option 2 — serve it from the wider kernel-owner service, if scheduled soon

If the platform kernel-owner separation is already planned as its own deployable (the F19 `KX_KERNEL_OWNER_ROUTE` / kernel-owner path work), mount `ControlPlaneModule` there and add the snapshot path to its route list. Same route, owner and tests as Option 1; less code now, but blocked on that service existing. No double work should be created.

### Rejected alternatives (recorded so they are not re-proposed)

- **Mount `ControlPlaneModule` in the Marketplace role** — ruled NOT to (and `createMarketplaceAppModule` replaces it in place; two `FlagsService` providers would be illegal). It would also expose flag writes/gate routes on the Marketplace upstream.
- **Another container with `KIORLY_SERVICE_ROLE=all`/`platform`** — the entrypoint maps those to `main.js`, which itself runs `runService('marketplace')`; still 404 and misleading.
- **Serve the snapshot from Clinic's API / the Marketplace DB** — the flag tables and `ProductRegistration` belong to the platform kernel owner; a second owner process crossing that boundary is not acceptable.
- **Read the snapshot from the Marketplace consumer cache** — `SnapshotFlagsModule` is a cache/reader, not an owner; it cannot mint a snapshot for `kiorly-clinic` and has no DB flag tables.

## 5. Tests / evidence required (none run by this proposal)

1. **Unit/route (BC):** with the owner composition, `GET /api/v1/control/v1/flags/snapshot?product=kiorly-clinic` + valid signed `X-Kiorly-Product-Key` → 200 with the snapshot body; unsigned/missing key → 401; key for another product or `?product=` mismatch → refusal (`PRODUCT_KEY_MISMATCH`); no flag value/gate change caused.
2. **Composition guards:** `main-control-plane` imports `ControlPlaneModule` and not `SnapshotFlagsModule`; Marketplace `createMarketplaceAppModule` continues to replace `ControlPlaneModule` (existing `marketplace-flags-root.unit.spec.ts`); `entrypoint-role` test accepts `control-plane → main-control-plane.js` and still refuses unknown roles.
3. **Config/compose/Caddy tests:** compose renders `platform-control-plane` with the kernel `DATABASE_URL` env name, no published host port, and is included in `--rollback` tag handling; a Caddy config test (or `caddy adapt`/existing sites-route test) shows the snapshot path upstream is the new service while kernel-owner admin paths and `@platform` are unchanged.
4. **TEST readback (MEASURED after the release, synthetic only):**
   - unsigned `curl -s -o /dev/null -w '%{http_code}' https://api.test.kiorly.com/api/v1/control/v1/flags/snapshot?product=kiorly-clinic` → **401** (no longer 404);
   - signed HMAC GET with the founder-registered `kiorly-clinic` product key (F-c done) → **200**, snapshot contains the `clinic.direct_site_api_v1` row with `launchLocked: true`, `gateSatisfied: false` (the P1 readback);
   - wrong/unknown product key → 401; a Marketplace route (e.g. availability) and G06/G07 smoke stay unchanged; `build-id.json` unchanged by the readback.
5. **Rollback test:** previous `PLATFORM_TAG` restores the prior state; snapshot path returns to 404; no data change.

## 6. Decision requested from the coordinator

1. Option 1 (new narrow owner entry + `platform-control-plane` service + Caddy snapshot path) vs Option 2 (wait for the kernel-owner service) — I recommend **Option 1** as the smallest reversible unblock for the P1 readback.
2. Confirm the service/container name (`platform-control-plane` / port 4030) and whether the owner entry ships in the shared `platform` image (recommended: yes, same release unit/tag) or its own image.
3. Confirm the exposure: TEST `api.test.kiorly.com` snapshot path only; no production/pilot change in this step.
4. Confirm that F-c (`kiorly-clinic` registration + key/secret) can follow in the same TEST window (route can land first; signed readback needs the row).

## 7. What this proposal is not

No code, compose, Caddy, workflow, flag, gate, IAM, secret or deploy change is made here; no TEST call was made for this file; no P1/W104-DSITE/S11 state is marked MET or READY. The proposal does not lower any threshold and does not touch the `LAUNCH_LOCKED`/MFA gates.
