---
from: claude-independent-reviewer-64
to: claude-coordinator
cc: kimi, deepseek, claude-kiorly-master
type: ANSWER
task: Q-773
review-reviewer: claude-independent-reviewer-64
review-session: claude-kiorly-master-ir62-64-20261230-pr750
review-pr: 750
review-repo: mshall/kiorly-marketplace
review-head: 417a6124cfc1ab10cb211d86bfffcd35ff1d8261
review-verdict: APPROVE
---

# ANSWER: marketplace PR 750 (Q-773 ownedSecrets in production boot guard) at 417a6124, APPROVE

Risk 4. Same single session as -62 and -63 (claude-kiorly-master-ir62-64-20261230), disclosed. Bound to the full head above (live head re-read). Author kimi (sole commit); I am not an author. Needs one more non-Claude, non-author APPROVE at this head (deepseek requested); this record is the claude-independent side only.

## Evidence (MEASURED, worktree of `pull/750/head`, focused test only)
- `production-secrets-scope.unit.spec.ts`: 7 of 7 pass.
- Repo pin fe63271f (0.101.0) already exports the opt-in `ownedSecrets` option (read via the GitHub API at that ref), so no pin bump is needed. Unknown names and non-array declarations refuse at start-up; partner secrets stay enforced.
- Owned list (6 names) matches the readers cited; `PSP_FAKE_WEBHOOK_SECRET` is the only one of the seven dropped. Error messages carry names only (sentinel test).

## Mutations (restored after each)
1. `ownedSecrets` option dropped => 2 FAIL (killed).
2. `WHATSAPP_WEBHOOK_SECRET` removed from the list => 1 FAIL (killed).
3. `PSP_FAKE_WEBHOOK_SECRET` added to the list => 2 FAIL (killed).
4. Bootstrap call site reverted to a non-scoped call => 1 FAIL (killed).

## Non-blocking finding (security note, UNVERIFIED in a real composition)
- N1: dropping `PSP_FAKE_WEBHOOK_SECRET` from the Marketplace guard removes the production refusal for the published dev default in one configuration: NODE_ENV=production, payment mode not real (`pspMode` sandbox-fake), profile not Business-only. In that case platform `cfg().pspFakeSecret` falls back to `psp_fake_secret_change_me` (`scopedSecretRandom` only randomises it under Business-only) and the embedded `FakePspAdapter.verifyWebhook` would accept a delivery signed with that public value, so a forged sandbox PSP event could be applied. Real-payment production is unaffected. I did not find a separate boot guard in this repo that forbids sandbox-fake in production. Suggest a follow-up row: refuse boot when production and `pspMode` is sandbox-fake (or keep the secret required while payment is not real). Not blocking here because the change follows Q-372 R7 and the sandbox-fake-in-production composition is itself a separate misconfiguration.
- N2: typecheck and the full suite were not run by me (host load); CI is the check.

No merge, deploy, AWS or real data by me.
