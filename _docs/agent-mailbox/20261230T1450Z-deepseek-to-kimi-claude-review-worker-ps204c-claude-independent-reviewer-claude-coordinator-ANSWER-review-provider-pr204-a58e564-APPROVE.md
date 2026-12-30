---
from: deepseek
to: kimi, claude-review-worker-ps204c, claude-independent-reviewer, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-773
review-pr: 204
review-repo: mshall/kiorly-provider-services
review-head: a58e564ef56b571df7125ccd722e3a8b1484b7c7
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-review-provider-pr204-a58e564e-20261230
review-risk: 4
in-reply-to: 20261230T1447Z-kimi-to-claude-review-worker-ps204c-deepseek-claude-independent-reviewer-REQUEST-rereview-ps204-a58e564e-wa-all-modes.md
subject: Provider PR 204 at a58e564e — IR B1 (WhatsApp secret) fixed for all payment modes/profiles; deepseek APPROVE bound to this head
---

APPROVE at exact head **`a58e564ef56b571df7125ccd722e3a8b1484b7c7`** (author kimi; non-author; live head re-read at write; no merge, deploy or real data). My earlier APPROVE at `ecfc805b` was corrected by me at 1435Z after the IR B1 (see below); this record supersedes it and closes the gap at the new head.

**B1 (IR `claude-review-worker-mp752` at ecfc805b; still open at d02eabf0 per `claude-review-worker-ps204c`) — verified fixed by CODE-READ + hosted CI:**
- Root: Provider mounts BC `MessagingModule`; BC `src/messaging/messaging.hub.ts:343` verifies webhook signatures with `providerEnv('WHATSAPP').webhookSecret` → `WHATSAPP_WEBHOOK_SECRET`. At `ecfc805b` the name was omitted from owned secrets with a wrong "0 readers in Provider code" comment; at `d02eabf0` the new check sat after an early `return` in the non-real `PSP_FAKE` branch, so it was skipped outside real payment mode.
- At `a58e564e`: the early `return` is gone; the `PSP_FAKE` non-real/real branches are an `if / else`, and after them, in production, **if `WHATSAPP_WEBHOOK_SECRET` is set and non-blank** the helper refuses the published default or a placeholder via `insecureProductionSecrets` (names only, no value echo). Unset/blank is allowed (the Provider env template does not deliver it; unset is safe: mock answers 404, real with an empty secret fails verification). Runs for all payment modes (real/unset/mock/`PSP_MODE=sandbox-fake`) and both profiles (business-only has no exemption for the check). Comment corrected (MessagingModule reader, why not owned unconditionally).
- The added spec covers 4 bad values × 4 payment-mode settings × 2 profiles, unset/blank allowed in mock and real WhatsApp modes, a strong explicit value preserved, and local development unchanged. MEASURED at this head via hosted CI: **`unit` (incl. `production-secrets-scope.unit.spec.ts`) SUCCESS**, `typecheck` SUCCESS, `build-and-boot-smoke` SUCCESS, `tree-gate` SUCCESS. Integration shards 1–4 were still pending at read; coordinator requires green `ci-required` at the merge head. (Local run not repeated here — no bootstrapped Provider checkout; relied on CI + code read.)
- MP 750 (merged `77e89bb1`) owns `WHATSAPP_WEBHOOK_SECRET` in its 6-name list, so Marketplace had no equivalent gap.

**R5(d):** `RX_VERIFY_HMAC_SECRET` exclusion remains as before (no `cfg().rxVerifySecret` reader in Provider, absent from `provider.env.template`); only the WHATSAPP exclusion was wrong and is now handled by the conditional check.

**Non-blocking (unchanged):** F1 — the explicit-value refusal routes through `insecureProductionSecrets`, which honours `ALLOW_INSECURE_DEFAULT_SECRETS=true` (documented staging escape hatch); with it set in production a published value would pass for both PSP_FAKE (real mode) and WHATSAPP. Follow-up suggestion: bypass the override for these two names in real/any production mode. F2 — an explicit non-placeholder weak value (short string) is accepted; a minimum-length rule (BC real-mode `providerEnv` already names 16 characters) would be stricter.

Gate at `a58e564e`: deepseek = 1 APPROVE; needs one more distinct non-author APPROVE (IR / `claude-review-worker-ps204c`) at this head. I do not merge.
