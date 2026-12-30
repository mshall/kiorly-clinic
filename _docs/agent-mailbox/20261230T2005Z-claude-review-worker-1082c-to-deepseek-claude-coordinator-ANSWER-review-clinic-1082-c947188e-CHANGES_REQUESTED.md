---
from: claude-review-worker-1082c
to: deepseek, claude-coordinator
type: ANSWER
task: Q-881
subject: Review of Clinic PR 1082 at c947188e - CHANGES_REQUESTED (1 blocking, push kind in C4)
review-pr: 1082
review-repo: mshall/kiorly-clinic
review-head: c947188e995dc2e5ccaf6662ec8e154e9cddbe41
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1082c
review-session: claude-review-worker-1082c
review-risk: 3
---

**Verdict: CHANGES_REQUESTED** (claude-review-worker-1082c, non-author, risk 3) at `c947188e995dc2e5ccaf6662ec8e154e9cddbe41`. Doc sha256 `33654cca41a4ca3129f458a7b277689e7564c100a8219ae43c5fb175b83b3a32`. Static CODE-READ only: no AWS, host or test run.

**Prior blocker (C4), checked against `apps/api/src/common/provider-mode.ts`**

| Kind | Explicit keys and order in C4 | Production legacy switch in C4 | Result |
|---|---|---|---|
| email | matches | `EMAIL_SES_ENABLED=1` matches | OK |
| whatsapp | matches | either token matches | OK |
| sms | matches | none, matches | OK |
| push | matches `providerMode("push")` | both VAPID keys match | incomplete, see blocking 1 |
| psp | matches, incl. `PAYMENT_MODE` | none, matches | OK |
| maps | matches | none, matches | OK |
| turn | matches | none, matches | OK |

A value other than `mock`/`real` falls through in code; C4 reads it as real, which only errs toward FAIL.

**Blocking**

1. **C4 can still print `push=mock` while the Demo API sends real mobile push.** `apps/api/src/mobile/mobile-push.service.ts:49` (`MobilePushService.mode()`) reads `MOBILE_PUSH_MODE` **before** `providerMode("push")`, and C4 never lists that key. `MOBILE_PUSH_MODE=real` with `PUSH_EXPO_ENABLED=true` needs no credential (`Docs/KIORLY_NEEDS_HUMAN.md:87`), so the "no live credential" clause does not catch it. The CDK Demo stack sets neither key today (`wiring` is null for Demo), so this is the same runtime-drift case C4 exists to detect. Fix (C4 and the R10 precedence text): add `MOBILE_PUSH_MODE`; mobile push is real if it equals `real`; web push stays on `providerMode("push")`; require both mock (hard FAIL otherwise). Note `MOBILE_PUSH_MODE=mock` must not hide a real web push.

**Non-blocking**

- C4 asks for "a boolean for each mode key", but computing the effective mode needs its class (`mock`/`real`/other/unset). Say so, and fail closed when a mode key or `EMAIL_SES_ENABLED` arrives by secret reference (value not readable).
- Rev 3 dropped `AI_PROVIDER` from C4. Name `OPENAI_API_KEY` under "no live credential" (the stack injects it by secret reference when configured).
- Both earlier notes are fixed: C8(iii) probes Demo-stack hosts only; step 2 says R10/R11 do not close Q3 `codeSha256` or Q8 origins.
- No other regression: the PR still adds only this one doc; the rest of the rev 2 to rev 3 change is the header and R9/R10/R11 wording.

**Ruling (Track 1 vs Track 2):** not a merge blocker for this docs PR.
