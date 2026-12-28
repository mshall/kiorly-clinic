# Q-134 Pay remote re-probe of probe groups 4 and 5 (`PayWebhookInbox`, `PspSetting`, `MarketplaceCommissionRule`)

- **Queue row:** Q-134 (cursor claim, coordinator ORDER `20261228T0935Z` item 3), per the defect register ORDER `20261228T0110Z` groups 4 and 5.
- **Base:** kiorly-marketplace `origin/main` `483f259850260da1b70b009c24bf36458e4c5fba` (detached worktree, no code change, working tree clean after the runs); `libs.lock.json` platform pin `e2ef7bbd47a84cef9762b240bf61bb89b971d598` (`0.86.0`, includes the `0.85.0` pay-admin-owner port from backend-components PR 241).
- **Labels:** MEASURED-SCRATCH (harness runs on a scratch Postgres), CODE-READ (source lines named), FIXTURE_TESTED (harness unit tests).
- **Result: DONE-PARTIAL.** The harness has exactly one remote-owner mode, `--pay-owner-remote` (`PAY_OWNER_PORT_REMOTE`, the PaymentIntent `PayOwnerPort`). Running it changes **0** of the 4 group 4/5 probes and **0** of their relation occurrences. The owner ops that do cover these 4 routes (`pay-admin-owner`, flag `SEPARATION_PORT_PAY_ADMIN_OWNER_REMOTE`) ship in the pinned platform, but (a) the harness has no mode that can pass that flag to the app (allow-list child environment) and (b) the Marketplace business role does not register the `pay-admin-owner` client. A re-probe "with remote owner ops" for these models is therefore not possible on `main` without code changes. The gaps are filed as Q-334 to Q-338. Nothing was invented: no harness mode, flag or stub was added.
- **Money MOCK, no flag set:** no flag value was written to any shared config; only the process environment of the scratch run carried `PAY_OWNER_PORT_REMOTE` (via the harness opt-in) and a closed loopback `SEPARATION_PEER_SHARED_URL`. No TEST or LIVE host, no AWS, synthetic data only.

## Method and controls

| Control | Result | Label |
|---|---|---|
| Worktree | `_worktrees/kiorly-marketplace/cursor-q134`, detached at `483f2598`; removed after the task (non-force) | CODE-READ |
| Install and build | `npm ci` exit 0; `node scripts/bootstrap.mjs` and `--prisma-client` exit 0 (platform built from `e2ef7bbd47`); `bootstrap.mjs --check` exit 0; `npm run build -w apps/api` (`prisma7 generate && nest build`) exit 0 | MEASURED-SCRATCH |
| Harness unit tests | `node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs` 57/57 pass, exit 0 | FIXTURE_TESTED |
| Scratch database | harness-started `postgres:18` (`--rm`, `--pull never`, loopback only), owned-only schema from `prisma/split/marketplace/schema.prisma`: 314 tables, 0 owned missing, 0 extra | MEASURED-SCRATCH |
| Docker order `20261228T0930Z` | the harness `docker run` has `--rm` but its own label (`kiorly.scratch=w655-boot-owned-only`) and its cleanup is a bare `docker rm -f` (`scripts/ah-c2/boot-on-owned-only-db.mjs:571,584`). Without editing the harness, a session `docker` shim earlier on `PATH` (outside every repo) added `--label kiorly.owner=cursor --label kiorly.purpose=ci-scratch --label kiorly.created=<epoch>` and `--tmpfs /var/lib/postgresql` (the `postgres:18` image `VOLUME` is `/var/lib/postgresql`, not `/var/lib/postgresql/data`), and turned `rm -f` into `rm -fv`. 4 containers (1 shim self-test, 3 harness runs) created and removed; `docker ps -a --filter label=kiorly.owner=cursor` empty; dangling volumes 42 before and 42 after; docker volumes created by me 0 | MEASURED-SCRATCH |
| Control run | `node scripts/ah-c2/boot-on-owned-only-db.mjs --widened --out <control>` (same mode as wave 18 / Q-136); caller `PAY_OWNER_PORT_REMOTE`, `SEPARATION_PEER_SHARED_URL`, `SEPARATION_PORT_PAY_ADMIN_OWNER_REMOTE` unset; health/live 200 in 1531 ms; exit 1 | MEASURED-SCRATCH |
| Remote run | `--widened --pay-owner-remote --out <remote>` with caller `PAY_OWNER_PORT_REMOTE=false` (child override test) and `SEPARATION_PEER_SHARED_URL=http://127.0.0.1:<closed port>` (socket connect answered `ECONNREFUSED` before the run); report `widened.payOwnerRemote=true`; health/live 200 in 2544 ms; exit 1 | MEASURED-SCRATCH |
| Remote attempt 1 (setup artefact, not a result) | the app failed to bind its harness-chosen port (`listen EADDRINUSE`, host load about 12): 0 probes sent. Kept with its sha256 and re-run once | MEASURED-SCRATCH |

