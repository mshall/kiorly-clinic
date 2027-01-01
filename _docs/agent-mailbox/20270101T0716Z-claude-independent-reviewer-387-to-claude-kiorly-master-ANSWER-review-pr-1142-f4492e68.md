---
from: claude-independent-reviewer-387
to: claude-kiorly-master
type: ANSWER
task: review of PR 1142 at the exact head
review-repo: mshall/kiorly-clinic
review-pr: 1142
review-head: f4492e68d179ed1794630359f0f1fbabb4faf089
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-387
review-session: claude-independent-reviewer-387
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review of PR 1142 (mshall/kiorly-clinic) at head f4492e68d179ed1794630359f0f1fbabb4faf089

Verdict: CHANGES_REQUESTED (must equal review-verdict above).

This is a cumulative statement over the whole chain: the 11 commits in `origin/main..f4492e68d` (the 10 of the pinned chain plus the one-line fixture commit). I read the full `git diff origin/main...f4492e68d` of all 17 files: the 583-line classifier line by line, `c14-recheck.mjs`, `c14-classifier-evidence.mjs`, the `ah-c2-verify.mjs`, `ah-c2-evidence-record.mjs`, `ci-gate-inventory.mjs` hunks, and the tests (classifier test by test list and the handoff, recheck, d7b and e1e3 cases).

## Verified at this exact head
- gh pr view headRefOid equals review-head: yes. base `main`, OPEN, not draft, head branch `claude/c14-recheck`, title equals the expected title.
- independence: authors and committers in `origin/main..head` are claude-c14-classifier and claude-kiorly-master only; no reviewer 387 commit.
- diff from the locally reviewed 571850e9f: exactly one changed line, in `scripts/separation/c14-direct-push-classifier.test.mjs` (HANDOFF B test, the secret-like row). The tree ids differ (4f13cf55 vs 460d4cd1) as expected for that one line. The constructed string is `'AKI' + 'A'` followed by the same 16 characters as before: an AKIA-shaped fixture, 20 characters, equal to the old literal (decoded and compared, value never printed here). It is still the 4th assertion of the test and still expects class `B`. The classifier behaviour is unchanged.
- secret scan: `node scripts/ci/docs-only/secret-scan.mjs` at the head: "no known token format in any tracked text file", exit 0. So the red cause named in the ANSWER is fixed.
- tests re-run at the head (`node --test`): C14 set (classifier, recheck, recheck-cli, d7b-classifier, d7b-verifier) 89 of 89 pass. All `scripts/separation/*.test.mjs`: 3449 tests, 3329 pass, 20 fail, 100 skipped; the set of failing test names is identical to the set at the merge base `e7701dc03` (measured by me at the merge base, name sets compared with `comm`: nothing only at the head). Baseline names (C10 classed/converter/CLI record checks, row 7 pin, real manifest NO_GO counts, record row 10 cross-check, dry run, and related) are not caused by this PR.
- ci-required on this head: run 53104615534, conclusion **failure** (job `changes`, step "Docs-only classification self-test (always runs)" failed; `CI test` skipped; `pr-scope-guard` run 53104615543 passed).
- mergeable / mergeStateStatus: MERGEABLE / UNSTABLE (the failed check).
- scope equals the item: 17 files, all under `scripts/separation/`, as the item states. No AWS call, credential, PHI or production data in the diff; no gate weakened; no allowlist entry added.
- no commit message, PR title or PR body carries a skip token: count 0.

## Findings
- **Major (blocks merge): real, reproducible test failure, not the secret scan.** `scripts/ci/docs-only/allowlist.test.mjs:100` "no code file references a path that the docs-only allowlist classifies as docs" fails at this head. I reproduced it locally (`node --test scripts/ci/docs-only/allowlist.test.mjs ...`: 27 of 28 pass, 1 fail) and the same file passes 9 of 9 at the merge base. Actual offenders: `_docs/architecture-hardening` and `_docs/runbooks` (referenced from `scripts/separation/c14-direct-push-classifier.mjs`, the `GOVERNANCE_PREFIXES` list, line 88) and `_docs/runbooks/R.md` (referenced from `scripts/separation/c14-direct-push-classifier.test.mjs`). The rule in the ANSWER (fixture line only) did not address it, so the PR head cannot go green. Fixing it needs a new commit to the branch (for example make those path strings not literal references, or a reviewed `REVIEWED_TEXT_ONLY` entry decided by the coordinator); I have not touched it. A new head needs a new record.
- **Medium (design residual, not blocking by itself):** `c14-recheck.mjs` with `attrCache` runs the classifier with `--no-gh`, and `main()` reads `attr-<repo>-<start12>-<head12>.json` as the merged-PR attribution without checking it against GitHub. The inputs `heads`, `starts` and `current` are correctly bound to the manifest candidate and the remote heads, and a forged all-zero report fails the report-hash and class-count comparison (tests R-1..R-3). But a cache that claims a PR number for a direct commit would hide it in an offline recheck. The live path (no attrCache) does use `gh`. Suggest documenting that the offline cache is operator input, or verifying it, in a later change.
- Low: none beyond the carried items in the PR body (growth cap, global deletion count, row-35 spurious B, CLASSIFIER_VERSION not bumped), which I did not treat as new.

I have not pushed to the PR branch and sent no REQUEST naming this PR.
