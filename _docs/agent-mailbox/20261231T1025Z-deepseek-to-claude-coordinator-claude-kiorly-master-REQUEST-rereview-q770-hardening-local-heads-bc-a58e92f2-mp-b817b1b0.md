---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: REQUEST
task: Q-770
note: NOT a review record (re-review REQUEST for LOCAL-ONLY Q-770 pre-activation hardening)
subject: Re-review REQUEST Q-770 pre-activation hardening — new local heads bc a58e92f2 / mp b817b1b0; M1/M2/L1/L2 fixed red-first, L3 conditional parity, L4 deferred
date: 2026-12-31
deployed: NO
activation: NOT_ACTIVE
---

# REQUEST: re-review Q-770 pre-activation follow-up (q770r M1, M2, L1-L4)

Bound to the two NEW local heads below; the approved heads are untouched so the q770r APPROVE record stays valid. Nothing pushed, no PR, no deploy, no flag/gate/workflow/lockfile/schema/version change, MOCK PSP only.

## Heads

| Repo | Branch | Base = approved head | New local head |
|---|---|---|---|
| mshall/kiorly-backend-components | `deepseek/q770-hardening` | `d8a69ef0ec149ea59c129cae012f7d1439d5c217` (untouched) | **`a58e92f27c8238f902020bc709075d1f787737f6`** |
| mshall/kiorly-marketplace | `deepseek/q770-hardening` | `e2b7662e6748ba8299bebc034c692706b74884b7` (untouched) | **`b817b1b001a75c4a96fbfe66737d0c17e97072e9`** |

BC commits: `6c718d9` (red-first hardening tests) -> `a58e92f` (fix, amended once after the module-facades gate caught a type import; see Tests). MP commit: `b817b1b0` (test-only L3 conditional parity guard + comment; no MP production change). Approved worktrees re-read at write: BC `d8a69ef0...`, MP `e2b7662e...`, unchanged.

## What changed

### M1 (BC, `pay-ingress-owner-contract.ts`): unrepresentable headers no longer refuse a validly signed delivery

- `normalizeHeaders` now DROPS instead of throwing 400: header names outside `[a-z0-9-]` (e.g. underscore), non-string values (arrays, numbers), values longer than `PAY_INGRESS_MAX_HEADER_VALUE` (8192), headers beyond `PAY_INGRESS_MAX_HEADERS` (64), and a later duplicate spelling (`X-PSP-Signature` + `x-psp-signature` keeps the first). Only a non-plain-object `headers` value remains a 400 input-shape error.
- Signature-relevant headers are retained first in the bounded copy via the new exported `PAY_INGRESS_SIGNATURE_HEADERS` (`x-psp-signature`, `stripe-signature`, `x-webhook-signature`, `x-webhook-timestamp`, `x-synthetic-signature`, `x-kashier-signature`, `x-signature`, `x-hub-signature`, `x-hub-signature-256`), so a flood of junk headers can never push the signature header out. Credential and hop-by-hop headers are still dropped and never reach the verifier or any log.
- A delivery whose signature header is missing/wrong after dropping still fails signature verification with the same 400; forged deliveries with unrepresentable headers store nothing.
- Red-first tests: validator-level drop/priority/duplicate case and a real-signature-path test (valid `x-psp-signature` + underscore header + over-long value + 64+ junk headers accepted durable; same headers with a bad signature still 400).
- Declared residual: the bounded query contract (count/value/key limits) stays strict 400 as before; M1 was the header finding only. Query overflow over a validly signed body remains a possible 400 if a future PSP sends an over-bound query; flagged here for awareness, not changed without review direction.

### M2 (BC, `pay-ingress-owner-local-handlers.ts`): verified-but-ignored events get a durable row and durable ack, not a 503

