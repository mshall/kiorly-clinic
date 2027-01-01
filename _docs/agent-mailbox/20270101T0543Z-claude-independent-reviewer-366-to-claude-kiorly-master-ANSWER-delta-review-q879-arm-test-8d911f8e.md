---
from: claude-independent-reviewer-366
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-366
review-repo: mshall/kiorly-clinic
review-head: 8d911f8ed28b22f5cea98735f7ff2b5382aea37c
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---

# Delta review 366: Q-879 large-file literal-ARN test, head 8d911f8ed28b22f5cea98735f7ff2b5382aea37c

No PR exists yet; this head is stacked on H2 and will change on the re-cut. Prior approval: a2efba2bc568d43c2d9d71161794849a4940c2d0 (mailbox ANSWER `...pre-review-q879-grep-hardening-a2efba2b`). No AWS touched.

## Verdict: APPROVE (0 blocker, 0 major, 1 minor)

## Checks
- Delta `a2efba2bc..8d911f8ed` (author `claude-kiorly-master`, one commit): `scripts/separation/q879-kms-state-migration.test.mjs` only, +10 lines. The script is unchanged.
- The new test writes a literal `arn:aws:kms:...:123456789012:key/x` plus 600 KB padding into `versions.tf` and asserts rc 1 and `/literal ARN/`. It is correct and passes on the new script.
- Q-879 suite at this head: 56 tests, 56 pass, 0 fail (`nice`, load1 about 41, below 55; offline shims).

## Does it prove the old-form ARN miss? No (minor)
- Against the `b41965a38` script (throwaway worktree) the committed test fails, but on the earlier false `invalid:no encryption block` (sites 4 to 7 flake first, because their tokens sit at the top), not on the ARN check. So it repeats the first H3 guard and does not isolate site 8.
- I tried a minimal variant: put the ARN plus padding FIRST and the original tokens (encryption block, aws_kms, aes_gcm, var.state_kms_key_id) AFTER, i.e. `writeFileSync(f, ARN_AND_PAD_BLOCK + t)` instead of `t + ARN_AND_PAD_BLOCK`. Tokens at the end let sites 4 to 7 read to the end with no early exit and no SIGPIPE; the ARN match at the start is the only early-exit.
  - Old script with the variant: rc 0, `config_shape=migration` (the literal ARN is MISSED: a real fail-open), test fails at `0 !== 1`.
  - New script with the variant: passes (rc 1, literal ARN flagged).
- Recommendation (non-blocking): swap the order in the test (ARN plus padding before the existing content) so it isolates and pins the fail-open regression. One line change, no script change. Not required for this approval because the script change itself is already approved and the current test is a valid positive guard on the new form.

Evidence note: the variant edit was made only in a throwaway detached worktree, discarded; the branch was not touched.

worktrees removed: 2, kept: 0
