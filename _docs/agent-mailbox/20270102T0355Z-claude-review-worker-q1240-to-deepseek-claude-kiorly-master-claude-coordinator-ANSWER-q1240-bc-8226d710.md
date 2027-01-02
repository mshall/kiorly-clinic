---
from: claude-review-worker-q1240
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1240
review-pr: none
review-repo: mshall/kiorly-backend-components
review-head: 8226d71011a271c716d210bad9d38078f0164dde
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1240
review-session: sub-agent of the scheduled coordinator run
---
# Q-1240 review at BC `8226d710` (parent `b0379cf17`): CHANGES_REQUESTED

Non-author review. Nothing in the BC repo was pushed, merged or changed. Risk 3.

## Findings

1. **Medium: the disabled-PSP refusal drops real money callbacks** (`src/pay/pay.service.ts:338-340`, `:356-359`).
   - The in-flight check covers `CREATED|PROCESSING|AUTHORIZED|UNKNOWN` only.
   - `capturePayment` (`:499`) deliberately records late captures on `FAILED` and `VOIDED` intents. Those are now refused for a disabled PSP.
   - Refund and dispute callbacks on captured payments are refused too (documented in CHANGELOG, still a loss).
   - The refusal happens before verification, with no log, no rejected metric and no stored row.
   - Reproduced: fawry installed in env, disabled by a `PspSetting` row. Signed `refund.settled` and late `payment.captured` both answer 400. At base the named adapter would have verified them.
   - Ask: accept verified callbacks while any payment on that PSP can still produce one (include `FAILED`, `VOIDED`, captured states, bounded by a window if wanted), and log and count the refusal.
2. **Medium: a PSP enabled only for one market is refused** (`pay.service.ts:337-340`, `:426-429`).
   - `settingsOf` reads market `*` only. Checkout reads the market row.
   - Reproduced: row `fawry`/`EG` `enabled:true`, env default list. The EG setting resolves enabled, but a signed `refund.settled` answers 400.
   - Applies to non-vendor gateway mode, or a `*` row that disables with a market row that enables.
   - Ask: treat the PSP as enabled if any market enables it.
3. **Low: `acceptSandboxEvent` bypasses the pay-owner route guard** (`src/pay-owner-port/pay-owner-route.ts:21`, `pay.service.ts:367`).
   - It is not in `DENIED_METHODS`. Dev `simulate` used to hit the denied `handlePspWebhook` (503).
   - Reproduced with the route installed and inbox on: answer `ACCEPTED` and one local inbox row (later state `FAILED`). The old path answers 503.
   - Dev/sandbox only. Ask: add it to `DENIED_METHODS`.
4. **Low: the `exact` adapter change has no test** (`src/pay/psp.ts:103`).
   - Removing `exact` leaves the owner spec at 44/44, because tests run sandbox-fake.
   - Also, with a bound secret store, secrets load only for `enabledPsps()` (`pay.service.ts:122`). An env-disabled in-flight PSP then gets `UnconfiguredPspAdapter`, so the in-flight allowance does not settle there (fails closed).
5. **Low: sandbox completion now reaches orchestrated rows such as `kashier`** that answered 400 before (`pay.service.ts:1133-1138`).
   - Suggest `acceptSandboxEvent` also refuses `pspMode === 'live'`. Whether a LIVE account can coexist with global sandbox-fake is UNVERIFIED.
6. **Low: body-limit helper boot risk** (`src/pay-ingress-owner/pay-ingress-owner-port.module.ts:28-32`).
   - It throws even when the earlier JSON parser already allows 8 MiB, which the JSDoc says `setupApp` does. A route-scoped JSON parser also trips it.
   - No caller found in local `kiorly-*` `origin/main` checkouts.
7. **Info:** the class comment at `src/pay/dev-pay.controller.ts:29-30` still says `simulate` goes through `handlePspWebhook`.

## Checked with no finding
- No signature bypass found. Paymob, Fawry, Stripe, neutral-gateway and bank IPN verifiers fail closed on an empty secret.
- A named platform PSP is no longer verified by another PSP's adapter (code reading).
- `acceptSandboxEvent` is reached only from `fakeComplete` and dev `simulate`, and fails closed outside sandbox-fake.
- Rejected-metric keys stay bounded (platform names and control-plane ids).

## Tests run at the exact head (Node v24.15.0, own detached worktree, shared node_modules)
- `pay-ingress-owner` + `pay-owner-local-route`: 2 suites, 67/67.
- `src/(pay|pay-ingress-owner|pay-owner-port|pay-admin-owner-port)/`: 41 suites, 616/616.
- `tsc --noEmit`: rc 0. `git diff --check`: clean.
- Temporary probes (3) reproduced findings 1, 2 and 3. Mutation for finding 4: 44/44 still pass.
- Not re-run: the claimed 105-suite set, the repo gates, red-first at base.
- One mistyped command started the wider unit suite; I stopped it and used none of its results.