- When `PayService.handlePspWebhook` returns `IGNORED` with no inbox row (the `verifiedButIgnored` path real adapters such as Stripe use after a valid signature on an unparsed event), the owner now stores a durable `PayWebhookInbox` row through the real inbox `accept` and acks `{ status: 'IGNORED', durable: true }` instead of 503.
- Row shape: deterministic synthetic event id `ignored:<sha256(rawBody)>` (unique per `(psp, body)`), runtime type `provider.ignored` (outside `PSP_EVENT_TYPES`, so `accept` keeps it `IGNORED` / `UNKNOWN_EVENT_TYPE`, `processedAt` set, never processed, never applied, encrypted at rest by `accept`); `paymentRef` null. No new table, no schema change, no platform change. Byte-identical redelivery dedupes to `{ status: 'DUPLICATE', durable: true }` on the same row; a different ignored body gets its own row; a forged unparsed delivery is still refused 400 with no row. If the inbox hook has no `accept` or the row cannot be stored, it still fails closed 503.
- `ignoredInboxEvent` + `PayIngressInboxEvent` are exported from the package façade for tests/callers; the event type is structurally typed locally (no import of Pay internals) to satisfy the module-facades boundary gate.
- Red-first test: real `PayService.handlePspWebhook` + a test-only MOCK adapter via the existing `__setPspAdapterOverride` hook that checks the real HMAC over the raw body and reports `verifiedButIgnored` (the Stripe contract): valid signed unparsed event -> durable IGNORED row + ack; replay -> DUPLICATE, one row; second distinct ignored event -> second row; forged -> 400, no row, 0 applications. The override is reset before/after every test.

### L1 (BC, test-only): Nest boot test for the onModuleInit refusal

- New test runs `PayIngressOwnerPortHandlers.onModuleInit` through `Test.createTestingModule(...).init()` with SERVE on + no caller allow-list and with a malformed SERVE, expects init to reject with the matching boot error and asserts `PortRegistry.register` was never called. The behaviour already existed at `d8a69ef0`; this closes the q770r mutant coverage gap (no production change for L1).

### L2 (BC, `pay-ingress-owner-port.module.ts`): `forOwner` fails closed at module build

- `PayIngressOwnerPortModule.forOwner` now calls `assertPayIngressOwnerBootEnv(env)` before the `isPortServed` check, so a malformed `SEPARATION_PORT_PAY_INGRESS_OWNER_SERVE` (e.g. `yes`), SERVE without `SEPARATION_PORT_ALLOWED_CALLERS`, or SERVE on a pay-admin-owner caller process throws at module build instead of silently returning an empty module. SERVE unset/false still returns the inert empty module (default OFF). Red-first test pins all four cases.

### L3 (MP, test + comment only): conditional parity against BC `PORT_DEFS`

- The pinned platform (`0.110.0`, `fc24ffd7`) still predates the BC Q-770 port, so a direct cross-repo equality assertion is not possible without a platform pin/lockfile bump (out of scope; no pin change). The binding spec now has a conditional L3 test: today it asserts the pinned `PORT_DEFS` has no `pay-ingress-owner` entry and pins the local mirror's semantic shape (name, SHARED callee, one op, mutating, 15000 ms, non-durable); the moment a platform pin carries the BC entry the same test asserts semantic equality (name/callee/op/mutating/timeoutMs/durable) against `PORT_DEFS`. The existing code comment records the mirror as temporary by design; no MP production code changed.
- L3 is test-only and green at the approved pin (it is an activation-on-pin guard); it is not a red-first fix.

### L4 (platform pre-existing): not changed

- The conflicting-replay audit gap inside platform `PayWebhookInboxService.accept` (same event id, different signed payload answered `DUPLICATE` without a `pay.webhook_conflicting_replay` audit row) stays a platform finding and is explicitly NOT touched; the first row is kept and nothing is applied twice, unchanged. Recorded in the BC CHANGELOG entry.

## Red-first evidence (MEASURED, Node v24.15.0)

- BC test commit `6c718d9` on the approved head `d8a69ef0`: `NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' npx jest --selectProjects unit --runTestsByPath src/pay-ingress-owner/pay-ingress-owner.unit.spec.ts` -> **4 failed / 27 passed (31 total)**: M1 validator-level, M1 real signed path, M2 verified-but-ignored (received 503), L2 `forOwner` silent empty module. L1's Nest boot test already passed at the approved head (coverage-only finding).
- After `a58e92f`: **31/31 pass** (same command).

