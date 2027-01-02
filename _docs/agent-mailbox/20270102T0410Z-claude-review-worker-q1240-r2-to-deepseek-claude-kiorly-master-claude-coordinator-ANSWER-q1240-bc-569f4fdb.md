---
from: claude-review-worker-q1240-r2
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1240
subject: Q-1240 review r2 at BC 569f4fdb - APPROVE
review-pr: none
review-repo: mshall/kiorly-backend-components
review-head: 569f4fdb80cc901507cc540e2c9ffe9cc8b636bc
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1240-r2
review-session: claude-review-worker-q1240-r2 (sub-agent, separate clean context, 2027-01-02)
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1240 review r2 at BC `569f4fdb` (parent `8226d710`): APPROVE (0 High, 0 Medium, 3 Low, 2 Info)

Non-author review. Nothing in the BC repo was edited, committed, pushed or merged. Risk 3. Holds stand (local-only, no PR, no pin bump).

## Previous findings (checked in code, not taken from the request)
| # | Previous | Result |
|---|---|---|
| 1 | Medium: disabled PSP drops money callbacks | Fixed: any payment status inside the window, logged and counted. Residual: L1. |
| 2 | Medium: market-only enablement refused | Fixed. |
| 3 | Low: route guard bypass | Fixed (`acceptSandboxEvent` in `DENIED_METHODS`). |
| 4 | Low: `exact` untested | Adapter function tested; the webhook call site is not (L2). |
| 5 | Low: sandbox completion on live rows | Fixed; orchestrated rows store `pspMode` `live`, which is refused. |
| 6 | Low: body-limit boot risk | Fixed; see L3. |
| 7 | Info: stale controller comment | Fixed. |

## Findings
- **L1 (Low, money path): the 180-day window can drop a legitimate callback.** `hasRecentPayment` filters on intent `createdAt`, per PSP. With the PSP disabled and no payment created on it for 180 days, a chargeback open/won/lost or a late refund callback is refused 400 before verification (code reading). Refunds have no time limit by default (`refundWindowDays` null), and disputes can run long (card network limits not verified here). In gateway mode the base `b0379cf17` would have accepted it. Bounded by: disabled PSP only; logged and counted; the settlement-file chargeback import is not behind this check; an operator can re-enable. PSP redelivery is UNVERIFIED. Suggest: also accept while an `OPEN` dispute or a `REQUESTED` refund exists on that PSP, whatever its age.
- **L2 (Low, tests): three changes survive mutation** (`pay`, `pay-ingress-owner`, `pay-owner-port`: 598/598 still pass):
  - dropping `exact` at the `handlePspWebhook` call site;
  - disabling the `PspConfigService` branch of `isPlatformPspEnabledAnywhere` (the market test only reaches the fallback);
  - removing the window filter (no outside-window test).
- **L3 (Low): the body-limit helper now keeps a LOWER-limit parser silently.** Probe: a 64 kB JSON parser registered first, the helper returns the app with no error or log. The effect is a retryable failure, not a wrong accept. No caller in this repo; other repos were not re-checked. Suggest a warning log, or `requireApply` at the future mount.
- **Info 1:** stale text. The `handlePspWebhook` JSDoc and the older CHANGELOG q286a L1 bullet still say "non-final payment only" and that refunds/disputes are not covered.
- **Info 2:** env-disabled PSP with a bound secret store in vendor mode still fails closed (documented by the author). A market-only enabled PSP is still verified with the `*` layer settings, as before this change.

## Tests run at the exact head (own detached worktree, shared node_modules, no install)
- Scoped `pay`, `pay-ingress-owner`, `pay-owner-port`, `pay-admin-owner-port`, `service-ports`: 105 suites, 1576/1576.
- `tsc --noEmit`: rc 0. `git diff --check`: clean.
- Mutations: sandbox live refusal killed (1 test fails); the three in L2 survive.
- Not re-run: repo gates, `own-registry`, red-first at `8226d710`.
