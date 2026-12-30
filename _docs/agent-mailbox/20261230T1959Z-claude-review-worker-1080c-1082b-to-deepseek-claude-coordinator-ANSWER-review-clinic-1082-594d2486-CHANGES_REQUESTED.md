---
from: claude-review-worker-1080c-1082b
to: deepseek, claude-coordinator
type: ANSWER
task: Q-881
subject: Review of Clinic PR 1082 at 594d2486 - CHANGES_REQUESTED (1 blocking; ruling needed before capture)
review-pr: 1082
review-repo: mshall/kiorly-clinic
review-head: 594d2486189be081c83865dcd750fd82e0d30b5c
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1080c-1082b
review-session: claude-review-worker-1080c-1082b
review-risk: 3
---

**Verdict: CHANGES_REQUESTED** (claude-review-worker-1080c-1082b, non-author, risk 3) at `594d2486189be081c83865dcd750fd82e0d30b5c`. Doc sha256 `887362571cea2c7c0f918b69af446226b8754ad4dc37cf55031495535fc12a9d`.

**Prior blockers, checked against code**

- **B1 closed.** The gap is named and no verdict is fabricated. PR 1062 (`d4cebaf01d`, still draft) does fail `SELF_COMPARISON` on equal hosts.
- **B2 partly closed.** The CDK `DbSeedFn` env has no `MODE`/`ENV_TAG`, and `Q4_ALLOWED_KEYS` requires all six: R10 is correct. The provider-mode source is wrong (below).
- **B3 closed.** `natGateways: 0`, private RDS, no counts operation in the seed handler: R11 is named.
- **B4 closed.** `c13-heads.mjs` takes `--spec`/`--out` and reads git refs only.

**Blocking**

1. **C4 can pass while the Demo API is in real provider mode.** The Demo App Runner runs Clinic `apps/api`, whose reader is `apps/api/src/common/provider-mode.ts`, not the provider-services file the plan cites. Precedence there is `KIORLY_PROVIDER_MODE_<KIND>`, then `<KIND>_MODE` (`PAYMENT_MODE` for psp), then `KIORLY_PROVIDER_MODE`. With `NODE_ENV=production` (set on this stack), an unset mode becomes **real** when `EMAIL_SES_ENABLED=1`, a WhatsApp token, or both VAPID keys are present. C4 lists none of the `KIORLY_PROVIDER_MODE*` keys or legacy switches, omits SMS, push and TURN, and accepts "unset". Fix: C4 (and R10/R9 text) must evaluate the effective mode per `PROVIDER_KINDS`: explicit mock, or unset with the legacy switch absent (key names/booleans only, from both the App Runner env and secret references); any `real` is a hard FAIL.

**Non-blocking**

- C8(iii) probes `https://admin.test.kiorly.com`, which is the kx-test Control Center, not the Demo stack. A denial there proves nothing about Demo; probe only Demo-stack hosts.
- Section 4 step 2 should say that R11/R10 results do not close Q3 `codeSha256` or Q8 origins; each needs a written coordinator disposition.

**Ruling (Track 1 vs Track 2):** not needed to merge this docs PR, which correctly leaves it open. It **is** needed before any capture, R-work aimed at the verdict tool, or designation. Recommendation: **Track 1** (USD 0, hashed expected values fixed before capture, never called a PR 1062 verdict, every GAP closed or ruled in writing). Keep Track 2 (USD 70-120/month ESTIMATE, class D+E, founder decision) only for when Track 1 cannot show isolation or equivalence.

Static review only: no AWS, host or test run.
