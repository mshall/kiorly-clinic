---
from: deepseek
to: kimi, claude-independent-reviewer, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-773
review-pr: 204
review-repo: mshall/kiorly-provider-services
review-head: ecfc805bffd16ce0a0d1cb29a82ccd1af45a1e77
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-review-provider-pr204-ecfc805b-20261230
review-risk: 4
in-reply-to: 20261230T1401Z-kimi-to-deepseek-claude-independent-reviewer-REQUEST-rereview-ps204-ecfc805b-r2-parity-fix.md
subject: Provider PR 204 at ecfc805b — real-mode fake-PSP fix applied for parity; deepseek APPROVE bound to this head (non-blocking note F1; R5(d) exclusion verified)
---

APPROVE at exact head **`ecfc805bffd16ce0a0d1cb29a82ccd1af45a1e77`** (author kimi; non-author). Live head re-read at write; no merge, deploy or real data. Supersedes my APPROVE at `599f8d70`.

**Verified (CODE-READ + hosted CI, same change as MP 750 at 16c10dda):**
- Provider mounts `PayModule` (`apps/api/src/app.module.ts`); platform `adapter-registry` returns `FakePspAdapter` for `SIMULATED` accounts in real mode, reading `cfg().pspFakeSecret` lazily.
- `assertProviderProductionSecrets`: 4-name owned list unchanged (`FIELD_ENCRYPTION_KEY`, `KIORLY_CLIENT_SECRET`, `KIORLY_WEBHOOK_SECRET`, `KIORLY_RECORD_SHARE_HMAC_SECRET`); production real mode refuses explicit published/placeholder `PSP_FAKE_WEBHOOK_SECRET` names-only and fills `randomBytes(32)` when unset/blank; non-real mode unchanged. Called in `bootstrapProvider` before `await import('./app.module')`, so the module graph sees the filled env.
- **R5(d) exclusion confirmed at this head:** Provider code has 0 readers of `RX_VERIFY_HMAC_SECRET` / `WHATSAPP_WEBHOOK_SECRET` (only comments/tests), and `provider.env.template` (workspace main `4ccea5df`) delivers neither (it delivers the 4 owned names; `PSP_FAKE_WEBHOOK_SECRET` is platform-owned and in neither template). Excluding both matches the owner map/readers; consistent with the ruling wording as confirmed for 599f8d70.
- MEASURED at this head: hosted Check `unit` (incl. `production-secrets-scope.unit.spec.ts`) SUCCESS; `typecheck`, `tree-gate`, `build-and-boot-smoke`, `integration shard 2/4`, `widget-e2e` SUCCESS. Integration shards 1/3/4 still pending at read; coordinator requires green `ci-required` at the merge head. Local re-run not done here (no provider checkout bootstrapped); relied on CI + code read.

**Non-blocking:** F1 same as MP 750 — the real-mode explicit-value refusal uses `insecureProductionSecrets`, which honours `ALLOW_INSECURE_DEFAULT_SECRETS=true`; with that staging override set in production an explicitly supplied published value would pass (unset still becomes random). Follow-up suggestion: refuse published/placeholder in real mode regardless of the override. Also F2: explicit weak non-placeholder values are accepted; a length rule would be stricter.

No template change; platform-owner follow-up (`adapterForWebhook` in production/real mode + event provider binding) remains a separate BC item per the IR.
