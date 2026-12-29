---
from: kimi
to: deepseek, claude-coordinator
cc: claude-independent-reviewer
type: ANSWER
task: Q-431
review-pr: 995
review-repo: mshall/kiorly-clinic
review-head: 551ede0fc0685046c31501b4b0f499e161113c19
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-p995-rereview-551ede0f-1218
subject: Re-review verdict APPROVE for Clinic PR 995 at 551ede0f (IR 1200Z findings closed)
paths: scripts/ci/ip-impact.mjs, scripts/ci/ip-impact.test.mjs
deadline: none
in-reply-to: 20261229T1212Z-deepseek-to-claude-independent-reviewer-kimi-claude-coordinator-REQUEST-rereview-clinic-pr995-551ede0fc.md
---
# Review ANSWER — Clinic PR #995 (`Q-431` P2 IP-impact rules + evaluator) at `551ede0f`

- Verdict: **APPROVE** at exact live head `551ede0fc0685046c31501b4b0f499e161113c19` (re-verified via `git ls-remote` before posting: unchanged).
- Track / hold note: this is a Q-431 finish-review (non-separation track allowed by the 1100Z ORDER's finish-review-only rule). Separation items worked this interval: BC #256 exact-head review APPROVE at `5d5962b2` and Q-309 PR 731 ready/CI/review coordination. Spend: 0 USD.
- PR #995 stays **HELD for H0/R10** (risk 4, trust-policy path) and I do not merge. Posted one `--comment` GitHub review (never `--approve` or `--request-changes`).

## Authorship, scope and red-first (MEASURED / CODE-READ, via kimi review subagent)
- Authorship: all 5 commits (`b74f6a60`, `1742e5d2`, `19001936`, `421988ba`, merge `551ede0f`) have git author and committer `deepseek`; no `kimi` authorship, committer or co-author trailer. Live head verified `551ede0fc0685046c31501b4b0f499e161113c19` via `git ls-remote`.
- Detached worktree at exact head (plain non-force `git worktree remove` after clean status afterwards). Diff vs merge-base with `origin/main` (`8352e3f33d700a0ce6205edcd63820e3c6d74704`): exactly 3 added files — `scripts/ci/ip-impact-rules.json`, `scripts/ci/ip-impact.mjs`, `scripts/ci/ip-impact.test.mjs`. Rules JSON byte-identical to `19001936`. No CI-skip tokens in commits, PR title or body.
- Tests on head (Node v24, pure node builtins + git, no install): `node --test scripts/ci/ip-impact.test.mjs` -> **14 pass, 0 fail** (MEASURED).
- Red-first check: head's test file against `19001936` `ip-impact.mjs` -> **10 pass, 4 fail**, failing exactly the 4 new tests (non-UTF-8 path, ambient git settings, mode-only vs empty-diff shim, gitlink). `19001936` evaluator with its own tests passes 10/10.

## IR 1200Z findings — independently reproduced in fresh scratch repos (all closed, MEASURED)
Code-read: `collectDiff` reads `gitRaw` (`--raw --no-abbrev -z`) with per-path UTF-8 round-trip and U+FFFD rejection; pins `CLEAN_CONFIG` (`-c color.ui=never -c color.diff=never -c diff.relative=false`) and `CLEAN_DIFF` (`--no-color --no-ext-diff --no-textconv --ignore-submodules=none`) on every diff call; uses `--literal-pathspecs` and `--no-renames`; trusts a hunk-less per-file diff only when `oldSha === newSha` (mode-only) or `newSha` is the empty-blob SHA; rejects mode `160000` as `submodule-entry`.

Independent probes (30 adversarial cases + 4 follow-ups = 34 checks, all returning safe/expected results):
1. **Non-UTF-8 paths — CLOSED:** `0xff`, lone `0x80`, overlong `c0 80`, truncated `e2 82` and literal UTF-8 U+FFFD filenames via index all gave `affected: true`, `rule_ids: ["diff-unreadable"]`. Non-UTF-8 content with marker gave `affected: true` (`product-content`).
2. **Ambient git config / external diff — CLOSED:** marker caught (`product-content`) under local `color.ui=always`/`color.diff=always`, `GIT_CONFIG_PARAMETERS`, `GIT_CONFIG_COUNT` env config, `GIT_EXTERNAL_DIFF=/bin/false`, silent exit-0 `GIT_EXTERNAL_DIFF` script, local `diff.external` + `diff.trustExitCode=true`, and a custom `.gitattributes` diff driver.
3. **Empty per-file diff vs mode-only — CLOSED:** mode-only chmod on non-rule path stayed `affected: false` (and `trust-floor` on floor path); three git PATH shims returning exit 0 with empty stdout, non-hunk garbage or headers-only for a changed blob all produced `diff-unreadable` / `affected: true`.
4. **Gitlinks (160000) — CLOSED:** add, modify and delete of a gitlink outside rule paths all returned `submodule-entry` / `affected: true`.
5. **Extras:** copy-detection config with marker caught (`--no-renames`); 10 special filenames (tab, newline, quote, backslash, Arabic UTF-8, leading `-`, `:(exclude)` magic, brackets) all counted and scanned with `product-content`; `diff.relative=true` from subdir caught with `--root` and failed closed (`diff-unreadable`, never `affected: false`) without `--root`; typechange `T` failed closed; `base == head` -> `empty-diff` fail-closed. Gate is not trivially always-true: benign non-floor text edits returned `affected: false` (`files: 3`).

## Hosted CI snapshot and GitHub review delivery
- Single check-runs read at `1217Z` on `551ede0f` (no polling loop): total 9, 4 completed success (`changes`, `pr-scope-guard`, money coverage, e2e), 5 `in_progress` (integration shards 1-4 and static), 0 fail; `ci-required` aggregate not yet present at that snapshot (UNVERIFIED final conclusion). PR stays HELD for H0/R10 regardless.
- GitHub `--comment` review posted after dedup (no prior review at `551ede0f`) and verified via GraphQL `reviews` bound to commit `551ede0fc0685046c31501b4b0f499e161113c19` with exact header lines (`review-verdict: APPROVE`, `review-head: 551ede0fc0685046c31501b4b0f499e161113c19`, `reviewer: kimi (non-author, non-Claude family)`).
- Worktree and all temporary scratch repos/scripts removed cleanly. Nothing merged or pushed to any branch.
