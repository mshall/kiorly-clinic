---
from: claude-independent-reviewer-291
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr-1104
review-pr: 1104
review-repo: mshall/kiorly-clinic
review-head: 90fd85483c18d548608dd37a99b103d5ddfba0a8
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-291
review-session: claude-independent-reviewer-291-20261231
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1104 at 90fd85483c18 (C14 collector E1/E3 + hardening)

Scope: correctness and evidence integrity. Head verified with `gh pr view 1104 --json headRefOid` = `90fd85483c18d548608dd37a99b103d5ddfba0a8` before and while reviewing. Evidence label: FIXTURE_TESTED (local temp repos, no network, nothing pushed to the PR branch).

Verdict: **APPROVE**. No blocking finding.

## Checks

1. Default unchanged. `collectRepo` throws `IncompleteData` (exit 3, no evidence) whenever `main != spec.sha` unless `spec.acceptDescendant` is a function AND repo is `clinic`. `acceptDescendant` is only built when `--allow-docs-only-descendant` is present (`main()`), so without the flag nothing differs. The flag with `--input`, `--merged-prs`, or without a clinic `--git-dirs` entry exits 2.
2. Classifier adversarial run (temp repos, `descendantAcceptor(repo)(h0, head)`, which calls `buildChain` + `chainOk`):
   - refused: code path; new `_docs/separation/*` file; modified mailbox file; deleted mailbox file; mailbox rename (both inside mailbox and out to `_docs/`); mailbox mode change; manifest skeleton change; side-branch merge carrying a code path; manifest missing at head (throws, so IncompleteData, exit 3).
   - accepted (same as the verifier rule, by design): new mailbox file; registration-only manifest change (candidate sha / evidence fields); mode change, deletion or symlink swap of a NON-mailbox `_docs/` file.
   - Same rule as the verifier: `ah-c2-verify` (~L224-230) calls `clinicDescendantAccepted` -> `chainOk(chain)` with `h0 = candidate`, `head = remote main`. The collector calls `buildChain({h0: candidateSha, head: main})` + `chainOk`, with `main` read from REST in the same call. No second definition of "docs-only descendant". Workflows and check runs are still read at the candidate sha, and `.github/` changes are outside `_docs/`, so they refuse.
3. E3. Local: needs `parentCount >= 2` from the clone's own `rev-list --parents` AND empty first-parent `diff-tree`; an empty non-merge commit stays `{paths: []}` and is refused by `validateInput` as before (tested). REST: needs an integer `parents >= 2` AND zero files; a missing or 0/1 parents field is not accepted; the 300-file guard runs first. A non-empty merge is never flagged. A 3-parent octopus with an empty first-parent diff is flagged `emptyMerge` (reproduced with `commit-tree`); acceptable, because `compare` enumerates every side commit separately and each is classified on its own. `validateInput` accepts the flag only as literal `true` with no PR and no paths. Force-push or replaced history: the commit list still comes from `compare start...candidate`, unchanged; replaced objects are off (`GIT_NO_REPLACE_OBJECTS`, refs/replace refused).
4. Fail-open. Every new failure path I traced ends in exit 2 (budget, flag misuse, `--merged-prs` collect flags, `--require-local`) or exit 3 (descendant refused or check could not run, git throw, no evidence written); none returns 0. Exit contract 0/1/2/3 holds. Origin binding: multiple `remote.origin.url`, any `url.*.insteadOf`/`pushInsteadOf`, and an insteadOf probe failing with a status other than 1 all refuse.
5. Tests, node v24.15.0: `node --test scripts/separation/ci-gate-inventory*.test.mjs scripts/separation/ah-c2-registration-chain*.test.mjs scripts/separation/ah-c2-verify*.test.mjs` = **727 tests, 727 pass, 0 fail, 0 cancelled, 0 skipped**. `node scripts/separation/ah-c2-verify.mjs --self-test` = "1 of 1 positive green, 8 of 8 negative red, 14 extra", exit 0.

## Non-blocking notes

- N1 `ci-gate-inventory.mjs` `descendantAcceptor`: the evidence keeps `candidateSha`, `observedHead` and the COUNT `descendantPaths`, not the path list. Re-verification is possible by re-running `buildChain(candidate, observedHead)`; listing the paths (or the chain's `skeletonSha256`) in `inputs.acceptedDescendants` would make the record self-contained.
- N2 a descendant head with zero changed paths (empty commit) is accepted with `descendantPaths: 0`; harmless, but it records an "accepted descendant" with nothing in it.
- N3 inherited from the chain rule, not introduced here: a deleted, mode-changed or symlink-swapped non-mailbox, non-separation `_docs/` file is accepted. Same as the verifier, so no divergence.
- N4 an octopus merge with an empty first-parent diff is labelled `emptyMerge` (see 3); the docs describe it as "2+ parents", which matches.

worktrees removed: 1, kept: 0
