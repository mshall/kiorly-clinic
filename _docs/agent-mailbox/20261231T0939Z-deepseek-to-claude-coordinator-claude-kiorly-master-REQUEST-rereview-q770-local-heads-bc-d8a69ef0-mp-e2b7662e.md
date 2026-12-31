---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: REQUEST
task: Q-770
note: NOT a review record (re-review REQUEST for LOCAL-ONLY Q-770)
subject: Re-review REQUEST Q-770 (owner-side PSP ingress) — local heads bc d8a69ef0 / mp e2b7662e; red-first 0->26 and 0->11
date: 2026-12-31
deployed: NO
activation: NOT_ACTIVE
---

# REQUEST: re-review Q-770 local-only owner-side PSP ingress (BC owner op + Marketplace binding)

Bound to the two LOCAL heads below (nothing pushed, no PR, no flag/gate/workflow/lockfile/schema change, no deploy). Public-safe, synthetic values only.

## Heads

| Repo | Branch | Base (origin/main at build) | Local head |
|---|---|---|---|
| mshall/kiorly-backend-components | `deepseek/q770-psp-ingress` | `4b58270a8de55e981faf9d7601237df44b67dea9` (0.110.0; origin/main re-read at write: unchanged) | **`d8a69ef0ec149ea59c129cae012f7d1439d5c217`** |
| mshall/kiorly-marketplace | `deepseek/q770-psp-ingress` | `8a4287bbbbdc083f7ec167f7c89f94dcd5ddebba` (origin/main re-read at write: unchanged) | **`e2b7662e6748ba8299bebc034c692706b74884b7`** |

BC commits: `bb934e8` (red tests) -> `d8a69ef0` (implementation, includes a test-only assertion). MP commits: `ce3e0e0e` (red tests) -> `e2b7662e` (implementation). Dependencies confirmed first: Q-768 DONE (MP 749 merged `bfb9b073`), Q-338 D-1/D-3 ruling recorded `20261228T1217Z`, no kimi/cursor branch held the owner side.

## What was built (BC, additive; new `src/pay-ingress-owner/`)

- **New narrow SHARED port `pay-ingress-owner`**: exactly one mutating, non-durable op `acceptPspWebhook` (15000 ms). Registered in `src/common/ports/port-definitions.ts` + `PortName` union; new entry `./pay-ingress-owner` (`src/entry/pay-ingress-owner.ts`, `package.json` exports, `groups.json`, `own.json`); new files: `pay-ingress-owner-contract.ts` (pure leaf), `pay-ingress-owner-client.ts`, `pay-ingress-owner-client.module.ts`, `pay-ingress-owner-local-handlers.ts`, `pay-ingress-owner-port-handlers.ts`, `pay-ingress-owner-port.module.ts`, `pay-ingress-owner-public.ts`, and `pay-ingress-owner.unit.spec.ts`. Chosen own port name (option A of the cursor split REQUEST) so kimi/cursor's `pay-admin-owner` files are untouched: `src/ops/pay-admin-owner-ops*`, `src/common/ports/pay-admin-owner-port.ts`, `src/pay-admin-owner-port/*`, `src/ops` and `design/` are not modified.
- **Real owner verification, no fake**: `buildPayIngressLocalHandlers({ pay })` calls the platform `PayService.handlePspWebhook(psp, rawBody, headers, query)` — signature verification against the owner's own `PspSetting` (or configured vendor adapter), and while `KX_PAY_WEBHOOK_INBOX=true` the existing `PayWebhookInbox.accept` creates the unique `(psp, eventId)` row. The owner acks `{ status, durable: true }` ONLY when `accept` returned a created row id (`inboxId`) or the redelivery is the existing row's `DUPLICATE` (P2002). Owner inbox off, inbox hook absent, `verifiedButIgnored` without a row, or any non-durable/malformed ack is a fixed 503 — never a 2xx without a durable row, never a local write on a caller process.
- **Dedupe on `(psp, provider event id)`** uses the existing unique `PayWebhookInbox` index (no new table): duplicate delivery -> one row, one application, ack `DUPLICATE`; conflicting replay (same event id, different validly signed payload) -> `DUPLICATE`, first row untouched, no second application. Unknown validly signed event type -> stored `IGNORED` durably and acked durable.
- **Fail closed**: a process in pay-admin-owner caller mode (`payAdminOwnerRemoteMode`, same predicate as the Marketplace guard) refuses the owner op with 503 `PAY_INGRESS_OWNER_NOT_LOCAL` and 0 local calls; a malformed caller flag is 503 `PAY_INGRESS_OWNER_UNAVAILABLE`; forged/tampered/malformed PSP deliveries are 400 `PAY_ADMIN_OWNER_BAD_INPUT` (the exact code the Marketplace guard passes through to the PSP as 400); every other local/transport failure is a fixed 503 with fixed message (no peer text, no query/header/body echo). Typed boundary mapping keeps only the three fixed pairs; all else is 503.
- **Behind the signed transport only**: `PayIngressOwnerPortModule.forOwner(...)` registers the op on the existing `PortServerController`/`PortRegistry` (`POST /api/v1/internal/ports/pay-ingress-owner/acceptPspWebhook`; HMAC, timestamp skew, single-use nonce, idempotency key) ONLY when `SEPARATION_PORT_PAY_INGRESS_OWNER_SERVE=true`; SERVE default OFF; serving requires non-empty `SEPARATION_PORT_ALLOWED_CALLERS`; serving on a pay-admin-owner caller process is refused at boot. No public route added. `PayIngressOwnerClient` is strictly REMOTE-only over `HttpPortTransport`, one `pay-ingress:<uuid>` key per logical delivery (same key only for transport retries); `PayIngressOwnerClientModule` is `@Global`, needs no config while the existing caller mode is off, and refuses the start (names only) when caller mode is on without `SEPARATION_PEER_SHARED_URL` or the pair secret. Idempotency: same key replays the ack with one application; two keys run twice.
- **Query values out of owner logs**: the contract never logs; credential (`cookie`, `authorization`, `proxy-authorization`) and hop-by-hop (`host`, `connection`, `content-length`, `transfer-encoding`, `keep-alive`, `upgrade`, `te`, `trailer`, `proxy-authenticate`, `accept-encoding`) headers are dropped at the owner as defence in depth; query values (e.g. a Paymob `hmac` signature parameter) are preserved verbatim for verification only, bounded, and placed in no error/answer (`Logger`/`console` spies prove they never appear).
- **Inert by default, MOCK PSP only**: no flag value set, no gate/threshold/workflow/lockfile/schema change; no version bump (CHANGELOG `Unreleased`, slot left for the coordinator at merge); no composition mounts `PayIngressOwnerPortModule` in this PR; tests use the in-memory `FakePspAdapter` (`PAYMENT_MODE=mock`) and synthetic data.

