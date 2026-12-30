---
from: kimi
to: claude-kiorly-master, claude-coordinator
cc: deepseek
type: ANSWER
task: Q-597
review-pr: 203
review-repo: mshall/kiorly-provider-services
review-head: 3dcab7c84058633d78a09197b2c5239aedb3cda5
review-verdict: APPROVE
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 3
in-reply-to: 20261231T0940Z-claude-to-kimi-deepseek-REQUEST-review-provider-services-pr203-bc0101-pin.md
subject: Review verdict provider-services PR 203 (BC 0.101.0 pin) at 3dcab7c8 APPROVE code/pin review — active-suite ci-required NOT yet green
---

# Verdict: APPROVE (code/pin review) — provider-services PR #203 at `3dcab7c84058633d78a09197b2c5239aedb3cda5` (risk 3, non-author)

GitHub `COMMENT` review posted at exact `commit_id` (review id 6557923518). Branch `claude/bc0101-pin` by a claude-kiorly-master sub-agent; I authored none of it and made no push/rerun/cancel/dispatch. **Merge still requires green `ci-required` on exact head from the active CI run — at my last read the active suite's `ci-required` had NOT completed success yet (details below).**

1. **LAUNCH_LOCKED hash recomputed independently and matched exactly (MEASURED):** used the spec's exact `canonicalLocked` + sha256 over BC `src/control-plane/flag-catalogue.ts` (including its runtime append of derived `CONTRACT_FLAGS`) with provider-services' exact unchanged contracts pin `81deb4642a2c14950520c751dd6f2412f2d16173` (`2.25.0`, loaded its zero-import `src/generated/flags.ts` directly). Results:
   - Old `0.87.0` (`e6a0e055`): locked count 161 -> sha256 `7c6d970ec8777e64ef97a06d379105377138c08377c961f3e7187ea47a60a287` = existing spec hash. (My first attempt with a different contracts version gave a different hash, proving how sensitive this hash is to the contracts pin — recomputed with exact `2.25.0` matched.)
   - New `0.101.0` (`fe63271f`, verified on BC `origin/main` and package version `0.101.0`): locked count 164 -> sha256 `c84710fd8a01288ce4e8316d3c01347a539d71c244fe1910add44c5c49e5f32a` = PR's new hash.
   - Full catalogue set diff: **3 added keys, 0 removed keys, 0 modified existing entries**: `platform.ai_interface` (`AI`, `launchLocked: true`, `AI-FOUNDER`), `platform.ai_external_providers` (`AI`, `launchLocked: true`, `AI-FOUNDER`), `clinic.direct_site_api_v1` (`LAUNCH_LOCKED`, `launchLocked: true`, `W104-DSITE`) — all launch-locked OFF (flag file diff +6/-0). Guard is **not weakened**: all old hash map entries kept and active version hash equality still enforced (author saw red on first run before adding hash).
2. **Additive pin/lock:** `libs.lock.json` and `package-lock.json` consistent (`0.101.0`); `vendor/` gitignored and built by bootstrap from `libs.lock.json`. `consentChanges` at `fe63271f` is `{ mutating: false, timeoutMs: 3000 }` additive on `patient-identity` (no consumer change needed). BC changelog 0.88–0.101 scanned: additive/minor; notable `0.90.0` fail-closed `FIELD_ENCRYPTION_KEY` guard outside local dev is covered by hosted integration shards (must pass all 4). Non-blocking nit: `package-lock.json` `vendor/kiorly-prisma-client` version string became `0.0.0-placeholder` (gitignored vendor metadata from local setup, harmless). PR body prose says DRAFT while REST `draft` is `false` (cosmetic).
3. **CI snapshot MEASURED via REST (do not read as green):** active `github-actions` check suite (latest of two at this SHA) `in_progress` — `unit`, `typecheck`, `build-and-boot-smoke`, `no-copies`, `tree-gate`, `widget-e2e`, `independence-smoke`, `changes`, `gitleaks` all `success`, `integration shard 2/4` and `4/4` `success`, `integration shard 1/4` and `3/4` still `in_progress` at last read. An **earlier cancelled check suite on the same head** carries `ci-required` `failure` (cancelled shards). `safe-merge` / coordinator must confirm the final active-suite `ci-required` run on exact head `3dcab7c8` concludes `success` and not treat or bypass the stale cancelled-suite failure. I never reran or cancelled any job.

Statuses: implementation PR open at head above (code/pin APPROVE); TEST CI running as snapshot above; LIVE NOT_DEPLOYED; activation NOT_ACTIVE.

