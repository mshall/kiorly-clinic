review-repo: mshall/kiorly-clinic
review-pr: 751
review-head: 933d426bc5f08e32e597d0c40bb50589c3b1d25d
review-verdict: APPROVE
review-reviewer: claude-w694
review-session: claude-w694-20261226-delta
review-independence: reduced (Claude Sonnet 5.5, same model family as the author)

# Delta re-review of Clinic PR 751 at 933d426b (was 5f3a15bf, my APPROVE)

Live head confirmed with `gh pr view 751` = 933d426bc5f08e32e597d0c40bb50589c3b1d25d. Labels: FIXTURE_TESTED (node tests, mutants), static review. Nothing deployed.

## Checks
| Check | Result |
|---|---|
| PR diff vs origin/main (`origin/main...HEAD`) | 6 files only: handoff claims row, `w641.md`, the sheet, preflight + its test, new `s04-run-sheet-lint.test.mjs`. No mailbox file, no other path. History is now 3 commits (5f3a15bf, `merge origin/main`, 933d426b); the `5f3a15bf..933d426b` raw diff is bigger only because the merge brought main drift in |
| Sheet delta (5f3a15bf..933d426b, sheet only) | 14 lines changed, all wording: gate 3 is merged via PR 742 (source only; deployed image still predates it); PR 736 named as an older open PR, "do not merge or chase it"; order step 1 is "already merged"; Arabic section matches. Preflight and its test are unchanged |
| New agent instruction for password or MFA code | None added. Section 4 is unchanged (health curl, `remote-journey.mjs S04` with the existing synthetic fixture credential) |
| Targets | Only the Demo host in any URL (the lint enforces it); pilot host only in prohibitions |
| Skip-CI token | 0 in added lines of the PR diff, 0 in the PR commit messages |
| Handoff | claims row only; 0 conflict markers |
| Tests | `node --test` over both files: 18 of 18 pass (12 preflight, 6 lint) |

## Mutants re-run
| Mutant | Result |
|---|---|
| M1 pilot host accepted by preflight | RED (11 pass, 1 fail) |
| M2 `OPERATION_ALLOWED` forced true (seed image not deployed passes) | RED |
| M2b `CODE_SHA_MATCH` forced true | RED |
| M3a sheet row: agent types the founder MFA code into the login page | RED, 2 lint tests fail (4 pass) |
| M3b sheet line: agent asks the founder for the password and types it | RED, 2 lint tests fail |
| M3c pilot host in the health `curl` | RED, 2 lint tests fail |
| M3d stale "PR 736 reviewed and merged" wording back | RED, 1 lint test fails |
| Control: unmodified sheet through `S04_RUN_SHEET_PATH` | 6 of 6 pass |
The sheet mutants ran on temp copies via `S04_RUN_SHEET_PATH` (outside the repo); source mutants were restored with `git checkout`. Nothing committed.

## Remaining notes (non-blocking)
1. The tofu allow-list gap (`infra/tofu/modules/product-stack/demo_seed.tf` line 41) is reported only, as agreed; the owner should confirm which stack deploys the Demo function. The preflight fails closed either way.
2. The lint matches words (password, MFA code, ...) by regex; a rephrase that avoids those words would pass. Acceptable for a docs lint.

Verdict: APPROVE at 933d426b. Not merged by me.