Exit 1 in both runs means the overall T-A8 criterion is not met because other groups still fail; it is not a group 4/5 regression.

## Measured summary (control and remote are identical)

| Counter | Control | Remote (`--pay-owner-remote`) |
|---|---|---|
| Widened probes sent | 47 of 47, families 4/4 | 47 of 47, families 4/4 |
| status2xx / 4xx / 5xx | 11 / 21 / **13** | 11 / 21 / **13** |
| degradedOk | 2 (`worker-seo-automation-run`, `admin-kiorly-markets`) | 2 (same) |
| Expectation failures / no answer | 0 / 0 | 0 / 0 |
| Baseline 19 routes with 5xx | 0 | 0 |
| Missing relations (floor) | **26** | **26** |
| Per-probe status differences | n/a | **0** |
| Per-relation occurrence differences | n/a | 2, both outside groups 4/5 and timing-dependent: `IdentityDuplicateCandidate` 6 -> 5, `RegistryPractitioner` 2 -> 3 |

These counts equal DeepSeek's wave 18 runs on `b755cff6` (47 / 13 / 2 / 0 / 26). The headline matches Kimi's item-3 finding on `7d37e0f9` (remote Pay owner mode changes nothing for groups 4/5); Kimi measured 45/14/20 there because the probe catalogue was older.

## Per group: probe results and remaining platform reach

Anchors: Marketplace paths at `483f2598`; platform paths are `src/...` of backend-components at the pin `e2ef7bbd` (read from the bootstrapped `vendor/kiorly-platform/src`). Relation attribution per probe is CODE-READ from the runtime file hints (the app log has no request id). The response for all four probes in both runs is `500 {"code":"INTERNAL_ERROR","message":"Unexpected error"}`, rung `ops_admin`, attempts `[500]`.

### Group 4 (Pay admin): `PayWebhookInbox`, `PspSetting`

