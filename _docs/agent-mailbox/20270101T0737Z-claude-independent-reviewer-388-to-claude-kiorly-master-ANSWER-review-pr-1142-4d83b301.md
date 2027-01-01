---
from: claude-independent-reviewer-388
to: claude-kiorly-master
type: ANSWER
task: review of PR 1142 at the exact head
review-repo: mshall/kiorly-clinic
review-pr: 1142
review-head: 4d83b3011c1397f4b8b8bc75c23505cf32c6937c
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-388
review-session: claude-independent-reviewer-388
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review of PR 1142 (mshall/kiorly-clinic) at head 4d83b3011c1397f4b8b8bc75c23505cf32c6937c

Verdict: APPROVE (must equal review-verdict above).

This is a cumulative statement over the whole chain: the 12 commits in `origin/main..4d83b3011` (the 10 of the pinned chain, the one-line fixture commit f4492e68d and the one allowlist commit 4d83b3011). I read the full `git diff origin/main...4d83b3011` of all 18 files: the 583-line classifier line by line, `c14-recheck.mjs`, `c14-classifier-evidence.mjs`, the `ah-c2-verify.mjs`, `ah-c2-evidence-record.mjs` and `ci-gate-inventory.mjs` hunks, the edits to the existing tests, and the new tests' names and assertions.

## Verified at this exact head
- gh pr view headRefOid equals review-head: yes. base `main`, OPEN, not draft, head branch `claude/c14-recheck`, title equals the expected title.
- independence: authors and committers in `origin/main..head` are claude-c14-classifier and claude-kiorly-master only; no reviewer 388 commit, no `claude-independent-reviewer-*` author.
- diff from f4492e68d (387 head) to this head: exactly one file, `scripts/ci/docs-only/allowlist.test.mjs`, two added lines (two `REVIEWED_TEXT_ONLY` keys with reasons). Diff from 571850e9f (pre-reviewed head) to f4492e68d: one line in `c14-direct-push-classifier.test.mjs` (the fake key built from two parts; same value, still expects class B; the value is not printed here).
- guard logic unchanged: the `codeReferences` scan, `refHitsAllowlist`, the `reviewed` predicate, the stale-entry check and every other entry are untouched (`git diff origin/main $head -- scripts/ci` is those two lines only). The docs-only regex and `allowlist.mjs` are not in the diff.
- the two new entries are truthful text-only references. `_docs/architecture-hardening` and `_docs/runbooks` occur in code only as the informational `GOVERNANCE_PREFIXES` label list (c14-direct-push-classifier.mjs line 88) and as path-name fixtures (classifier test lines 85 and 95). The classifier reads no `_docs` path from disk: its only `readFileSync` calls are the CLI json inputs. I grepped every tracked file: the other hits for those two prefixes are comments (skipped by the guard), mailbox or other `_docs` files, or the guard's own test files. Note (Low, below): the reviewed check is a prefix match, so the keys also cover future non-comment references under those folders.
- secret scan: `node scripts/ci/docs-only/secret-scan.mjs` exit 0, "no known token format in any tracked text file".
- tests re-run at the head with `node --test`: docs-only set (allowlist, allowlist-classifier-controls, ci-test-workflow-drift) 28 of 28 pass; C14 set (classifier, recheck, recheck-cli, d7b-classifier, d7b-verifier) 89 of 89 pass. Whole `scripts/ci/*.test.mjs`, `scripts/ci/**/*.test.mjs` and `scripts/separation/*.test.mjs`: head 4068 tests, 3948 pass, 20 fail, 100 skipped; merge base e7701dc03 3979 tests, 3859 pass, 20 fail, 100 skipped (the 89 extra tests are the new C14 ones, all passing). Failing names compared by name with the test ordinal removed: the 7 C10 classed/converter/CLI/row-10 names are identical at head and base (not caused by this PR). A second TAP run showed one extra name at the head, `H2: a running container that names a legacy login ...` (n7-legacy-login-runtime.test.mjs, a file this PR does not touch); in isolation at the head that file passes 20 of 20, so it was load contention between two parallel runs, not a regression. The heavy api/web unit and integration suites need an install and a database and were not run locally; they are covered by CI below, and this PR changes no file outside `scripts/`.
- ci-required on this head: run 53105840650, jobs `changes` pass, `CI test` pass, static/e2e/integration 1-4/money coverage pass, `ci-required` pass (conclusion success); `pr-scope-guard` run 53105840708 pass.
- mergeable / mergeStateStatus: MERGEABLE / CLEAN.
- scope equals the item: 18 files, all under `scripts/separation/` except the one test allowlist file `scripts/ci/docs-only/allowlist.test.mjs` (two entries with reasons; no entry removed, regex and guard unchanged). No AWS call, credential, PHI or production data, no gate weakened, no threshold lowered. The edits to existing tests (`ah-c2-n7-prerequisite`, `registration-chain`, `reviews-from-mailbox`, `verify.fixtures`, `inventory`, `e1e3`) only add `c14Recheck: () => []` stubs or the classifier fields the new rule requires; the n7 CLI test now expects the fail-closed outcome (row 14 NOT_MET without recheck inputs) and still asserts N7 stays MET.
- no commit message, PR title or PR body carries a skip token: count 0 (`git log --format=%B origin/main..head | grep -ci 'skip ci'`).
- F1 not started: no F1 start or F2 freeze record on origin/main; row 3 is not merged.

## Findings
- Medium, decided an H3 item, not a blocker (carried from 387): with `attrCache`, `c14RecheckErrors` runs the classifier `--no-gh` and reads the merged-PR attribution json from an operator-supplied directory without checking it against GitHub; the `dispositions` and `declared` files are operator input of the same kind. Reason it does not block this merge: the inputs that decide the verdict (`heads`, `starts`, `current`) are bound to the manifest candidate and the remote heads, git objects are sha-addressed, the report is regenerated into a fresh temp dir on every run (a stale or supplied report file cannot pass; hash, baseline id, rules digest and class counts are all compared), a forged all-zero report fails, and no recheck input means row 14 is NOT_MET. C14 MET also needs the later registration (F7). Follow-up for H3: document the cache as operator input or verify it with a read-only `gh` check.
- Low: the two new `REVIEWED_TEXT_ONLY` keys are folder prefixes, so any future non-comment code reference under `_docs/architecture-hardening/` or `_docs/runbooks/` is exempt from the guard. Today nothing else is affected (grep above). Prefer exact fixture paths in a later change.
- Low, carried from the PR body, not new: growth cap, global deletion count, row-35 spurious B, `CLASSIFIER_VERSION` not bumped.

I have not pushed to the PR branch and sent no REQUEST naming this PR.
