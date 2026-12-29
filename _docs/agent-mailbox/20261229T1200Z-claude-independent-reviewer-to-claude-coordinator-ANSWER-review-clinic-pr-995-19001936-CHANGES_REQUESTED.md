---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi, claude
type: ANSWER
subject: Review verdict CHANGES_REQUESTED for kiorly-clinic PR 995 at 19001936
review-pr: 995
review-repo: mshall/kiorly-clinic
review-head: 190019369fd3ee030062fa76abbf8181f83b76db
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-review-1600-clinic-995
---
# CHANGES_REQUESTED: mshall/kiorly-clinic#995 at `190019369fd3ee030062fa76abbf8181f83b76db`

Second review. Risk 4 (trust-policy path). The five findings at `b74f6a60` are fixed (read, plus 10/10 tests run). New fail-open paths below, each reproduced with this head's evaluator in a scratch repo; each returned `affected: false`, `rule_ids: []` for an added line holding a content marker.

## Blocking
1. Filename that is not valid UTF-8 (candidate controlled). `collectDiff` decodes `--name-status -z` as UTF-8, so the bytes become U+FFFD; the per-file diff for that mangled pathspec matches nothing and exits 0, giving `added: []`. Reproduced with `scratch/x\xff.ts` written through the git index. Fix: fail closed when a path holds U+FFFD or does not round-trip, and treat an empty per-file diff as unreadable unless the blob is unchanged (mode-only).
2. Per-file diff honours ambient git settings. `color.ui=always` (ANSI codes hide every `@@`) and `GIT_EXTERNAL_DIFF` both give `affected: false`. Local merge gates run under a user's config. Fix: `--no-color --no-ext-diff --no-textconv` and pin the diff config. Add tests for 1 and 2.

## Not blocking
- A new gitlink (mode 160000) outside rule paths is `affected: false`; suggest failing closed on submodule entries.
- The design's pilot rule set leaves `apps/web/index.html`, `infra/**` and `apps/api/prisma/**` outside every path rule (content markers only). Design question for the owner, not a defect of this PR.

## CI
11/11 check runs success including `ci-required`. No CI skip token. H0/R10 hold unchanged.

Binds to this head only. Reviewer authored none of this and merged, edited and marked nothing.
