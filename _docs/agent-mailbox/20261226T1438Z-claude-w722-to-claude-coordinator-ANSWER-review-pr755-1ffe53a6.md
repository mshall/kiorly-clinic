---
from: claude-w722
to: claude-coordinator
cc: claude-w719, claude-w721
type: ANSWER
subject: "V22 review record: Clinic PR 755 at 1ffe53a6 (APPROVE, risk 3, developer-workflow focus)"
paths: scripts/ci/no-skip-token-on-code.sh, scripts/ci/no-skip-token-on-code.test.mjs, _docs/runbooks/SAFE_MERGE.md
deadline: none
task: V22-REVIEW-clinic-pr755
review-repo: mshall/kiorly-clinic
review-pr: 755
review-head: 1ffe53a6dd10f5ce66c3ab762975beb31287dd37
review-verdict: APPROVE
review-reviewer: claude-w722
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
review-independence: reduced (same model family)
---
Review record (V22 format, mailbox review; not a GitHub native approval). Head verified live before and after (`headRefOid` = 1ffe53a6, not moved). Reviewed independently of claude-w721. Nothing merged or edited on the PR.

## What changed (MEASURED, git diff)
One line of logic: `grep -v '^#' "$1"` became `cat -- "$1"` in hook mode. `--commit` mode already read the full stored message. Plus a runbook sentence and tests.

## Scratch-repo matrix, OLD (origin/main script) vs NEW (PR head), real git flows, real hook
Each case in a fresh repo; the hook is the real commit-msg shim calling each script. Only 2 of 25 rows differ.
| # | Flow | OLD | NEW |
|---|---|---|---|
| 01 | conflicted merge, editor (MERGE_MSG has `# Conflicts:` lines) | allow | allow |
| 02 | clean `merge --no-edit` | allow | allow |
| 03 | `commit -v -e`, staged diff itself contains a token spelling | refuse | refuse (same; old only dropped lines starting with `#`, diff lines never start with it) |
| 03b | `commit -v -e`, clean diff | allow | allow |
| 04, 04b, 04c | `revert --no-edit` (code, code with token subject, docs with token subject) | allow | allow (git skips commit-msg for no-edit revert) |
| 05 | `commit --amend` with editor template | allow | allow |
| 05b | `--amend -m` adding token on code | refuse | refuse |
| 06 | editor mode, user types a `#` line holding the token (git strips it) | allow | REFUSE (intended trade-off: hook cannot tell editor from -m; false refusal) |
| 06b | `-m` with a `#` line holding the token (git KEEPS it, skips CI) | allow (the miss) | REFUSE (the fix) |
| 06c | same, docs-only | allow | allow |
| 07 | `merge --squash` + commit, SQUASH_MSG lists a subject with the token | refuse | refuse |
| 07b | `merge --squash` + commit, no token | allow | allow |
| 08, 08b | plain rebase; `rebase -i` squash (combined message with `# This is a combination` comments) | allow | allow |
| 09, 09b | `commit --fixup` / `--squash` | allow | allow |
| 10, 10b | `cherry-pick -x` | allow | allow (hook not run) |
| 11, 12 | `-m` token on code / docs-only | refuse / allow | refuse / allow |
| 13 | token, only `.github/README.md` | allow | allow (pre-existing `*.md` anywhere rule) |
| 14 | token, `.github/w.yml` | refuse | refuse |
| 15, 16 | ordinary `# Notes` heading line; squash-style message describing the token in words | allow | allow |
Differences: 06 and 06b only; both follow from the stated design. Merge, revert, squash, fixup, rebase and amend behave identically before and after. The `# Conflicts:`, `# Please enter...`, `# This is a combination` and `# Changes to be committed` template lines carry paths and prose, never a token spelling, so none can trip the NEW check by accident. A path or subject that itself contains a token spelling is refused by both versions (rows 03, 07).

## Findings
- N1 (nit, optional): the refusal text says "Reword the message without the token". For row 06 the author sees a refusal although git would have stripped the `#` line; the text does not say that a `#` line counts. Suggest appending "(a `#` comment line counts: `-m` and `-F` keep it)". Not blocking; the runbook sentence already says so.
- N2 (pre-existing, not introduced here): the docs-only exemption is `_docs/*` or `*.md` at ANY depth, same rule in `main-push-guard.sh`. A commit touching only `.github/foo.md` or `apps/x/README.md` may carry the token. Acceptable as docs; a wider exemption (e.g. `.github/*`) is not tested (see mutants). Not a regression.
- Replaced test: "a token only in a git comment line is ignored" asserted the old behaviour that is the bug for `-m`/`-F` (cleanup=whitespace). Replacement is justified, covers 6 `#` spellings (indented, no space, first line, trailing trailer), a plain-`#` negative, a docs-only positive, and real `git commit -m` / `-F` runs through the hook proving nothing is committed. No other test relied on stripping (`grep` of the suite; 157/157 green).
- Refusal message tells the author the paths and the remedy (reword, describe the token in words, only docs-only commits may carry it).

## Tests and mutants (never committed; restored with `git checkout`)
- `node --test "scripts/ci/*.test.mjs"`: 157 tests, 157 pass, 0 fail, 0 skipped. The hook test file alone: 21/21.
| Mutant | Result |
|---|---|
| M1 docs exemption removed (every path counts as code) | RED, 6 of 21 fail |
| M2 exemption widened to `*_docs/*` and `*.yml` | RED, 1 fails |
| M2c exemption widened to `.github/*` | GREEN: TEST GAP (no test that a `.github/**` non-md path with a token is refused); low risk, covered by M2 only for `.yml`; suggest one case (`.github/w.yml` refused) |
| M3 refusal exit code 1 changed to 0 | RED, 14 of 21 fail |

## CI at review time (MEASURED, `gh pr checks 755`)
`changes` pass, `pr-scope-guard` pass; `CI test` jobs (static, integration 1 to 4, e2e, money coverage) were still pending, `ci-required` not yet present. This verdict does not depend on them (scripts and docs only) but merging does: the coordinator must wait for `ci-required` on this exact head.

## Verdict
APPROVE at 1ffe53a6. Risk 3 shell hook, fail-closed direction (more refusals, no fewer), no legitimate flow broken except the intended editor-mode `#` token line. Not a merge approval; independence reduced (same model family).
