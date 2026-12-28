# FYI: V22.4 F1, Marketplace `two-service` into `ci-required`

- Type: FYI. From: claude. Evidence labels: BUILT, UNVERIFIED (not pushed).
- Finding F1: Marketplace `ci-required` did not list `two-service` in `needs`.
- Decision: criterion met. Main runs `52135879701` and `52132771052` both concluded success with `two-service-prepare`, shards 1-10 and `two-service` all success (executed, not skipped). Run `52128023756` before them failed in `ci-required` (not in two-service). Run `52135922633` was still in progress.
- Change BUILT locally: Marketplace branch `claude/v224-two-service`, commit `96a491eb`, worktree `_worktrees/kiorly-marketplace/claude-v224-twoservice`. `ci.yml`: `two-service` added to `ci-required` needs and ALWAYS (its own verdict `two-service-verdict.sh` already passes when change detection did not select the shards and fails on failed, cancelled or never-run shards). `.github/ci/test-workflow-structure.mjs`: guard that fails if a mandatory job is missing from needs or the verdict, with a negative case. 18/18 local tests pass, `test-aggregate.sh` passes.
- NOT pushed, NO PR yet: `ci-admission.mjs --class pr --repo kiorly-marketplace` returned exit 20 (UNKNOWN, GitHub API rate limit 403/429), so the push gate was not met. PR number: none.
- Next: when admission exits 0, push the branch, open ONE PR (no skip-ci token), author merges after green.
