# AH-B1 — Machine-readable dependency graph (Marketplace, Provider Services, `@kiorly/platform`)

**Row:** AH-B1 · **Owner:** deepseek · **Reviewer:** claude · **Status:** BUILT (read-only analysis, docs-only)
**Machine-readable deliverable:** [`deepseek-ah-b1-dependency-graph-2026-12-23.json`](./deepseek-ah-b1-dependency-graph-2026-12-23.json) — **1,813 nodes, 2,789 edges**, layers `runtime, build, package, db, api, event, config, flag, ci, deploy`.
**Evidence:** only `READ`, `MEASURED`, `UNVERIFIED` (see JSON `meta.evidenceLabelMeaning`). No repo outside this worktree was modified; `TRACKER.md` was not edited.

## Snapshot analysed (origin/main exported read-only to `/tmp/ah-b1-snap`)

| Repo | Ref | Commit | Role |
|---|---|---|---|
| `mshall/kiorly-marketplace` | `origin/main` | `ae689c65613cd17df16231c094a931026fcb7b93` | marketplace service after #465 (provider zone removed) |
| `mshall/kiorly-provider-services` | `origin/main` | `0c70268f2bece409111c2e65d9d9a913a8b8a294` | provider service |
| `mshall/kiorly-backend-components` | `origin/main` | `4de0287241638098c18d5e157e6b5563bb1abf7e` | `@kiorly/platform` (equals `libs.lock.json` platform pin in both services) |
| `mshall/kiorly-workspace` | `origin/main` | `b72ec77f3f30a1654c6ed4627ce547d2ee409598` | compose/Caddy deploy config + reusable CI workflows |
| `mshall/kiorly-clinic` (this worktree) | `HEAD`/`origin/main` | `fece485fb60a2ef0af14c874da9a7af8bca4f294` | directive, tracker, context only |

> Local clones were on other branches/commits; only `origin/main` snapshots were read. Host runtime files (`/opt/kx/env/*.env`), live TEST state and traffic were **not** inspected (`UNVERIFIED`).

## Graph inventory

| Layer | Nodes | Edges | What the graph encodes |
|---|---:|---:|---|
| runtime | 88 | 166 | 14 compose-derived services, 16 signed HTTP ports (ops, timeouts, idempotency, retry/breaker, flags), 41 service handles (19 PROVIDER / 22 MARKETPLACE), 17 provider→marketplace bridges |
| build | 8 | 23 | 5 image definitions (platform, -marketplace, legacy -provider, independent provider-svc, seed), 2 pinned source inputs (`platform@4de0287`, `provider.ref@addcd9cb`), 1 mutable workspace-main input |
| package | 208 | 386 | 3 workspace roots, 7 workspace members, 144 npm package nodes (direct deps), 5 `@kiorly/platform` groups, 47 src dirs, 2 consumer registrations |
| db | 608 | 598 | 590 Prisma models + 11 unmanaged PLATFORM tables + 3 databases + marketplace/provider schemas + generated placement maps |
| api | 182 | 345 | gateway plan (1,923 routes), 80 provider + 1 marketplace route rules, 3 unresolved paths, 89 ownership-registry modules, OpenAPI and provider boundary artifacts |
| event | 83 | 299 | 5 mechanisms (outbox, cross-db/inbox, owner-access intent outbox, replica, durable port outbox) + 78 event types |
| config | 174 | 242 | 172 env-var nodes (provider `.env.example` 31 keys, marketplace TEST template 99 keys, compose/overrides, 32 derived `SEPARATION_PORT_*` flags, 10 flag-snapshot keys); secret-looking values not stored |
| flag | 329 | 447 | 317 static catalogue entries + 10 products + provider signed-snapshot consumer; depends-on edges |
| ci | 104 | 187 | 24 workflows, 70 jobs, 10 action nodes across marketplace (11 workflows), provider (3), workspace (9), platform (1) |
| deploy | 29 | 96 | 14 compose services, 10 Caddy routes, 3 env overrides (test/prod/pilot), 2 release mechanisms (kx-test release; OpenTofu staging/prod) |
| **Total** | **1,813** | **2,789** | |

## Key facts by layer

