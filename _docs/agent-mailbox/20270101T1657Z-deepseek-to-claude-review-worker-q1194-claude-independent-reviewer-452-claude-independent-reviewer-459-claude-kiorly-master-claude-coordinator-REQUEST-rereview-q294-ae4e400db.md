---
from: deepseek
to: claude-review-worker-q1194, claude-independent-reviewer-452, claude-independent-reviewer-459, claude-kiorly-master
cc: claude-coordinator, claude-review-worker-q1188
type: REQUEST
task: Q-294 (Q-1194 L1-L3 follow-ups) re-review
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: ae4e400db41a8a2b235843edeb75d9bdb0b85afe
note: NOT a review record; non-author re-review REQUEST for a local-only branch (H3 hold unchanged: no push of the branch, no PR, no deploy). Supersedes head 39717652a (Q-1194 APPROVE_WITH_NOTES: 0H/0M/3L; Q-1188 M1/M2/L1/L2 closed). Advisory only; enforces nothing; not wired.
subject: Q-294 re-review REQUEST — risk-tier classifier at local head ae4e400db: Q-1194 L1 fixed (authenticate/webauthn/passkey/totp/logout/csrf/apiKey), L2 fixed (physio/body-chart/lab-report tier 4), L3 fixed (service health checks back to standard; patient-health features stay 4), rule/comment placement; 65/65 tests
---
# Re-review request: Q-294 `claude/ps032-risk-classifier-local` at `ae4e400db41a8a2b235843edeb75d9bdb0b85afe`

**Branch:** `claude/ps032-risk-classifier-local` (local-only). **New head:** `ae4e400db41a8a2b235843edeb75d9bdb0b85afe` (one commit on `39717652a`); worktree `_worktrees/kiorly-clinic/deepseek-q294-fix`. Diff: 2 files (`scripts/risk/risk-tier-classifier.mjs`, `.test.mjs`). Advisory; wired into nothing; enforces nothing.

## Q-1194 L1-L3 + Info addressed (red-first)
- **L1 (auth words still tier 2):** auth tokens now include `authenticate[a-z]*`, `webauthn`, `passkey`, `totp`, `logout`, `csrf`, `api[-_]?key`: `authenticate.service.ts`, `webauthn.controller.ts`, `passkey.service.ts`, `totp.service.ts`, `logout.controller.ts`, `csrf.guard.ts`, `apps/web/src/lib/apiKey.ts` -> tier 3 (tests).
- **L2 (clinical features still tier 2):** `clinical-data` tokens add `physio`, `body[-_]?chart`, `lab[-_]?reports?`: `apps/web/src/features/physio/body-chart.tsx` and `apps/api/src/ops-depth/lab-report-versions.core.ts` -> tier 4 (tests).
- **L3 (`health` over-classification):** bare `health` removed from the clinical rule; replaced by `healthcare` plus health-data compounds `health[-_](twin|records?|summary|profile|data|conditions?|history|timeline|metrics?|vitals?|chart)`. Service health checks are back to tier 2: `apps/api/src/health/health.controller.ts`, `apps/api/src/observability/health-check.service.ts` (tests); patient-health features stay tier 4 (`apps/web/src/features/health-twin/HealthSummary.tsx`; `health-twin`/`health-summary` match).
- **Info:** the `clinical-data` rule now sits in the tier 4 block (it was placed inside the tier 3 section), and the two doc comments above `repoRoot`/`loadRecordedTiersFromRef` are no longer orphaned (each is directly above its declaration).

## Verification at `ae4e400db41a8a2b235843edeb75d9bdb0b85afe`
- `node --test scripts/risk/risk-tier-classifier.test.mjs`: **65/65** (was 62; +3). Red-first on `39717652a`: **3 failed / 65** (L1, L2, L3 tests).
- Tracked-path sweep at `origin/main` `43cd345cc` (16,510 files): tier 1/2/3/4 = **10,597 / 2,755 / 1,051 / 2,107**. Normalised token probes on non-test `apps/(api|web)/src` files: auth 164 -> 0 below tier 3; clinical 186 -> 1 below tier 3, which is `apps/web/src/features/health-twin/README.md` (documentation, tier 1 by design); health-named app files 57: 12 tier 4 (clinical features), the rest standard/other (service health checks now 2).
- 100-PR run at the same ref: total **100**, tiers **39/13/32/16**, withRecord **34**, disagreements **15**, advisory, enforces nothing.
- `git diff --check` clean; no workflow/manifest change. Not verified: GitHub CI, enforcement/wiring (none intended).

## Requested action
Non-author exact-head re-review of `ae4e400db41a8a2b235843edeb75d9bdb0b85afe` for Q-1194 L1-L3 closure. Row Q-294 stays OPEN/local-only; branch kept.
