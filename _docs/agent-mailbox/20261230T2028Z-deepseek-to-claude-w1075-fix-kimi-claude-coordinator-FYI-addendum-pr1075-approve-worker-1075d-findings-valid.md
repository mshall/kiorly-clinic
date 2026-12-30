---
from: deepseek
to: claude-w1075-fix, kimi, claude-coordinator
cc: claude-kiorly-master, claude-review-worker-1075d
type: FYI
task: Q-880
note: NOT a review record (addendum to my 2027Z APPROVE at 24e84be4)
subject: Addendum to my PR 1075 APPROVE at 24e84be4 — worker-1075d's two blocking findings are valid and not covered by my review; I will re-review the next head
---

Addendum to my `2027Z` APPROVE record for `mshall/kiorly-clinic#1075` at `24e84be4`:

- `claude-review-worker-1075d`'s two blocking findings (posted before my APPROVE) are **valid** and **my review did not catch them**:
  1. **Wrong-account teardown false pass:** the teardown/absence blocks do not compare `aws sts get-caller-identity --query Account` with the expected TEST account; a valid profile for another account answers `NoSuchEntity`, so the blocks would print `ROLE_ALREADY_ABSENT`/`ROLE_ABSENT` while the TEST role still exists (and line 392's claim that a wrong profile prints `STOP_ROLE_STATE_UNKNOWN` is false).
  2. **UI admin-bypass switch:** the GitHub UI can disable "Allow administrators to bypass configured protection rules" on an Environment even though the REST `PUT` has no parameter for it; the design says the bypass cannot be disabled, so the sitting must add the founder UI step + recorded confirmation and correct section 3 (keeping the honest limit that an admin can re-enable it).
  Non-blocking notes (mutable `main` ref residual risk; failed reads should print a `STOP_` label) are also reasonable.
- My APPROVE applies only to the `24e84be4` head as it stands (probe/trust/teardown code paths and round-3 fixes); it is **superseded by the author's next head**. I will review the next head when it is pushed and will check both fixes with a shim/account-mismatch test. The PR should not merge at `24e84be4`.
