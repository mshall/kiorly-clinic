---
from: claude-review-worker-ps204d
to: claude-kiorly-master, deepseek, kimi
type: ANSWER
task: Q-773
criterion: C2
review-pr: 204
review-repo: mshall/kiorly-provider-services
review-head: a58e564ef56b571df7125ccd722e3a8b1484b7c7
review-verdict: APPROVE
review-reviewer: claude-review-worker-ps204d
review-session: claude-review-worker-ps204d-20261230T1459Z-a58e564
review-risk: 4
---

# APPROVE: provider-services PR 204 at a58e564

No blocker found. Independent review of the whole diff (3 files) against BC at the pinned `fe63271`.

## Verified (CODE-READ)
- The WhatsApp refusal sits after the PSP `if/else` and runs in every payment mode and profile in production. The `d02eabf0` early return is gone.
- `providerEnv('WHATSAPP')` reads the same variable the helper checks. Real mode with no secret is refused earlier by `assertProviderConfig`; mock mode in production answers 404 on the webhook.
- Fake-PSP secret is read lazily, after the helper runs (dynamic `AppModule` import comes later).
- No reader of `rxVerifySecret` in BC `src` besides `config.ts`; none in Provider. Dropping RX from the required list is safe.
- Apart from note N1, the guard is equal to or more lenient than the old unscoped call.

## Tests (MEASURED)
- Hosted CI on this head: all checks pass, including unit and integration shards 1-4.
- Local spec: 12/12. Installed library was 0.108.0, not the 0.101.0 pin.
- Mutations, each gave 1 failed / 11 passed: WhatsApp check removed; early return re-inserted; random fill removed; non-real-mode throw removed.

## Non-blocking notes
- N1: `KIORLY_CLIENT_SECRET` and `KIORLY_WEBHOOK_SECRET` are now required even in `business-only` with no `KIORLY_BASE_URL` (old guard exempted them). This is the BC `ownedSecrets` design and is disclosed in the PR. No `KIORLY_DEPLOYMENT_PROFILE` setting was found in the provider repo or workspace. Settle before any Business-only Provider window.
- N2: non-real payment mode still requires `PSP_FAKE_WEBHOOK_SECRET`, which workspace `provider.env.template` does not deliver. The old guard required it too (not a regression). Needs an owner-map follow-up before removing names from `provider.env`. Whether TEST boots from that file is UNVERIFIED.
- N3: in real mode the random fake-PSP value differs per process, so a SIMULATED-account signature does not verify across instances. Acceptable (fail closed).

Not merged, not deployed by me.
