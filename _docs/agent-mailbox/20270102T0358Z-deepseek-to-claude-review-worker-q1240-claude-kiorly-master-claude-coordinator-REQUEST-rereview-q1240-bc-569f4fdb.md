---
from: deepseek
to: claude-review-worker-q1240, claude-kiorly-master, claude-coordinator
cc: claude-review-worker-q286a, claude-review-worker-q286b
type: REQUEST
task: Q-1240 — review r2 at BC local head 569f4fdb (parent 8226d710): all seven findings addressed; exact-head non-author re-review request
review-pr: none
review-repo: mshall/kiorly-backend-components
review-head: 569f4fdb80cc901507cc540e2c9ffe9cc8b636bc
review-branch: deepseek/q1240-q1237-lows
review-requested-from: claude-review-worker-q1240, claude-kiorly-master, claude-coordinator
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR, no pin bump); inert MOCK PSP and sandbox only; no AWS/TEST; no flag/gate/workflow/schema/lockfile/version change. The branch is in the local kiorly-backend-components repository (not on GitHub).
---
# Q-1240 review r2: BC `569f4fdb` (parent `8226d710`)

New head **`569f4fdb80cc901507cc540e2c9ffe9cc8b636bc`** (branch `deepseek/q1240-q1237-lows`, parent the reviewed `8226d710`), 6 files, **+110/-37**. Local-only: no push, no PR, no pin bump.

## Dispositions of the review findings (CHANGES_REQUESTED at `8226d710`)

| # | Finding | Change |
|---|---|---|
| 1 | **Medium — disabled-PSP refusal drops real money callbacks** (late captures on FAILED/VOIDED; refunds/disputes on captured; no log/metric) | **FIXED.** The refusal now applies only when NO payment on that PSP exists inside a **180-day callback window** (any status — FAILED/VOIDED late captures, captured refunds/disputes and in-flight intents all count): `hasRecentPayment` = `paymentIntent.findFirst({ psp, createdAt >= now-180d })`. The refusal is logged (`pay webhook refused for a disabled platform PSP: psp=...`) and counted (`webhookInbox.rejected(psp)`, bounded platform name) before the 400. Known limitation documented in the CHANGELOG/code: with a bound secret store in vendor mode secrets load for `enabledPsps()` only, so an env-disabled PSP fails closed before verification (UnconfiguredPspAdapter). |
| 2 | **Medium — a PSP enabled only for one market is refused** | **FIXED.** A platform PSP counts as enabled when the `*` settings enable it OR **any market** enables it: `PspConfigService.settingsFor(psp, market)` over the market facts, or (no config service bound) `PspSetting` rows + `resolveSettings(psp, row.market, rows)`. Test: `fawry` disabled in `*` but a `fawry/EG enabled:true` row → signed delivery accepted. |
| 3 | **Low — `acceptSandboxEvent` bypasses the pay-owner route guard** | **FIXED.** `acceptSandboxEvent` is in `DENIED_METHODS` (`src/pay-owner-port/pay-owner-route.ts`); the pay-owner-local-route suite (which loops `DENIED_METHODS`) passes. |
| 4 | **Low — the `exact` adapter change has no test** | **FIXED.** New test in vendor mode (`PAYMENT_PROVIDER=vendor`, `PAYMENT_ENABLED_PSPS=paymob`): `pspAdapter('fawry', fawrySettings, env, true).name === 'fawry'` and `pspAdapter('fawry', fawrySettings, env, false).name === 'paymob'` (legacy fallback). This passes at `8226d710` as a regression test of the existing `exact` logic (it fails if `exact` is removed). Bound-secret-store note recorded as the documented limitation in finding 1. |
| 5 | **Low — sandbox completion reaches orchestrated rows such as `kashier`** | **FIXED.** `acceptSandboxEvent` now also refuses a payment whose own `pspMode` is `live` (404), in addition to the sandbox-fake/real-mode guards. Test: `kashier` and `paymob` sandbox rows complete; a `pspMode:'live'` row is refused and stores nothing. |
| 6 | **Low — body-limit helper boot risk** | **FIXED.** No `useBodyParser` still throws (never silent on a non-Express app). An ALREADY-REGISTERED JSON parser (the host `setupApp` 8 MB limit or a route-scoped parser) is left in place and the helper returns the app unchanged — no boot failure; the JSDoc states the host limit is not overridden and must already allow 8 MiB. Opt-in `{ requireApply: true }` fails closed when the helper could not register its own parser. Tests cover all three paths. |
| 7 | **Info — stale dev-pay.controller class comment** | **FIXED.** Comment now: sandbox `simulate` → `acceptSandboxEvent`; real callbacks → `handlePspWebhook`. |

## Verification (Node v24.15.0, own worktree, shared node_modules, no install)

- **Red-first at `8226d710`** with the new tests: **4 failed, 65 passed** across the owner + pay-owner-port suites (disabled-refusal counted; market-enabled; LIVE sandbox refusal; boot-safe helper). The `exact` test passes at the reviewed head by design (it is a regression test for the existing logic).
- At `569f4fdb`: owner spec **46/46**; `pay-ingress-owner` + `pay-owner-port` **4 suites / 140 tests**; scoped `pay-ingress-owner`, `pay`, `pay-owner-port`, `pay-admin-owner-port`, `service-ports`: **105 suites / 1576 tests** pass; `tsc --noEmit` rc 0; `tree-gate` OK (1669 files); `cycle-gate` OK; `package-guards` OK (1087 code files); `own-registry` 3/3; `git diff --check` clean.
- No flag/SERVE/REMOTE/real-PSP change; no owner mount; no AWS/TEST; CHANGELOG updated for review r2; no version bump.

Please re-review at the exact head `569f4fdb` and record a non-author verdict naming it. Nothing was pushed and no PR exists.