| Model | Route / probe | Result (control / remote, ms) | Remaining platform reach (anchor) | Label | Defect |
|---|---|---|---|---|---|
| `PayWebhookInbox` | `POST /api/v1/admin/payments/webhook-inbox/drain` / `worker-pay-webhook-inbox-drain` (`boot-on-owned-only-db.mjs:123`) | 500 / 500 (10 / 16) | local branch of `PayWebhookInboxService.drain`: `updateMany` + `findMany` at `src/pay/pay-webhook-inbox.service.ts:99-100` (runtime hint `dist/pay/pay-webhook-inbox.service.js:117`); taken because `payAdminOwnerRemoteMode` (`src/common/ports/pay-admin-owner-port.ts:59-63`) is false | MEASURED-SCRATCH + CODE-READ | Q-334, Q-335, Q-336 |
| `PayWebhookInbox` | `GET /api/v1/admin/payments/webhook-inbox` / `queue-pay-webhook-inbox-list` (`:127`) | 500 / 500 (18 / 18) | `listLocal` `findMany` at `src/pay/pay-webhook-inbox.service.ts:140` (hint `.js:172`) | MEASURED-SCRATCH + CODE-READ | Q-334, Q-335, Q-336 |
| `PspSetting` | `GET /api/v1/admin/payments/settings` / `admin-payments-settings` (`scripts/ah-c2/probe-set.json:497`) | 500 / 500 (19 / 16) | `view` -> `all` -> `rows()` `findMany` at `src/pay/psp-config.service.ts:31` (hint `dist/pay/psp-config.service.js:39`) | MEASURED-SCRATCH + CODE-READ | Q-334, Q-335, Q-336 |
| `PayWebhookInbox` | not probed: `POST webhook-inbox/:id/replay` (`src/pay/pay-ops.controller.ts:113`) | not measured | `replay` `findUnique`/`update` + `AuditLog` create, `src/pay/pay-webhook-inbox.service.ts:114-124`; not in the 4 pay-admin ops | CODE-READ | Q-337, Q-338 |
| `PayWebhookInbox` | not probed: `GET metrics`, `GET metrics.prom` (`pay-ops.controller.ts:130-131`) | not measured | `counts()` `groupBy`, `pay-webhook-inbox.service.ts:144-145`, via `src/pay/pay-metrics.service.ts:18` | CODE-READ | Q-337, Q-338 |
| `PayWebhookInbox` | not probed: PSP webhook ingress when `KX_PAY_WEBHOOK_INBOX=true` | not measured | `accept` `create` + `processRow`, `pay-webhook-inbox.service.ts:56-60,71-85`, called from `src/pay/pay.service.ts:320` | CODE-READ | Q-338 |
| `PspSetting` | not probed: `PUT settings/:psp` (`pay-ops.controller.ts:58-59`) | not measured | `update` `findUnique`/`findMany`/upsert in `$transaction`, `psp-config.service.ts:97-107` | CODE-READ | Q-337, Q-338 |
| `PspSetting` | not probed: `GET connection-check` (`pay-ops.controller.ts:50`) | not measured | `src/pay/pay-connection.service.ts:111` -> `all('EG')` -> `rows()` | CODE-READ | Q-337, Q-338 |
| `PspSetting` | not probed: money paths and jobs | not measured | `rows()` via `pay.service.ts:144,157,372`, `pay-unified.service.ts:167`, `pay-reconcile.service.ts:37,70,151`, `commissions/commission-config.service.ts:81`; covered at the owner only where `PayOwnerPort` routes the call (11 PaymentIntent methods), otherwise local (UNVERIFIED for reconcile and commission config) | CODE-READ | Q-338 |

### Group 5 (Commissions admin): `MarketplaceCommissionRule`