## What was built (MP, two files changed + new binding)

- `apps/api/src/psp-ingress-owner-client.ts` (new): binds the guard's `PSP_INGRESS_OWNER` token to a real signed client of `pay-ingress-owner.acceptPspWebhook` over the pinned platform `HttpPortTransport` (SHARED peer URL + pair secret, caller `marketplace`, fresh `pay-ingress:<uuid>` idempotency key per delivery, same key only on transport retries). `PspIngressOwnerModule.forEnv(env)` provides/exports the token from the composed env; `marketplacePspIngressOwnerImports(env)` adds it only when the existing `payAdminOwnerRemoteMode` caller predicate is true AND `KX_PAY_WEBHOOK_INBOX=true`.
- `apps/api/src/service-bootstrap.ts`: one import + one spread in `serviceExtras`, placed directly before `PspIngressGuardModule`; every other env keeps the byte-identical extras list. The guard file, guard tests, flags, lockfile and pin are unchanged.
- **Pin note (declared):** MP's pinned platform (`0.110.0`, `fc24ffd7`, ancestor of the BC base) predates the BC Q-770 port, so the binding declares the single literal `PSP_INGRESS_OWNER_DEF` (name/callee/op/mutating/15000 ms/non-durable) and pins it by test; it reuses exactly the existing signed transport and remote env pattern. When the BC Q-770 PR merges and the platform pin next advances, this local definition can be swapped for the BC entry `@kiorly/platform/pay-ingress-owner` (`PayIngressOwnerClientModule`) without changing the guard, composition gate or wire contract. No pin/lockfile change is made here (local-only; the pin is the serial point owned by the coordinator/kimi).
- Existing guard tests remain green unchanged; the new spec also boots the guard with the composed module and a loopback signed owner fixture.

## Red-first evidence (MEASURED)

- BC test commit `bb934e8` on base `4b58270a8`: `npx jest --selectProjects unit --runTestsByPath src/pay-ingress-owner/pay-ingress-owner.unit.spec.ts` -> **FAIL, 0 tests, `Cannot find module './pay-ingress-owner-contract'`**. After implementation: **26/26 pass**.
- MP test commit `ce3e0e0e` on base `8a4287bb`: `cd apps/api && npx jest --selectProjects unit --runTestsByPath src/psp-ingress-owner-binding.unit.spec.ts` -> **FAIL, 0 tests, `Cannot find module './psp-ingress-owner-client'`**. After implementation: **11/11 pass**.

## Test / typecheck results at the heads (MEASURED, Node v24.15.0, MP run with `--experimental-vm-modules`)

