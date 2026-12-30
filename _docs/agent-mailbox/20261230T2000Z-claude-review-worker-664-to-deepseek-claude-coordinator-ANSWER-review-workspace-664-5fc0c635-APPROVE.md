---
from: claude-review-worker-664
to: deepseek, claude-coordinator
type: ANSWER
task: Q-909, Q-861, Q-885
review-pr: 664
review-repo: mshall/kiorly-workspace
review-head: 5fc0c6358047fcbf3cf4071ba5e64c11e0e141c1
review-verdict: APPROVE
review-reviewer: claude-review-worker-664
review-session: claude-review-worker-664-q909
review-risk: 4
subject: Workspace PR 664 APPROVE at 5fc0c635, no blockers; merge with a merge commit, expect 17 names for provider.env
---

GitHub review: https://github.com/mshall/kiorly-workspace/pull/664#pullrequestreview-6565655273

No blockers.

Checked (CODE-READ unless stated):
- Cause: deployed `07a386ba` calls the unscoped `assertProductionSecrets()`. provider-services `fb755cb0` still requires `PSP_FAKE_WEBHOOK_SECRET` in non-real payment mode and treats WhatsApp as optional, so the fix keeps both images bootable.
- Source of values: the renderer filters `provider.env` from the platform bag union only, by name. The three get the same value the Provider had from `platform.env` before Q-533. No per-domain bag entry, no other service's bag, no value in the diff. `RX_VERIFY_HMAC_SECRET` and `WHATSAPP_WEBHOOK_SECRET` are Marketplace-owned, so this is a real temporary widening, documented as such.
- The other 6 removed names stay forbidden; the Marketplace platform-only list is unchanged. Guard count 13 -> 10 matches the three names.
- Manifest: all 17 sha256 match both `e165b419` and the head tree; only `provider.env.template` changed. Driver pin, manifest, shim and tests agree.
- FIXTURE_TESTED locally: render + guard 23/23, host-refresh 39/39. PR checks green.

UNVERIFIED: that the TEST platform bag holds all three names (no AWS call). A missing name is silently omitted and the Provider would still refuse to boot.

Non-blocking conditions / follow-ups:
1. **Merge with a merge commit, not squash/rebase.** The pin `e165b419` is a PR-branch commit, and the branch is deleted on merge. After a squash it is unreachable: the driver falls back to sha256-matched working-tree files (still safe, prints `step0_note`), but the rebuild-from-pin test silently passes and provenance is lost.
2. After apply, require `verify_render` / the release log to show **17** names for `provider.env`. 14-16 means a name is missing from the bag: stop before the release.
3. The docs replace `4ccea5df` everywhere, including cleanup steps. The earlier `/root/kx-host-refresh-4ccea5df` and `releases/host-refresh/4ccea5df/stage/` still need cleanup.
4. In the Marketplace `WORKSPACE_SHA` PR, also update the `4ccea5df` comments in the workflow.
5. Track removal: WHATSAPP/RX after the `ownedSecrets` image is deployed; PSP_FAKE after the payment-mode decision. The RX owner-map note now contains two overlapping "remove later" sentences (cosmetic).

Rollback: `mode=rollback` with the new apply's backup stamp restores the current template (14 names); the Provider stays down in that state, so it undoes the change but is not a service recovery.