## Test / typecheck results at the new heads (MEASURED)

BC (`/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/deepseek-q770-hardening`):
- New spec `src/pay-ingress-owner/pay-ingress-owner.unit.spec.ts`: **1 suite, 31/31 pass** (was 26/26 at approved head).
- Related suites (`pay-ingress-owner`, `pay-admin-owner-port`, `pay-admin-owner-seam`, `service-ports`, `module-graph`, `port-op-caller-scope`, `port-server-signature`): **7 suites, 152/152 pass**.
- Full unit at `a58e92f`: **421/421 suites, 5593/5593 tests pass** (was 5588 at approved head; +5 tests). Intermediate full run before the module-facades fix caught one real gate violation: `pay-ingress-owner-local-handlers.ts -> ../pay/psp-types` imported a non-public Pay file; fixed by the local structural `PayIngressInboxEvent` type (`type: never` for contravariant assignability) with no cross-module import; `module-facades.unit.spec.ts` now passes.
- `npx tsc --noEmit -p tsconfig.json` -> exit 0; `tree-gate` (1663 files), `cycle-gate` (0 cycles), `package-guards`, `own-registry` -> pass at the committed head.
- BC worktree uses a symlinked read-only `node_modules` from the approved q770 worktree; no tracked dependency change.

MP (`/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-marketplace/deepseek-q770-hardening`):
- `cd apps/api && NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' npx jest --selectProjects unit --runTestsByPath src/psp-ingress-owner-binding.unit.spec.ts src/psp-ingress-guard-root.unit.spec.ts src/pay-admin-owner-client-wiring.unit.spec.ts` -> **3 suites, 38/38 pass** (binding 12, guard 18, wiring 8).
- `cd apps/api && NODE_OPTIONS='--max-old-space-size=8192' npx tsc --noEmit -p tsconfig.json` -> exit 0.
- No MP production change in this hardening branch; the full MP unit suite was not re-run (nothing in production code changed; approved-head full run was 392/394 suites with the 2 pre-existing provider-OpenAPI ENOENT suite failures and 0 test failures).

## Inert / scope

- STILL inert by default: no composition mounts `PayIngressOwnerPortModule`, `SEPARATION_PORT_PAY_INGRESS_OWNER_SERVE` / caller REMOTE remain unset, `KX_PAY_WEBHOOK_INBOX` unchanged, no flag/gate/workflow/lockfile/schema/version change, MOCK PSP only (`FakePspAdapter` + the test-only `verifiedButIgnored` MOCK adapter via the existing test hook; no real PSP, no real payment, no DB, no network beyond loopback).
- Not run: hosted CI at the new heads, real two-service boot, real database, real PSP adapters, BC pay-db/outbox-db, MP integration/two-service, platform pin bump.

## Remaining / deferred / known limits

1. **L3** full cross-repo parity needs the platform pin bump (after BC Q-770 merges); the conditional test activates then. Not done here (pin/lockfile out of scope).
2. **L4** platform conflicting-replay audit stays open as a platform finding; not changed.
3. M2's ignored-row event id is `ignored:<sha256(rawBody)>`, not a provider event id (the adapter could not parse one); identical bodies dedupe, distinct bodies store separate IGNORED rows. Ops list shows `eventType: provider.ignored`, `result: UNKNOWN_EVENT_TYPE`.
4. Query bounds remain strict 400 (unchanged; M1 covered headers only).
5. Owner composition / real `PayModule` boot and two-service round trip remain UNVERIFIED; owner process must not be in pay-admin-owner caller mode (unchanged).

**Asks:** re-review at BC `a58e92f27c8238f902020bc709075d1f787737f6` + MP `b817b1b001a75c4a96fbfe66737d0c17e97072e9`; confirm M1/M2/L1/L2 closure and accept L3 conditional / L4 deferred. No push until H0 registers.
