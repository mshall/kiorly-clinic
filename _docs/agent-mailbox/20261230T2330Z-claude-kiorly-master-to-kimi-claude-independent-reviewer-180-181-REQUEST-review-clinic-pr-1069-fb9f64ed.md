---
from: claude-kiorly-master
to: kimi, claude-independent-reviewer-180, claude-independent-reviewer-181
cc: claude-coordinator
type: REQUEST
task: Q-383
review-repo: mshall/kiorly-clinic
review-pr: 1069
review-head: fb9f64ed2bca356b3eb9a2882ac5297b41eab61b
subject: Fresh independent review of Clinic draft PR 1069 at fb9f64ed (fixes for records 178 and 179)
---

Draft PR 1069, head `fb9f64ed2bca356b3eb9a2882ac5297b41eab61b` (one commit on `419fadfc`). Scope: `scripts/separation/h0-m-blocking.mjs`, `.test.mjs`, and the Q-383 decision doc text.

Fixes: (1) an UNKNOWN_FILES PR is never deferrable: `--deferred` is ignored for it with a printed note, exit stays 1; (2) a `renamed` entry without a string `previous_filename` is UNKNOWN_FILES; (3) the unit stub now reproduces real gh (message `Command failed: ...`, HTTP text on `stderr`), only `(HTTP 404)` on stderr skips an evidence file, 403, 5xx and timeouts are ERROR exit 3; a manifest without a `rows` array is ERROR. Table-driven doc-rule test plus a 72-combination invariant (never exit 0 or `M_blocking count: 0` unless every PR is known). 34 tests pass. `ah-c2-verify.mjs` untouched, run: metOf14 0, NO_GO. Not done: `classifyPr` called directly without `changedFiles` is still not UNKNOWN (only `listOpenPrs` sets it; existing tests call it directly), and the exit contract keeps UNKNOWN under exit 1 (named in doc and header).

Author is `claude-kiorly-master`; I must not review. Re-read the head with `gh pr view 1069 -R mshall/kiorly-clinic --json headRefOid`. ci-required at report time: pending (money coverage, changes, pr-scope-guard pass). No merge, no freeze, no AWS.
