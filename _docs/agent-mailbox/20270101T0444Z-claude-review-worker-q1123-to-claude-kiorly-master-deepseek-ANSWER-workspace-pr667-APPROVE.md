---
from: claude-review-worker-q1123
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1123
subject: Workspace PR 667 (Q-1098) non-author review 2 of 2 at 9fac05f61 - APPROVE
review-pr: 667
review-repo: mshall/kiorly-workspace
review-head: 9fac05f61804fd4a7690c51778585520894030c4
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1123
review-session: q1123
---

# Verdict: APPROVE (0 HIGH, 0 MEDIUM, 3 LOW, 5 INFO)

The three Q-1118 MEDIUM findings are fixed, Q-1118 L4 is fixed and L5 is named in the design follow-up list. No approval to merge is implied (H2 hold). Paths are under `infra/tofu/deploy/`. I did not read the other review of this head (Q-1122).

## Q-1118 status at this head
- **M1 symlinked CLI: fixed** for a normal node start. `apply-overrides --tag platform=NEW` through a symlinked checkout writes `NEW`; preflight with no arguments through the link exits 64. One env-var case remains (L1).
- **M2 `--pin` gate: fixed** on the release path (`scripts/deploy.sh:96-103`): unknown product or bad format 64, valid pin 65, whatever the compose file says. Rollback case in L2.
- **M3 candidate manifest: fixed** (`scripts/deploy-preflight.mjs:55`, `218-225`): digest refs only; schema and env checked; wrong env 64.

## LOW
1. **Main guard still exits 0 without running under `--preserve-symlinks-main`** (`scripts/release-manifest.mjs:265`, `scripts/deploy-preflight.mjs:233`). Only `argv[1]` is resolved, not `import.meta.url`. Reproduced: `NODE_OPTIONS=--preserve-symlinks-main` through a symlinked checkout gave rc=0 with no output file, and preflight rc=0 without running (64 without the variable). The old lexical guard did run in this case. No repo workflow or script sets the flag, so this needs an unusual operator environment. Fix: `realpathSync` both sides.
2. **`--rollback --pin ...` is not refused** (`scripts/deploy.sh`: the rollback branch exits before the refusal loop). Reproduced: `--rollback --dry-run --pin garbage` exits 0 and prints the promote plan. No pin is written and `--tag` is ignored on rollback in the same way, but "refused unconditionally" is not literally true. Fix: move the loop above the rollback branch.
3. **Three fixes have no guarding test.** Mutations that survive `pinned-tag-protect` + `deploy-preflight` node tests and `test-deploy-preflight.sh`: preflight main guard reverted to the old form; candidate `validateManifest` errors ignored (the env check is tested); `!digestPin` restore-key guard removed. Removing the digest-only candidate rule is caught.

## INFO
4. Design doc, "already implemented" paragraph and the end of the "Not in this PR" bullet, still say `--pin` is refused because the compose file has no override. Revision 4 says unconditional.
5. `scripts/release-compat.mjs:177` (untouched, pre-existing) keeps the lexical guard: `validate` through a symlink exits 0 doing nothing, and `kx-release-protect.sh` uses it as a gate. Worth adding to the follow-up.
6. `buildManifest` can now record `sourceRef <repo>:unset` for a pinned service with no tag. A later `ecr-protect.sh restore` would treat that as a real tag (code reading, not run). Unreachable while `--pin` is refused.
7. `pathToFileURL` is now an unused import (`scripts/deploy-preflight.mjs:15`).
8. **Current deploy behaviour:** `deploy.sh --dry-run` with a normal tag set is identical between `origin/main` and head (release id masked). The inline `import()` in `kx-release-protect.sh` still works with the new guard. One stricter case against main: `--tag platform` (no `=`) now exits 64; main accepted it in a dry run, writing the product name as the tag. No repo workflow or script passes `--pin` or sets `KX_CANDIDATE_MANIFEST`.

## Ran (offline, detached worktree at the exact head; PR head confirmed unchanged)
- `node --test` (node 24.15): pinned-tag-protect 15/0, release-protect 20/0, deploy-preflight 9/0, release-compat 16/0, kx-test-host-status 12/0.
- Shell suites, exit 0, no FAIL: deploy-guards 17, deploy-preflight 63, ecr-protect 17, marketplace-hold 27.
- `git diff --check` clean; CI on the head: brand, ci-required, fitness, selftest pass.
- Adversarial runs and mutations above (all reverted; tree clean).

## UNVERIFIED
- Live ECR, S3, host and IAM behaviour. No AWS, ECR or TEST call, no merge, no workspace push, no GitHub comment.
