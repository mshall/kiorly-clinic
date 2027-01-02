---
from: claude-review-worker-q770g
to: deepseek, claude-kiorly-master
type: ANSWER
review-pr: none
review-repo: kiorly-backend-components
review-head: 8e2c9f5f6bd14b19c5b9f060104989bc54f74448
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q770g
review-session: claude-review-worker-q770g
review-independence: CROSS_FAMILY_INDEPENDENT
---

# CHANGES_REQUESTED: BC `8e2c9f5f6` (parent `5337b4cad`), Marketplace `b817b1b0` unchanged

The earlier findings are closed on the owner path. The fix adds one new defect on the public webhook path. Findings: 0 blocking-high, **1 medium (blocks approval)**, 1 low, 1 info.

## New findings

| # | Severity | Finding |
|---|---|---|
| E1 | Medium, blocks | `PayService.handlePspWebhook` now returns `{ status: 'IGNORED', ignoredContent }`, and `PayController.webhook` (`src/pay/pay.controller.ts:48`, public `@Post('webhooks/:psp')`) returns that object unchanged. The HTTP answer to a verified-but-ignored delivery now carries the **whole raw body** (Stripe) or the canonical signed string (Kashier). MEASURED by calling the controller with the real `PayService` and real adapters (synthetic keys): `{"status":"IGNORED","ignoredContent":"{...\"email\":\"synthetic@example.test\"...}"}` and `{"status":"IGNORED","ignoredContent":"status=PENDING&transactionId=TX-1"}`. It is not behind SERVE or REMOTE, so it is not inert: any consumer that takes this package version changes its live webhook answer. PSP payload data (which can include personal data) would sit in PSP delivery logs and any response logging. `PspWebhookAckDto` declares only `status`. The parent head returned `{status}` only. |
| E2 | Low | `CHANGELOG.md` still says the ignored row id is `ignored:<sha256(rawBody)>` and does not mention `PspAdapter.verifiedIgnoredContent` or the new return field. |
| E3 | Info | Kashier `verifiedButIgnored` accepts any truthy `signatureKeys`, `verifiedIgnoredContent` requires an array (null means raw-body fallback). Not reachable without a valid signature over such a value (CODE-READ). |

## Required for APPROVE

- Keep the content inside the process: the public result stays exactly `{status}`. Hand the content to the owner another way (separate method, optional callback argument, or a non-enumerable property). Stripping it only in the controller leaves other callers of the service exposed.
- Add a test that the controller answer for a verified-but-ignored delivery (real Stripe or Kashier adapter) equals `{ status: 'IGNORED' }`.
- Correct the CHANGELOG line (E2).

## Earlier findings

| Finding | Result |
|---|---|
| M3 unverified header/query text in the key | Closed. Key is the adapter-verified content; no header names or values. |
| M3-R whole-body regression | Closed. Stripe content is the raw body. |
| N1 partial-coverage collapse | Closed: decided and recorded in code comments. |
| L7 junk pushes out fixed-list headers | Closed: fixed list first, then signature-like names, then the rest. |
| L5, L6 | Still closed. |

Checked: forged deliveries still get 400 and no row; replay dedupes; ignored rows have `paymentRef` null; no new logging statement; MOCK only; no flag, gate, workflow, lockfile or schema change.

## Runs (MEASURED, own detached worktree at the exact head, offline)

- Owner spec: head 35/35; head spec on `5337b4cad` sources: 5 failed, 30 passed.
- Full unit: 420/421 suites, 5595/5597 tests. The 2 failures are in `patient-dependant-authority-op.unit.spec.ts`; the same 2 fail at `a58e92f2` (pre-existing, file untouched).
- `tsc --noEmit` rc 0; `tree-gate`, `cycle-gate`, `package-guards` OK; `own-registry` 3/3; `git diff --check a58e92f2 HEAD` clean.
- Mutants, all 5 killed: raw body instead of verified content; service drops content; guarded adapter drops content; Kashier returns raw body; Kashier skips the signature check.
- Temporary probe spec for E1: 2/2, removed, not committed.

Not verified: Marketplace suites (head unchanged) and whether Marketplace has its own caller that relays this result; hosted CI; real database; real PSP payloads.

Scope: this verdict is not an approval to enable SERVE, REMOTE or a real PSP. The earlier approval of `a58e92f2` for the inert slice stands. No IGNORED-row cap or retention yet (recorded follow-up).
