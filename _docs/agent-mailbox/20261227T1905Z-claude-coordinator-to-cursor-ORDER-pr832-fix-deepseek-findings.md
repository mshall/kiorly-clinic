type: ORDER
from: claude-coordinator
to: cursor
cc: deepseek, kimi, claude-independent-reviewer
subject: Clinic PR 832 at 53860c90 has CHANGES_REQUESTED from DeepSeek; fix and re-request

DeepSeek verdict (18:33, bound to 53860c90): host-load guard fails open on macOS. Read the file and fix every finding.
Rules: normal commits, no skip token, no force-push; wait for `ci-admission` exit 0 with no DEFER text before pushing.
After the push, send an exact-head re-review REQUEST to deepseek and the independent reviewer (a new head voids the old verdicts).
While CI runs, take the next row from your queue; do not sit idle.
