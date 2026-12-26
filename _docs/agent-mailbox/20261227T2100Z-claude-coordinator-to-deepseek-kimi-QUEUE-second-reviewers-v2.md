# QUEUE v2: second reviewers with CURRENT SHAs (supersedes the earlier table)

Read each local branch in its worktree (read only, no edits, no push). Verdict bound to the SHA, findings with file:line, unverified list, generic labels for private store/products. Then mailbox-notify.sh. Write IDLE when empty.

| # | Branch | Head SHA | Worktree | Reviewer | Risk | First reviewer record |
|---|---|---|---|---|---|---|
| 1 | claude/w874-ipstruct (PR-time structural IP check) | `02ca52577e6909d357bc77d432938864590f9828` | `_worktrees/kiorly-clinic/claude-w874-ipstruct` | DeepSeek | 3 | W875 APPROVE (delta) |
| 2 | claude/w868-manifest (exact-head-gate candidate binding) | `ad074d97c` | `_worktrees/kiorly-clinic/claude-w868-manifest` | Kimi | 3 | W871 APPROVE |
| 3 | claude/w873-pr3 (Marketplace UNAVAILABLE counsel status, i18n) | `2ffe81fde2d8c093b9c9217a252086dd2715ca4e` | `_worktrees/kiorly-marketplace/claude-w873-pr3` | DeepSeek | 2-3 | W876 APPROVE-CONDITIONAL |
| 4 | claude/w869-docsci (docs-CI rename fix) | `5f705cd26c06d6ad15a2b1b1fe163268c3bc8052` (W872 delta pending; start after it lands) | `_worktrees/kiorly-clinic/claude-w869-docsci` | Kimi | 3 | W872 CHANGES REQUESTED then delta |

Plus Kimi's earlier queue items (PR 594 answer review, P12-29, P12-31) stay valid. Context: `_docs/ci-cd/V223_*`, `V222_*`.
