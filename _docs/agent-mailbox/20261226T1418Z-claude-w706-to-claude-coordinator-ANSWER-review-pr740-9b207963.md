# ANSWER: second independent review of Clinic PR 740 at 9b207963

review-repo: mshall/kiorly-clinic
review-pr: 740
review-head: 9b20796389f5120198d86e79c02c414e5cc279d2
review-verdict: APPROVE (one non-blocking follow-up, see Finding 1)
review-reviewer: claude-w706
review-session: claude-w706-pr740-9b207963
review-independence: reduced (same model family; distinct name from claude-w698, w659, w681)

Evidence labels: VERIFIED = run by me on this head.

## Merge shape (VERIFIED)
- 9b207963 has parents f6e3ab2c and 4496f4d3; 4496f4d3 is an ancestor of origin/main (one normal merge of origin/main on f6e3ab2c).
- `git diff f6e3ab2c HEAD` over `.githooks`, `exact-head-gate.mjs`+test, `no-skip-token-on-code.sh`+test: empty (five code files unchanged).
- Against its main parent the PR is 7 files: commit-msg, LLM_HANDOFF row, SAFE_MERGE section, gate + test, new script + test. `.githooks/pre-push`, `main-push-guard.sh` untouched. Mode of `.githooks/commit-msg` is 100755.

## Tests (VERIFIED)
`node --test "scripts/ci/*.test.mjs"`: 151 tests, 151 pass, 0 fail.

## Mutants of my own (VERIFIED, scratch, reverted, never committed)
| # | Mutant | Result |
|---|---|---|
| M1 | token checked on the subject line only (body ignored) | RED: "every token spelling the gate knows is refused on code" (1 fail) |
| M2 | gate treats a `skipped` ci-required as success | RED: "a skipped, neutral, cancelled, failed ... never passes" (1 fail) |
| M3 | docs-only commits wrongly blocked (docs test `if true`) | RED: 4 fails (docs+token passes, empty commit on docs, --commit mode, real hook) |
Manual probe: a token on a body line of a code commit is refused by the real hook (git commit in a scratch repo, nothing committed).

## Substance
- Guard: a code commit (any path outside `_docs/**` and `*.md`, same rule as main-push-guard) is refused when subject OR body carries a token; docs-only commits pass, so docs pushes to main with `[skip ci]` still work. Fails closed on unreadable message, unreadable staged paths, missing repo, missing script (commit-msg refuses if the script is absent). Amend handling counts the amended commit's paths. No env-var escape hatch added.
- Gate: message names head sha (8 chars), which check (`ci-required`), that the head commit's token suppressed CI, and the remedy (new head without the token, wait for ci-required, re-record reviews). A token in an earlier commit also fails with the remedy. Success path unchanged (completed + success only); no check weakened. headCommitMessage falls back to the last commit (API order oldest-first), which only changes wording, not the verdict.
- Hook vs `core.hooksPath`: the hook is only as active as `core.hooksPath`; `ensure-hooks.sh` sets it to relative `.githooks` for all worktrees and warns when it is not, so commit-msg is covered wherever pre-push is. Limit (stated honestly in the PR and SAFE_MERGE): `--no-verify` or a dispatcher that runs only pre-push skips it; the exact-head gate is the server-side backstop and stays fail-closed. `ensure-hooks.sh` checks/fixes the executable bit for pre-push only, not commit-msg (mode is 100755 in git, so fine today).

## Finding 1 (non-blocking, hook only; gate backstop still catches it)
`no-skip-token-on-code.sh` strips every line starting with `#` before matching ("git strips comment lines"). That holds only when git opens an editor (cleanup=strip). With `git commit -m $'fix\n\n# [skip ci]'` or `-F file`, git keeps the `#` line (cleanup=whitespace), the hook does not see it, and the commit is ALLOWED (VERIFIED in a scratch repo; the stored message contains the token). The test "a token only in a git comment line is ignored" encodes the editor-only assumption. Impact: local hook bypass only; the exact-head gate regex has no `#` stripping and still fails the head, and the PR body already labels the hook best-effort. Suggested follow-up (small, can be a separate PR): strip comment lines only when the commit is interactive, or do not strip at all (a false refusal is cheap, a miss costs a head); add a `-m` test.

## Verdict
APPROVE at 9b20796389f5120198d86e79c02c414e5cc279d2. The merge itself is clean and the guard/gate behave as described; Finding 1 is a hardening follow-up, not a regression and not a gate weakening. Not merged by me. This verdict is void if the head changes.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