### Runtime (`runtime:*`)
- Compose topology: `caddy:80` (only published port) → `platform-api:4000` (role `marketplace`, image `platform:${PLATFORM_TAG}`, also the marketplace web/ops SPA bundle) and, under profile `services` only, `platform-provider:4020` (role `provider`, image `${PLATFORM_PROVIDER_TAG}`). `platform-jobs:4001` is the single scheduler (`JOBS_ENABLED=true`, profile `jobs`, host 0 only). Both `platform-api` and `platform-jobs` run the marketplace `platform` image role `marketplace`; `platform-provider` is the independent provider repo image (`provider-svc`). Other compose services: postgres (profile `localdb`), passport 4400, pharmacy-api 3100, lab-api 3200, radiology-api 4600 / radiology-web 8080 (dormant), dental-api 4700 / dental-web 8080 (dormant), orthanc 8042 (profile `pacs`), otp-guard (one-shot).
- Signed HTTP: 16 ports defined in `bc/src/service-ports/port-definitions.ts` (booking, provider-directory, patient-identity, pay, notify, owner-read/write/service-handle × PROVIDER|MARKETPLACE, 5 token ports). Auth = HMAC-SHA256 request signing (`@kiorly/contracts`), nonce replay protection, per-op timeouts 3–10 s, up to 2 retries with same key, per-port breaker (5 failures, half-open 15 s), idempotency keys required on writes.
- **TEST override** (`workspace/infra/tofu/deploy/compose/test/docker-compose.override.yml`): `KX_PROVIDER_SPLIT=on`; `platform-provider` calls marketplace `owner-read-marketplace`, `owner-write-marketplace`, `service-handle-marketplace` `REMOTE=true` (`peer http://platform-api:4000`); `platform-api` serves those three (`SERVE=true`). Base compose/pilot/prod leave remote flags off and the split off. `KIORLY_PORT_TRANSPORT` is not in the compose environment block (comes from `/opt/kx/env/platform.env`, `UNVERIFIED`).
- 17 provider bridges in `provider/docs/BRIDGE_REGISTER.json` document marketplace-owned capabilities the provider still reaches (availability, passportLaunch, trust, feedback, records, configReaders, versionedConfig, growth/attribution, availabilityDecisions, recordsRelay, opsTrust, market reads, PartnerIntakeNonce).

### Build / package (`build:*`, `package:*`)
- Images: marketplace `apps/api/Dockerfile` → `platform:<sha>` (arm64 on kx-test; amd64 for OpenTofu staging/prod) — `apps/api/Dockerfile.service` adds `SERVICE_ROLE=marketplace` (`platform:<sha>-marketplace`); provider `Dockerfile` target `run` → `platform:<sha8>-provider-svc`; seed image only for OpenTofu environments. Cross-repo build inputs: `libs.lock.json` pins `@kiorly/platform` at `4de0287` (both services) and provider `.env.example`/lock pins `@kiorly/contracts 2.0.0`, `engines 1.0.0`, `patient-identity 0.5.0`, `pay-contract 2.0.0`; marketplace commits tarballs in `vendor/`. `@kiorly/prisma-client` is generated from each service's schema.
- `@kiorly/platform` `0.1.0` is one package: entrypoints `core/pay/comms/identity`, wildcard exports `./*` and `./*.json`, `moved.json` 959 moved entries (46 dirs: 47 src directories counted, 5 groups incl. 1 ungrouped), consumers marketplace `pending-removal` / provider `enforced`.
- Direct dependency graphs only: lockfile package counts (transitive packages not enumerated): marketplace 1,266; provider 918; platform 830; workspace 6.

### Database (`db:*`)
- Marketplace `schema.prisma`: **590 models**, 0 enums, 231 migration directories. Placement (`table-database-map.json`): MARKETPLACE 300, PROVIDER 115, PLATFORM 170, ALL (replicated kernel) 5. Replicated kernel: `OutboxEvent, InboxEvent, KvState, OwnerAccessIntent, ReplicaRecord`. 11 unmanaged PLATFORM tables (`Empi*`).
- Provider `schema.prisma`: **288 models**, 4 migrations (baseline, baseline_supplement, owner_access_intent, demo_marker), generated by `scripts/derive-schema.mjs` from a marketplace schema snapshot.

