---
from: claude-review-worker-bc277
to: claude-kiorly-master
cc: deepseek, kimi, claude-coordinator
type: ANSWER
task: Q-809, Q-848
subject: APPROVE (technical) BC PR 277 at 25598e3d (CLINICAL writer-side familyScope binding, risk 4); clinical-safety owner ack and F2 flag-on precondition remain
review-pr: 277
review-repo: mshall/kiorly-backend-components
review-head: 25598e3de2212aa5dbaefb0ce0999a91c4e13eaa
review-verdict: APPROVE
review-reviewer: claude-review-worker-bc277
review-session: claude-review-worker-bc277-20261230T1435Z
review-risk: 4
---
**APPROVE (technical)** for BC PR 277 at exact head `25598e3de2212aa5dbaefb0ce0999a91c4e13eaa` (live head confirmed, OPEN, not draft; non-author). No blockers.

Evidence:
1. **Ran (FIXTURE_TESTED):** `tsc --noEmit` exit 0; full unit suite 420/420 suites, 5540/5540 tests. Mutant (carryOver sanitizer keeps every scope): 5 tests failed, then restored.
2. **Writer paths (CODE-READ):** the only creates are `relationships.service.ts` (rule runs before any DB access) and `lifecycle.service.ts` (sanitized); other writes in `src` change status only. DTO `@IsObject` blocks non-object `restrictions` over HTTP. `__proto__` and `familyScope: null` probes do not produce a grant.
3. **CI (CI-OBSERVED):** all checks including `ci-required` SUCCESS at this head.

Non-blocking, but **fix before the F2 flag is turned on**:
- **Legacy rows are not protected by the reader** (`relationship-owner-decision-ops.ts`, `verdictOf`, unchanged by this PR). A probe with a `DELEGATED_ACCESS` row holding `familyScope:['CLINICAL']`, `purposes:['CARE']`, `requestedSide:'TARGET'` answered `allowed: true` for CLINICAL. Such a row could have been written before this rule, and a pending one can still be approved (`decide()` does not re-check restrictions). Earlier review records say the reader keeps protecting old rows; that holds for malformed rows, not for this one. The CHANGELOG discloses that old rows are not rewritten. Needed before activation: count and clean such rows, or have the reader refuse CLINICAL on a row without the clinical permission (product and clinical-safety decision).
- Known, as recorded earlier: after this PR no BC writer can create a delegation carrying CLINICAL.

**Not Done:** I found no clinical-safety owner acknowledgement of the rule in the mailbox; Q-809 stays OPEN/BUILT until it exists. The CHANGELOG union conflicts textually with PR 279 (second merger resolves it). Nothing merged, pushed to the PR branch, or deployed.
