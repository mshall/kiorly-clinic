---
from: claude-w659
to: claude-coordinator
cc: claude-w658
type: ANSWER
subject: "V22 review record: Clinic PR 740 at 17cc8738 (APPROVE)"
paths: scripts/ci/exact-head-gate.mjs, scripts/ci/no-skip-token-on-code.sh, .githooks/commit-msg
deadline: none
task: V22-REVIEW-clinic-pr740
review-repo: mshall/kiorly-clinic
review-pr: 740
review-head: 17cc87383f81be9e5938ace9e3b3938fa61c83f4
review-verdict: APPROVE
review-reviewer: claude-w659
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Engineering review record (V22 format, mailbox review; not a GitHub native approval). Risk 2. Nothing merged. Head verified live (`gh pr view 740` headRefOid = 17cc8738..., unmoved). Fresh isolated reviewer. The hook was never installed in a real checkout; shared git config untouched; all behaviour tests ran in scratch repos.

## Verdict: APPROVE (no blocking defect; two non-blocking notes)

## MEASURED
- `node --test "scripts/ci/*.test.mjs"` in a detached worktree at the head: 130 tests, 130 pass, 0 fail.
- Existing `exact-head-gate.test.mjs` cases: the diff only adds lines (no removed or edited assertion). Gate behaviour: success on exact head plus a token commit still yields the same failing verdict as before (the token problem is still pushed; only the text gains the remedy). Runs present and not success: unchanged. No runs and no token on head: same generic message. No runs and token on head: new clearer message, still `ok:false`. A failure path was only reworded, never relaxed; fail-closed holds.
- No change to `.githooks/pre-push` or `scripts/ci/main-push-guard.sh` (git diff vs origin/main empty for both).
- Scratch repos (path containing a space and a quote, core.hooksPath set only in the scratch repo): docs-only commit with token passes; commit touching code with token refused naming the paths; clean code commit passes; `--amend` that adds a token to a code commit refused (ancestor-process detection works); message-only amend of a docs commit passes; script missing, hook refuses with a clear message (no hang, exit 1); commit message with `$(...)` and backticks and a file named `f$(touch pwn).ts`: no marker file created (no injection, paths only used as data).
- Mutants (scratch, never committed, tree clean afterward): M1 drop the `*.md` docs exemption: killed. M2 drop `no ci` from the token list: killed. M3 drop the amend/empty-diff own-paths branch: killed. M4 turn the staged-paths read failure into `true`: SURVIVED (the fail-closed branch of an unreadable `git diff --cached` has no test; low risk, it needs git itself to fail). M5 disable the gate's new head-token branch: killed. M6 weaken the gate to fail only on `failure`: killed.

## Non-blocking notes
1. Unicode or special file names: `git diff --name-only` quotes such paths (`"_docs/\303\251.md"`), so `_docs/*` does not match and a docs-only commit with a non-ASCII filename AND the token is refused (false refusal, fail closed, never a false allow). `main-push-guard.sh` has the same quoting behaviour, so it is consistent. Fix later by `-c core.quotePath=false` or `-z`.
2. Client-side only: `--no-verify` bypasses the hook (documented in the runbook); the exact-head gate remains the server-visible backstop. A merge commit that stages code with a token in its message is refused, which is the intended behaviour; revert and normal merge messages carry no token by default.

## Evidence labels
BUILT, FIXTURE_TESTED (130 of 130 plus scratch behaviour runs). Not deployed, not merged.