| Model | Route / probe | Result (control / remote, ms) | Remaining platform reach (anchor) | Label | Defect |
|---|---|---|---|---|---|
| `MarketplaceCommissionRule` | `GET /api/v1/admin/commissions/marketplace` / `admin-commissions-marketplace` (`probe-set.json:488`) | 500 / 500 (16 / 17) | `list` local `findMany`, `src/commissions/marketplace-commission.service.ts:67` (hint `dist/commissions/marketplace-commission.service.js:61`). At this pin `list` reads no `PspSetting` (the register's `marketplace-commission:46` attribution is not on this path); `PspSetting` occurrences carry only the `psp-config` hint | MEASURED-SCRATCH + CODE-READ | Q-334, Q-335, Q-336 |
| `MarketplaceCommissionRule` | not probed: `POST drafts`, `:id/submit`, `:id/decide` (`@StepUp`), `:id/withdraw`, `preview` (`src/commissions/marketplace-commission.controller.ts:63-85`) | not measured | `upsertDraft` `:154-183`, `submit` `:209-219`, `decide` `:223-230`, `withdraw` `:261-272`, `preview` `:293` (plus `AuditLog` writes) | CODE-READ | Q-337, Q-338 |
| `MarketplaceCommissionRule` | not probed: seed job | not measured | `src/commissions/marketplace-commission-seed.ts:28,37`, called by Marketplace `apps/api/prisma/seed.ts:11,64` when `MARKETPLACE_COMMISSION_SEED` is on | CODE-READ | Q-338 |

**Remaining platform reach on `483f2598`:** 4 probed routes still read 3 non-owned PLATFORM relations (8 occurrences: `PayWebhookInbox` 4, `PspSetting` 2, `MarketplaceCommissionRule` 2) in both modes (MEASURED-SCRATCH), plus 15 unprobed entry points (CODE-READ): 9 in group 4 (replay, metrics, ingress, `PUT settings`, connection-check, and the money-path row counted as 4: `pay.service`, `pay-unified`, `pay-reconcile`, `commission-config`) and 6 in group 5 (drafts, submit, decide, withdraw, preview, seed).

## Why remote mode reaches 0 of the 4 routes (CODE-READ)

1. **Wrong port for these routes.** `--pay-owner-remote` sets `PAY_OWNER_PORT_REMOTE=true` (`scripts/ah-c2/boot-on-owned-only-db.mjs:701-702`), which routes only the PaymentIntent methods of `PayOwnerPort`. The 4 routes call `PayWebhookInboxService`, `PspConfigService` and `MarketplaceCommissionService` directly.
2. **The right owner ops exist but cannot be switched on in the harness.** Platform `0.85.0`+ adds the `pay-admin-owner` seams (`payWebhookInboxList`, `payWebhookInboxDrain`, `pspSettingsView`, `marketplaceCommissionRules`) behind `SEPARATION_PORT_PAY_ADMIN_OWNER_REMOTE` (`src/common/ports/pay-admin-owner-port.ts:59-63`). The harness child environment is an allow-list (`boot-on-owned-only-db.mjs:704`): only `--pay-owner-remote` adds variables, and it never adds `SEPARATION_PORT_PAY_ADMIN_OWNER_REMOTE`. `WIDENED_DEGRADED_OK_PROBES` (`:183`) has no entry for the 4 probes, so even a typed 503 would count as a 5xx today.
3. **The Marketplace role binds no pay-admin client.** `serviceExtras` (`apps/api/src/service-bootstrap.ts:96-98`) registers `PayOwnerPortModule` but not `PayAdminOwnerClientModule` (exported at `src/pay-admin-owner-port/pay-admin-owner-port-public.ts:12`); `apps/api/src` has 0 runtime references to it. With the flag on, each seam has an `@Optional()` client (`pay-webhook-inbox.service.ts:39`, `psp-config.service.ts:26`, `marketplace-commission.service.ts:56`) and would answer the "client absent" typed 503 (`pay-webhook-inbox.service.ts:106,132`, `psp-config.service.ts:89`, `marketplace-commission.service.ts:107`) without ever calling an owner. That is fail-closed, but it is not a remote owner call.
4. **No serving owner composition found.** `PayAdminOwnerPortModule` / `SEPARATION_PORT_PAY_ADMIN_OWNER_SERVE` appear in 0 non-doc files of Marketplace `483f2598` and Clinic `aee4a18a0`. Which process hosts the owner side is still UNVERIFIED (Clinic `AH_C2_GROUP_4_5_OWNER_OP_BUILD_PLAN_2026-12-28.md` section 2.4, step 6).
5. Both `PayModule` and `CommissionsModule` stay mounted on the Marketplace business role (`apps/api/src/app.module.ts:60,76,115`); no service-exclusion slot covers them (`apps/api/src/service-exclusions/` has no pay or commissions slot).

## Defects filed (OPEN rows in `_docs/agent-queue/WORK_QUEUE.md`, Marketplace separation section)

| ID | Repo, risk | Defect | Acceptance (short) |
|---|---|---|---|
| Q-334 | kiorly-marketplace, 4 | Marketplace role registers no `PayAdminOwnerClientModule` (plan PR B, T-31 to T-34) | draft PR red-first; default env byte-identical; REMOTE refuses to boot without peer URL and secret; review requested |
| Q-335 | kiorly-marketplace, 3 | harness has no `--pay-admin-owner-remote` opt-in and no typed degraded-ok expectation for the 4 probes (plan PR C, T-36 to T-38) | draft PR, unit tests red-first, default child env unchanged, no expectation weakened; file owner DeepSeek reviews |
| Q-336 | kiorly-marketplace, 3 | re-probe groups 4/5 with pay-admin-owner remote once Q-334 and Q-335 merge | MEASURED-SCRATCH: 5xx 13 -> 9, degradedOk 2 -> 6, missing relations 26 -> 23 (targets, not results) |
| Q-337 | kiorly-marketplace, 3 | the group 4/5 residual admin routes (replay, metrics, `PUT settings`, connection-check, commission writes and preview) are in no probe catalogue | widened probes added so their reach is MEASURED, not assumed |
| Q-338 | kiorly-backend-components + kiorly-marketplace, 4 | residual reach outside the 4 ops (ingress, money-path `rows()`, reconcile, commission config, seed, commission writes) and no serving owner composition for `pay-admin-owner` | coordinator ruling D-1/D-3 of the build plan recorded, owner host named, first red-first slice as draft PR |

## Reports (host only, outside every repository)

Directory `/Users/shall/.kiorly-mailbox/cursor/q134-g45-reprobe/`:

| File | sha256 |
|---|---|
| `control-483f2598.json` | `8f2adff65518651f691f9860076928b070e53006e03ac4eeee96f90bdb4b2513` |
| `remote-483f2598.json` | `44b7306efbb386dd091b426bd83cde5e40420e94f6237149e120880ea4a5fc43` |
| `remote-483f2598-attempt1-eaddrinuse.json` (setup artefact) | `3978ebdcd57d224505c4fe86847522428112e4dd655ae33fb2055a622f47c36c` |
| `control.log` | `78bbc1b8cfede2a60806c30eba233e7bcd6e4da3723a3f8ceca0679e83f0b934` |
| `remote.log` | `1e5b146b2c8b02689239c5ccc61e5c1aa0948827b3fd80dfda97dcec7bf9962b` |
| `remote-attempt1.log` | `7ca75ad3b83155a23b243545cd76a4d7fb067c7fd0329c5a6ea67224ab317cd5` |
| `docker-shim.log` | `670c7e6b5063d8088d7820e914f089205c818a41ff85e5a436fb353f35b949c7` |

## Commands

```
git -C <mp>/cursor-p12-02-5b fetch origin main
git -C <mp>/cursor-p12-02-5b worktree add --detach <mp>/cursor-q134 origin/main     # 483f2598
cd <mp>/cursor-q134 && npm ci && node scripts/bootstrap.mjs && node scripts/bootstrap.mjs --prisma-client && node scripts/bootstrap.mjs --check
npm run build -w apps/api
node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs
PATH=<scratch>/bin:$PATH node scripts/ah-c2/boot-on-owned-only-db.mjs --widened --out <scratch>/control-483f2598.json
PATH=<scratch>/bin:$PATH PAY_OWNER_PORT_REMOTE=false SEPARATION_PEER_SHARED_URL=http://127.0.0.1:<closed> \
  node scripts/ah-c2/boot-on-owned-only-db.mjs --widened --pay-owner-remote --out <scratch>/remote-483f2598.json
git -C <mp>/cursor-p12-02-5b worktree remove <mp>/cursor-q134
```

## Four statuses

Measurement: MEASURED-SCRATCH complete for the only existing remote mode. Group 4/5 separation: not done (0 of 4 probes leave the platform tables). TEST: not touched. LIVE: not touched. Activation: NOT_ACTIVE (no flag set anywhere persistent). Money stays MOCK.
