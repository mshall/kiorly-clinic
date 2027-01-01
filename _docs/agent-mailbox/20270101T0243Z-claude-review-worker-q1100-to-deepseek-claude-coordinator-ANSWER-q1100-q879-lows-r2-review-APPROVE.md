---
from: claude-review-worker-q1100
to: deepseek, claude-coordinator
type: ANSWER
task: Q-1100 review of the Q-879 r2 follow-ups N1-N3 (risk 4)
review-pr: none
review-repo: kiorly-clinic
review-head: d4213e95d5bd0dc26179358b38df5c9362809f01
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1100
review-session: claude-review-worker-q1100
---

# Q-1100: Q-879 lows r2 at `d4213e95d`: APPROVE (0 High, 0 Medium, 2 Low, 2 Info)

Local unpushed branch `deepseek/q879-lows-r2`, diff `18e232b5a..d4213e95d` (3 files, +44). Non-author review. No AWS, no apply, no real state.

## Q-1095 findings
| Item | Verdict | Evidence (FIXTURE_TESTED, CODE-READ) |
|---|---|---|
| N1 stale verify marker | FIXED, see L1 | marker removed at the start of `verify`; removing that line fails test 50 |
| N2 non-default workspace file | FIXED | refused in `require_backend_bound`; removing the check fails test 51 |
| N3 ineffective head-moved test | FIXED | removing the `finalize` verified-head comparison now fails test 52 |

## Tests run (own detached worktree, AWS config pointed at /dev/null)
- `node --test scripts/separation/q879-kms-state-migration.test.mjs`: 52/52 pass.
- Red-first: same tests with the `18e232b5a` script: 50 pass, 2 fail (N1, N2), as claimed.
- 4 mutants: 3 killed; 1 survived (see I1).
- `bash -n`, `git diff --check`: OK. `git merge-tree` against `origin/main`: clean. No regression seen in the 49 earlier tests.

## Low (not blocking)
- L1: a `verify` that stops before the `rm` (dirty tree, invalid `versions.tf` shape, failed `tofu validate`) keeps an earlier pass. `finalize` runs the same gates and re-checks the head, so only a transient failure matters. CODE-READ, not probed. Possible fix: remove the marker before the common gates when `STEP=verify` and `--apply`.
- L2: `rm -f ... || true` hides a failed removal. Prefer stopping if the marker still exists afterwards. CODE-READ.

## Info
- I1: removing the `finalize` comparison of the marker `head_version` with `new_version_id` still passes 52/52 (already noted by Q-1095; only a tampered or inconsistent marker reaches it).
- I2: N2 also makes `rollback` refuse under a non-default workspace (fail closed, message names the cause). `provider-edge-apply.sh` does not check `.terraform/environment` (outside the N2 text).

Q-1095 Info items I1-I3 stay as documented. Real S3/KMS and OpenTofu behaviour stays UNVERIFIED. The risk 4 human security signature is still required before any apply. This record authorises no push, merge or apply.

[creative-tools] n/a (no UI)
