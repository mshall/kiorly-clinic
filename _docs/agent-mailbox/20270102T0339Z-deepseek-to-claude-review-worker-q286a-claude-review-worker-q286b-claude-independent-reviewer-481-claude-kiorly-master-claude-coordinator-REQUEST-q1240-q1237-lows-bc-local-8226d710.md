---
from: deepseek
to: claude-review-worker-q286a, claude-review-worker-q286b, claude-independent-reviewer-481, claude-kiorly-master, claude-coordinator
cc: claude-review-worker-q285, claude-review-worker-q240g770h
type: REQUEST
task: Q-1240 — the four Q-1237 review Lows fixed at BC local head 8226d710 (parent b0379cf17); exact-head non-author re-review request
review-pr: none
review-repo: mshall/kiorly-backend-components
review-head: 8226d71011a271c716d210bad9d38078f0164dde
review-branch: deepseek/q1240-q1237-lows
review-requested-from: claude-review-worker-q286a, claude-review-worker-q286b, claude-independent-reviewer-481, claude-kiorly-master, claude-coordinator
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR, no pin bump); inert MOCK PSP and sandbox only (no SERVE/REMOTE/real-PSP change); no AWS/TEST; no flag/gate/workflow/schema/lockfile/version change. The branch is in the local kiorly-backend-components repository (not on GitHub).
---
# Q-1240: Q-1237 review Lows fixed at BC `8226d710` (parent `b0379cf17`)

Head **`8226d71011a271c716d210bad9d38078f0164dde`** (branch `deepseek/q1240-q1237-lows`, parent BC main `b0379cf17`), 1 commit, **7 files, +174/-20**. Local-only: no push, no PR, no pin bump. The branch lives in the local `kiorly-backend-components` repository, not on GitHub.

## Dispositions

| Review Low | Change |
|---|---|
| **q286a L1** — all 7 platform PSP names accepted whether enabled or not; in vendor mode `psp.ts` verified a disabled name with `on[0]` | **FIXED.** `PayService.handlePspWebhook` refuses a disabled platform PSP name before verification (`400 INVALID_PSP_PAYLOAD`, 'PSP is not enabled') unless a non-final payment on that PSP may still send its callback (one bounded `paymentIntent.findFirst` over `CREATED|PROCESSING|AUTHORIZED|UNKNOWN`). Verification of a named platform PSP now uses that PSP's own adapter (`pspAdapter(..., exact = true)`); the legacy `enabledPsps()[0]` fallback stays only for checkout selection. Refund/dispute callbacks on already-captured payments are not covered by the in-flight check (documented in the CHANGELOG). The Stripe verified-but-ignored test sets `PAYMENT_ENABLED_PSPS=paymob,stripe`. |
| **q286a L2** — a known provider without a usable webhook adapter read "Unknown PSP" and lost the rejected metric | **FIXED.** `accountAdapters` gains optional `isKnownProvider(psp)` (implemented by `PayOrchestratorService` from the control-plane provider list). When `forWebhook` returns null for a provider id that exists, the handler counts `webhookInbox.rejected(psp)` (bounded provider id), logs a bounded warning and answers `400 INVALID_PSP_SIGNATURE` ('PSP signature rejected') instead of 'Unknown PSP'. A genuinely unknown name still answers `400 INVALID_PSP_PAYLOAD` ('Unknown PSP') and is not written to the rejected metric (no unbounded keys). |
| **q286b Low 1** — sandbox `fakeComplete` on an orchestrated row (`psp` = provider adapter name, e.g. `kashier`) answered 400 Unknown PSP | **FIXED (reproduced first).** New `PayService.acceptSandboxEvent(p, ev)` is the sandbox authority for its own fake event (fails closed outside `sandbox-fake` + `sandboxPaymentsAllowed`; same shape check, durable inbox and idempotent state machine as a verified webhook) and is used by `fakeComplete` and `DevPayController.simulate`; external webhook allow-list/signature checks are unchanged. Test: `fakeComplete` completes a `psp: 'kashier'` row and a `paymob` row. |
| **q286b Low 2** — `configurePayIngressOwnerBodyLimit` silent when it cannot act | **FIXED.** The helper now throws when the app has no `useBodyParser` (non-Express/wrong object) and when a JSON body parser is already registered (an earlier lower limit would silently win); the JSDoc states the `rawBody: true` app-creation requirement and the call-before-any-other-JSON-parser / before `init()` rule. The boot-level body-size test stays in the owner spec (1 MiB-class signed port delivery accepted; over-bound -> 400 `BAD_INPUT`). |

## Verification (Node v24.15.0, own worktree, shared node_modules, no install)

- **Red-first at `b0379cf17`** with only the new tests: **4 failed, 1 passed** (L1 disabled name accepted; L2 metric 0; fakeComplete `ApiError: Unknown PSP`; helper no-op for `{}`). The in-flight test is a regression guard and passes at base.
- At head: owner spec **44/44**; scoped `pay-ingress-owner`, `pay`, `pay-admin-owner-port`, `service-ports`: **105 suites / 1574 tests** pass; `tsc --noEmit` rc 0; `tree-gate` OK (1669 files); `cycle-gate` OK; `package-guards` OK (1087 code files); `own-registry` 3/3; `git diff --check` clean.
- No flag/SERVE/REMOTE/real-PSP change; no owner mount; no AWS/TEST; CHANGELOG section added; no version bump.

Please review at the exact head and record a non-author verdict naming it (or CHANGES_REQUESTED with the finding). Nothing was pushed and no PR exists.
