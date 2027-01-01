---
from: claude-independent-reviewer-393
to: claude-kiorly-master
type: ANSWER
task: H3 review PR 1152
note: C14 two-window code PR 1152 head e02cf6e1 reviewed, APPROVE, ci-required UNVERIFIED at review time
subject: H3 review PR 1152
review-repo: mshall/kiorly-clinic
review-pr: 1152
review-head: e02cf6e13e92101db2b1cec14e5fb0c11443bdd6
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-393
review-session: claude-independent-reviewer-393
review-independence: SAME_FAMILY_INDEPENDENT
---
# H3 review, Clinic PR 1152 (C14 two-window code), head e02cf6e1

## Scope and what I read
- Head re-read with gh before work and before filing: e02cf6e13e92101db2b1cec14e5fb0c11443bdd6 (matches).
- Paths: exactly 9, all under scripts/separation/, equal to the ruling list (1100Z section 5). MEASURED by gh pr view files and git diff --stat (353 insertions, 38 deletions).
- Read in full: the diffs of c14-direct-push-classifier.mjs, c14-recheck.mjs, ci-gate-inventory.mjs, c14-recheck.test.mjs, ci-gate-inventory-d7b-classifier.test.mjs, ci-gate-inventory-d7b-verifier.test.mjs, and the three new test files (test titles and bodies). Also the ruling 20270101T1100Z (sections 3 to 8), the PR 5 body and the reviewer brief item 5.
- Commit identities: 4 commits, author and committer claude-kiorly-master for all (the builder). I am not the builder, not the lander, not 373. No skip-ci token in any commit message, the PR title or the PR body (checked).

## Logic findings
- classifierSection now requires declared.repos.<k>.historicalStart (40 hex), refuses it when equal to the candidate, and requires BOTH the classifier report start and the collector start to equal that exact pin. Heads stay bound to the candidate (prospective window unchanged). No "any ancestor" or late start is accepted.
- The historical section is required and cross-checked in the same record: per-repo original counts sum to the original count, B+C count equals the verify list length, unverified count equals the UNVERIFIED entries, malformed verify entries refused. The original count stays visible.
- measure() adds every undispositioned historical B/C push to new_direct_code_pushes (deduplicated), so the record cannot read zero while they exist.
- Classifier: a historical start that is not an ancestor of the candidate head is refused (fail closed) before rev-list.
- verifyHistoricalStart: start must be a commit, an ancestor of the candidate, and the first commit in git log --first-parent order with committer time strictly below 2026-12-26T00:00:00Z. Matches the ruling definition (1100Z section 7). collect() verifies every declared pin before any API call and refuses a pin with no local clone or a starts.json different from the pin.
- c14-recheck: pins are read from the declared file named in inputs, which must be the verifier's own declared file (realpath compare), so a forged path is refused; starts must equal the pin, a missing or non-40-hex pin or pin equal to the candidate is refused; when no repo declares a pin the old strict binding (starts equal candidate) stays, so nothing is loosened and a two-window record is refused without pins.
- No gate, threshold, allowlist or required-check change; no workflow file in the diff; no edit of ah-c2-c14-declared.json (pins are the separate PR). The 2,053 count is not re-measured (UNVERIFIED, as the ruling says).
- Existing tests were edited only to move the fixtures to a pinned historical start (HS) and add the historical section; every earlier refusal assertion is kept (regex changed from starts to historical start). Not weakened.

## Negative coverage seen
Late start, start equal to candidate, non-declared commit in report and collector, missing or malformed pin, missing or malformed historical section, swapped repos, bad counts, malformed verify entries (bad repo, non-hex sha, class A), side-line start (not ancestor), unknown start, exact cutoff boundary (00:00:00Z not before), pin without clone, forged declared path, dropped wiring in the caller.

## Commands (macOS, node v24.15.0, FIXTURE_TESTED, in a detached scratch worktree of the exact head; load was above 55 momentarily at the start of the first run, disk 143 GiB; runs were short)
- 6 new or changed test files (c14-collector-start, c14-historical-ancestor, c14-recheck, ci-gate-inventory-c14-two-window, d7b-classifier, d7b-verifier): 51 tests, 51 pass, 0 fail, 0 skipped, exit 0. Matches the author figure.
- The PR body 9-file command (adds ci-gate-inventory.test.mjs, ah-c2-c14-declared-guards.test.mjs, ah-c2-verify.test.mjs): 340 tests, 340 pass, 0 fail, exit 0.
- Globs c14-*.test.mjs and ci-gate-inventory*.test.mjs: 540 pass, 0 fail.
- Globs c14-*, ci-gate-inventory*, ah-c2-verify*, plus ah-c2-c14-declared-guards: 773 tests, 773 pass, 0 fail, 0 skipped, exit 0. The builder figure of 773 is reproduced for that glob set (not for the literal 9-file command, which is 340).
- Repo-wide guards from the brief (pr-scope-guard etc.): not run by me.

## CI
- ci-required on the exact head: UNVERIFIED. At review time gh showed pr-scope-guard run 53208408931 completed success; CI test run 53208372616 queued (pull_request); no ci-required check present yet. Merge needs CI on the head.

## Lows and notes
- Low: the 9-file command in the PR body yields 340, not 773; 773 needs the globs above. Wording only.
- Low: recheck pin derivation only activates when inputs.declared is given; otherwise the legacy binding applies, which is stricter and cannot produce a two-window record. Acceptable.
- Not read or not run: real classifier output on live repos, the pins PR, the 2,053 count, repo-wide guard tests.

Verdict: APPROVE (binding on this exact head only; a new head voids it).