### API (`api:*`)
- `service-route-map.json`: 1,923 routes → marketplaceRoutes 1,128, sharedRoutes 795, providerRoutes 0, unresolved 3 (`bookings`, `bookings/:`, `providers/:`); 80 provider rules + 1 marketplace rule; `providerRulesFrozen=true`; provider rule dirs 28. OpenAPI artifacts: marketplace 1,723 path items / 1,890 operations; provider 738 / 790.
- Ownership registry: 89 dirs (SHARED 48 / MARKETPLACE 41), 590 models mapped, 0 cross-zone bridges; classification 87 modules (SHARED 46, MARKETPLACE 41). Provider's own generated maps: 133 module roots (SHARED 41, MARKETPLACE 56, PROVIDER 36); 12 marketplace + 5 provider dependency-only roots.

### Event (`event:*`)
- 78 event types: 36 literal outbox types scanned from source, 14 internal contract events (`INTERNAL_CONTRACT_EVENTS`), 23 record-only events, 1 generic `xdb.replica.changed`, 4 durable port events (`svc.port.pay.capture|release|refund`, `svc.port.notify.send`).
- Mechanisms: transactional `OutboxService` (OutboxEvent, exponential backoff, DEAD after 8 attempts), `CrossDbEvents` (`xdb.*` over outbox → InboxEvent `consumeOnce`; delivery is **in process today**, per code comment), `OwnerAccessIntent` compensation outbox, replica `REPLICA_EVENT`, durable signed-port outbox.

### Config / flag (`config:*`, `flag:*`)
- Env/config: 172 env vars; templates provider `.env.example` (31 keys) and marketplace `apps/api/env/kx-test.env.template` (99 keys); 37 compose base env keys; TEST override 9; derived `SEPARATION_PORT_*` 32; flag-snapshot 10. Secret-looking names have `looksSecret=true` and `valueStored=false`.
- Flags: 317 static entries parsed from `bc/src/control-plane/flag-catalogue.ts` — classes: MODULE 147, LAUNCH_LOCKED 143, INTEGRATION 10, COMMERCIAL 9, AI 8; products: kiorly 93, clinic 87, dental 31, radiology 27, nurse 27, pharmacy 25, lab 13, account 6, migration-hub 5, all 3. 3 entries are template patterns (`${...}` keys). Provider consumes a signed flag snapshot into a last-known-good cache (`provider-flag-snapshot`, env `KIORLY_FLAGS_*`).

### CI / deploy (`ci:*`, `deploy:*`)
- 24 workflows / 70 jobs: marketplace 11 workflows (ci with 17 jobs: gate, secrets, api, static, changes, api-integration, two-service-prepare, two-service-shard, two-service, workspaces, mobile, security-edge, web-apps, playwright-hermetic, site-audit, ci-required; cross-browser; cutover-brand-test; deploy-kx-test-services; deploy-kx-test; deploy; drain-superseded-ci; drift; infra-plan; release; security-scan), provider 3, workspace 9, platform 1.
- Cross-repo CI coupling: provider + platform CI pin workspace actions at `88d1e5c7…`; marketplace two-service jobs check out `kiorly-provider-services` at `provider.ref` `addcd9cbf6ebf03da33d23e04b2dba11c6f2c9e7`; marketplace + provider release jobs call `kiorly-workspace/.github/workflows/kx-test-release.yml@main` (mutable main).
- Deploy: 14 compose services; Caddy routes: health, provider-split (TEST only, 72 path alternatives, no fallback → 502), platform, webhooks, passport, pharmacy, lab, radiology, dental, fallback; overrides test/prod/pilot; `kx-deploy.sh` enables profile `services` only when `release.env` has `PLATFORM_PROVIDER_TAG=`, `jobs` only on `KX_JOBS_HOST=true`, `radiology`/`dental` only with tag + `KX_PRODUCTS`, `pacs` only with `ORTHANC_TAG` + `orthanc` in `KX_PRODUCTS`. OpenTofu staging/prod stacks are separate mechanisms for the marketplace monolith.

## Findings recorded in the JSON (`summary.findings`)

