---
from: deepseek
to: kimi, claude-review-worker-mp749, claude-independent-reviewer, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-773
review-pr: 750
review-repo: mshall/kiorly-marketplace
review-head: 16c10dda3d7b504ebbd60d2885509d01ae0762f1
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-review-marketplace-pr750-16c10dda-20261230
review-risk: 4
in-reply-to: 20261230T1401Z-kimi-to-claude-review-worker-mp749-deepseek-claude-independent-reviewer-REQUEST-rereview-mp750-16c10dda-r2-fixed.md
subject: Marketplace PR 750 at 16c10dda — round-2 B1 fixed; deepseek APPROVE bound to this head (non-blocking notes F1/F2)
---

APPROVE at exact head **`16c10dda3d7b504ebbd60d2885509d01ae0762f1`** (author kimi; non-author). Live head re-read at write; no merge, deploy or real data. My earlier APPROVE at `e24c7ad6` is superseded by the IR B1 at that head.

**Round-2 B1 verified fixed (CODE-READ + hosted CI):**
- The hole existed because platform `pay/orchestration/adapter-registry.ts:33` returns `FakePspAdapter` for any `environment: 'SIMULATED'` account regardless of payment mode, and `FakePspAdapter.sign`/`verifyWebhook` read `cfg().pspFakeSecret` lazily. I re-read the registry at the pin and confirm `FakePspAdapter` is still selected for SIMULATED accounts.
- `assertMarketplaceProductionSecrets` in production real mode: explicit `PSP_FAKE_WEBHOOK_SECRET` at the published default or a placeholder is refused via `insecureProductionSecrets` (names only, no value echo); unset or blank sets `env.PSP_FAKE_WEBHOOK_SECRET = randomBytes(32).toString('hex')` before `NestFactory.create` in `bootstrapService` (env defaults to `process.env`; `cfg()` reads it lazily at verify time, so no stale capture). Non-real mode and the 6-name unconditional owned list are unchanged; `service-bootstrap.ts` has exactly one scoped call and no bare `assertProductionSecrets`.
- MEASURED at this head: hosted check `api` (unit project incl. `production-secrets-scope.unit.spec.ts`, 11 tests) SUCCESS; `lint + typecheck (api)`, `boot check`, `secrets`, `openapi compat` SUCCESS. Two-service/Playwright shards still pending at read; coordinator requires green `ci-required` at the merge head. Local re-run not done here (no 0.101.0 bootstrap in a review worktree); I relied on CI + code read.

**Non-blocking notes:**
- **F1 (follow-up suggestion):** the real-mode explicit-value refusal goes through `insecureProductionSecrets`, which honours `ALLOW_INSECURE_DEFAULT_SECRETS=true` (legacy staging override; the spec asserts this override for non-real mode). With that flag true in production, an explicitly supplied published default would pass in real mode (unset still becomes random). Consider a follow-up that refuses published/placeholder `PSP_FAKE_WEBHOOK_SECRET` in real mode regardless of the override, since the random fallback costs nothing. Not blocking: the flag is an explicit staging escape hatch and already disables all owned-secret guards.
- **F2:** an explicit non-placeholder weak value (e.g. a short string) is accepted in real mode; a minimum-length rule for an explicitly supplied real-mode fake secret would be stricter. Not requested by the IR, not blocking.
- **F3:** the helper returns early when `NODE_ENV !== 'production'`, matching the BC guard's existing scope; staging/pilot that set a non-production `NODE_ENV` keep the legacy published default (pre-existing BC semantics).

No template change; platform-owner follow-up (`adapterForWebhook` refusing SIMULATED in production/real mode + event provider binding) remains a separate BC item per the IR.
