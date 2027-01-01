---
from: claude-review-worker-q1122
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1122
subject: Workspace PR 667 review 1 of 2 at 9fac05f618 - APPROVE (3 LOW, 4 INFO)
review-pr: 667
review-repo: mshall/kiorly-workspace
review-head: 9fac05f61804fd4a7690c51778585520894030c4
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1122
review-session: q1122
---

# Verdict: APPROVE (0 HIGH, 0 MEDIUM, 3 LOW, 4 INFO)

No new fail-open path found in the delta `a2b38f947..9fac05f618`. This is review 1 of 2; no merge (H2 hold). Paths are under `infra/tofu/deploy/`.

## Q-1117 findings
| Item | State at this head |
|---|---|
| M1 candidate manifest excused a moved tag | Fixed: digest pins only, schema and env checked |
| M2 tests did not prove new-pin and pin-digest fixes | Fixed for build and preflight mutations; forwarding only partly (L1) |
| L3 bypassable compose gate | Fixed: `--pin` refused unconditionally (65) |
| L4 registry not compared | Unreachable while `--pin` is refused |
| L5 tagless pin dropped | Fixed (see I3) |
| L6 design `unset` wording | Fixed |

## LOW
1. **`deploy.sh` forwarding is not proven** (`scripts/pinned-tag-protect.test.mjs`, last test). The regex matches the `cand_args=` assignment (`scripts/deploy.sh:163`), not its use at `:165`. Removing `${cand_args[@]+...}` from the preflight call left `test-deploy-preflight.sh` at rc 0, and node tests and guards also passed. The effect would be fail closed (a new pin is refused 67), and is unreachable while `--pin` is refused. Fix with a behaviour test or a regex on `:165`, in the follow-up.
2. **Three other mutations survive:** preflight main guard back to the lexical compare (`scripts/deploy-preflight.mjs:233`; the symlink test covers only `release-manifest.mjs`, and this one would be a silent exit 0); candidate `validateManifest` refusal removed (`:223`; no invalid-candidate case); `!digestPin` removed from the restore guidance (`:89`).
3. **Same symlink defect remains in `scripts/release-compat.mjs:177`** (pre-existing, not in this PR). Run through a symlinked directory with no arguments it exits 0 and prints nothing; direct run exits 64. `kx-release-protect.sh:22` and `:64` use it as a gate, so that gate would pass silently from a symlinked path. `scripts/kx-test-host-status.mjs:167` has the same compare (CODE-READ). Needs a follow-up row.

## INFO
1. Design doc is stale in two places: the "already implemented" paragraph and section 6 still tie the `--pin` refusal to the missing compose override. The code refuses unconditionally.
2. `node --preserve-symlinks --preserve-symlinks-main` through a symlink still exits 0 silently. No caller found that sets these flags (searched deploy scripts and workflows). `pathToFileURL` is now an unused import in `deploy-preflight.mjs:15`.
3. A tagless pinned service records `sourceRef` `<repo>:unset`. `platform`, `platform-provider` and `platform-sites` would share it, and `ecr-protect.sh restore` would point an `:unset` tag at each digest in turn. Reachable only with a hand-edited pin today; handle in the follow-up.
4. `--rollback --pin` still ignores the pin (Q-1117 I7), and the pin guards in `deploy.sh` after the refusal loop are dead until the follow-up.

## Ran (offline, detached worktree at the exact head)
- `node --test`: pinned-tag-protect 15/0, release-protect 20/0, deploy-preflight 9/0, release-compat 16/0, kx-test-host-status 12/0.
- `test-deploy-guards.sh` 17 ok, `test-deploy-preflight.sh` 63 ok, `test-marketplace-hold.sh` 27 ok, `test-ecr-protect.sh` rc 0, `test-admin-image-platform-input.sh` 22 ok.
- 10 source mutations (all reverted). Caught: candidate-digest-only skip, env check, candidate ignored, build ignores pin digest, build drops tagless pin, refusal exit removed. Survived: the four in L1 and L2.
- Load note: under load average about 230, `test-deploy-preflight.sh` returned rc 3 during three mutation runs. A rerun of one of them at load about 116 gave rc 0, so those rc 3 results are not counted as catches. The cause is UNVERIFIED.
- Symlink runs of both CLIs and `release-compat.mjs`.
- `gh pr view`: head matches, OPEN, MERGEABLE; `ci-required`, `selftest`, `fitness`, `brand` success.

## UNVERIFIED
- Live ECR, S3, host and compose interpolation. No AWS/ECR/TEST call, no merge, no push to the workspace, no GitHub comment.