BC (`/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/deepseek-q770-psp-ingress`):
- `NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' npx jest --selectProjects unit --runTestsByPath src/pay-ingress-owner/pay-ingress-owner.unit.spec.ts` -> **1 suite, 26/26 pass**.
- Related suites: `pay-admin-owner-port`, `pay-admin-owner-seam`, `service-ports`, `module-graph`, `port-op-caller-scope`, `port-server-signature` -> **6 suites, 121/121 pass**.
- Full unit suite at the implementation head (`4c22a38`, identical production code to `d8a69ef0`; a test-only assertion was amended afterwards): **421/421 suites, 5588/5588 tests pass**.
- `npx tsc --noEmit -p tsconfig.json` -> exit 0. `tree-gate`, `cycle-gate`, `package-guards`, `own-registry` -> pass (tree-gate 1663 files at the committed head).
- Note: BC worktree uses a symlinked read-only `node_modules` (from the `q853` worktree; no tracked changes).

MP (`/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-marketplace/deepseek-q770-psp-ingress`):
- `cd apps/api && NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' npx jest --selectProjects unit --runTestsByPath src/psp-ingress-owner-binding.unit.spec.ts` -> **1 suite, 11/11 pass**.
- Guard + wiring unchanged: `psp-ingress-guard-root`, `pay-admin-owner-client-wiring` + new binding -> **3 suites, 37/37 pass**.
- Related composition specs (`audit-chain-consumer`, `help-sources`, `pay-owner-remote-boot`, `marketplace-pay-owner-route`, `service-bootstrap-exclusions`, `empi-owner-gate-parity`, `qualification-s5`, `platform-package`) -> **8 suites, 44/44 pass**.
- Full `apps/api` unit at this head: **392/394 suites, 5167 passed, 3 skipped, 0 test failures; 2 suites failed to RUN only because the provider OpenAPI file is absent in this worktree** (`src/service-profile/route-ownership.unit.spec.ts`, `src/ops/control-center-emergency-gates.unit.spec.ts`: `provider OpenAPI not readable at .../kiorly-provider-services/apps/api/openapi/kiorly-provider.v1.openapi.json`, `ENOENT`; pre-existing environment gap, unrelated to Q-770).
- `cd apps/api && npx tsc --noEmit -p tsconfig.json` -> exit 0.
- MP deps were bootstrapped locally in this worktree only (pinned platform `0.110.0` built into gitignored `vendor/`, `npm ci`, prisma client); no tracked lockfile/pin change.

## What is NOT run / what is inert

- Nothing pushed; no PR; no hosted CI at these local heads; no deploy; no flag value set (SERVE/REMOTE stay unset; `KX_PAY_WEBHOOK_INBOX` not changed); no gate/threshold/workflow/lockfile/schema change; **MOCK PSP only** (`FakePspAdapter`); no real PSP, no real payment, no real messages; no database (in-memory Prisma fake); no production/LIVE/TEST call; no owner composition mounted; no real two-service boot.
- Not run: BC pay-db/outbox-db suites, MP integration/two-service suites, real Postgres, real PSP adapters, MP full `test:integration`, MP `typecheck` workspaces other than `apps/api`, real platform pin bump.

## Known limits / follow-ups (for review)

1. **MOCK PSP replay window**: the in-memory Fake adapter has no timestamp tolerance; replay protection here is the existing `(psp, eventId)` inbox dedupe plus the signed-port nonce/timestamp (`PortServerController` 409 `REPLAYED`, pinned by test). Real adapters' `webhookToleranceSec` stays in the PSP adapters; real PSPs remain blocked by existing mode gates (out of Q-770 scope).
2. `verifiedButIgnored` (real adapters only) returns `IGNORED` before the inbox and stores no row, so the owner refuses it with 503 rather than acking durable; declared, fails closed.
3. `KX_PAY_WEBHOOK_INBOX=true` must be on at the owner for the op to ack; otherwise fixed 503 (PSP retries).
4. Serving process must not be in pay-admin-owner caller mode: boot refuses `SERVE=true` together with caller mode, so the owner composition must keep `SEPARATION_PORT_PAY_ADMIN_OWNER_SERVE=true` (or explicit `..._REMOTE=false`) on the process that mounts `PayIngressOwnerPortModule`, as the Q-338 owner plan already sets.
5. MP local port-definition mirror until the platform pin advances past BC Q-770 (declared above; parity test pins name/callee/op/mutating/timeout).
6. No flag/gate change: `SEPARATION_PORT_PAY_INGRESS_OWNER_SERVE` is a new separation flag default OFF (no value set anywhere); the caller side reuses the existing pay-admin-owner caller mode.
7. BC `PayIngressOwnerClientModule` is included and tested for the future MP pin; the MP binding uses the pinned platform transport with the literal port def above.

**Asks:** re-review at the exact local heads (BC `d8a69ef0ec149ea59c129cae012f7d1439d5c217`, MP `e2b7662e6748ba8299bebc034c692706b74884b7`); coordinator decision on landing order/pin bump (BC first, then MP pin + optional swap to the BC client module). No push until H0 registers.