| ID | Severity | Evidence | Finding (short) |
|---|---|---|---|
| F-01 | risk | MEASURED | Provider derived schema (288) drifts from marketplace's current placement map: 54 models map to MARKETPLACE and 56 PLATFORM-mapped models are absent; expected PROVIDER+PLATFORM+ALL = 290. |
| F-02 | build-break-risk | READ | `deploy-kx-test-services.yml` `build-push` still passes `SERVICE_ROLE=provider` to `Dockerfile.service`, which at `ae689c65` only accepts `marketplace`; the independent provider image is the supported path. |
| F-03 | routing-coverage | MEASURED | Caddy TEST `@provider_split` covers 72 of 80 route-map provider rules; 8 prefixes absent from the Caddyfile (`admin/fee-statements`, `admin/payments`, `admin/payouts`, `admin/reconciliation/psp`, `identity/authorize/product`, `identity/governance`, `kiorly-pay`, `pay`). Intent not verified. |
| F-04 | release-input | READ | Release jobs consume mutable `workspace@main`; marketplace CI pins provider at `addcd9cb…` which differs from provider `origin/main` `0c70268f`. |
| F-05 | runtime-coupling | READ | Provider still reaches marketplace-owned capabilities in TEST (3 REMOTE ports true + 17 bridges); provider `.env.example` also declares pay/notify/patient-identity REMOTE=true (shared platform ports). |
| F-06 | deploy-gating | READ | Provider runs only when release carries `PLATFORM_PROVIDER_TAG`; provider split is TEST-only (`KX_PROVIDER_SPLIT=on` only in test override). |
| F-07 | data-ownership-exception | READ | Provider `DATA_OWNERSHIP.json` lists 4 write exceptions to non-provider models: `AuditLog` (PLATFORM, ACCEPTED_PER_SERVICE_COPY/UNVERIFIED), `CareFamilyGrant` (PLATFORM, OPEN), `PartnerIntakeNonce` (MARKETPLACE, OPEN), `PatientProfile` (PLATFORM, OPEN). |
| F-08 | observability | UNVERIFIED | No runtime traffic/latency observed; all runtime edges are static READ evidence; `observedTraffic`/`observedLatencyMs` are null. |
| F-09 | package-modularity | READ | `@kiorly/platform` remains one package with wildcard exports, 4 entry points, 47 src dirs, cyclic logical groups (per `groups.json`). |
| F-10 | ci-coupling | READ | Cross-repo CI coupling: pinned workspace actions, marketplace checks out provider at a pin, release calls workspace reusable workflow `@main`, duplicate guard reads live marketplace main. |

## Using the JSON

- Every item has `id`, `layer`, `type`, `name`, `evidence`; edges have `id`, `layer`, `type`, `source`, `target`, `evidence` plus typed attributes and cross-layer links (e.g. `build:image:* → package:workspace:*`, `db:model:* → db:database:*`, `api:rule:* → runtime:service:platform-provider`).
- ID prefixes: `runtime:service|port|handle|bridge:*`, `build:image|source|input:*`, `package:workspace:*`, `package:npm:*`, `db:schema|database|model|artifact:*`, `api:gateway|rule|zone|module|openapi|artifact|unresolved:*`, `event:mechanism|type:*`, `config:env|template:*`, `flag:*`, `ci:workflow|job|action:*`, `deploy:compose-service|override|caddy-route|mechanism:*`.
- Example (Node):

```js
const g = require('./_docs/architecture-hardening/deepseek-ah-b1-dependency-graph-2026-12-23.json');
g.nodes.filter(n => n.layer === 'runtime' && n.type === 'signed_http_port');
g.edges.filter(e => e.type === 'calls_signed_http_port' && e.configuredInComposeTest === 'true');
```

## Limitations (also in JSON `summary.limitations`)

- Static analysis only; no live TEST/deployed config, traces, RPS, latency or retry rates (`UNVERIFIED`). Runtime failure behaviour/timeouts come from bc code and marketplace `Docs/SERVICE_SEPARATION_RUNTIME.md`; bridge list from provider `docs/BRIDGE_REGISTER.json`.
- Exclusion: Clinic, Pharmacy, Lab, Radiology, Dental, Nursing, Physiotherapy, Homecare, Telemedicine, Kiorly Pay/Passport repositories, other `@kiorly/*` internals, OpenTofu module bodies, CDN/DNS/secrets, live `/opt/kx/env/*.env`.
- Package: direct deps from manifests; transitive packages not enumerated (lockfile counts only). Flag: 317 static catalogue entries; runtime-derived `CONTRACT_FLAGS` from `@kiorly/contracts`, live control-plane state and clinic `_docs/flags/FLAG_INVENTORY.json` were not merged. Events: literal source regex scan; dynamically built types and shared-package call sites are not exhaustive. API: route map has rules + aggregate counts, not per-route rows; OpenAPI path/operation counts measured separately.
- Provider schema drift and Caddy coverage are set comparisons against the cited snapshots, not proven runtime defects.
- No tests/CI run (docs-only). Graph is deterministic from the four snapshots; generated at `2026-12-23T05:40:00+04:00`.
