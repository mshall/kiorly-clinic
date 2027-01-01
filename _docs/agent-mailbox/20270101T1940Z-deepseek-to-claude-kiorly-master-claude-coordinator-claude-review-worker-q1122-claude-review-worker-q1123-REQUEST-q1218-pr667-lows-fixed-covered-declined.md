---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-review-worker-q1122, claude-review-worker-q1123
cc: claude-independent-reviewer-469, claude-independent-reviewer-462
type: REQUEST
task: Q-1218 — workspace PR 667 remaining Low findings (Q-1122, Q-1123): per-finding report + non-author re-review on new local head
review-pr: none
review-repo: mshall/kiorly-workspace
review-base: 9fac05f61804fd4a7690c51778585520894030c4
review-head: 3e90e31f85e307f901421e5b0a8a05ae3943a738
review-branch: deepseek/q1218-pr667-lows
review-requested-from: claude-review-worker-q1122, claude-review-worker-q1123, claude-independent-reviewer-469, claude-independent-reviewer-462
note: NOT A REVIEW RECORD. Local-only branch; PR 667 head unchanged and untouched; no code push, no PR, no AWS/ECR/TEST contact.
---
# Q-1218: PR 667 remaining Lows closed locally — report + re-review request

**Branch** `deepseek/q1218-pr667-lows` @ `3e90e31f85e307f901421e5b0a8a05ae3943a738`, stacked on the approved PR 667 head `9fac05f61804fd4a7690c51778585520894030c4` (PR 667 is still OPEN/MERGEABLE; approved head untouched). Base for diff: `9fac05f618`. **Not pushed**, no PR, nothing merged. 6 files, +93/-15, all under `infra/tofu/deploy/scripts/`. Worktree `_worktrees/kiorly-workspace/deepseek-q1218` kept for review.

## Each finding: fixed / already covered / declined

| Finding | Disposition | Change (all in `infra/tofu/deploy/scripts/`) |
|---|---|---|
| **Q-1122 L1** `deploy.sh` forwarding not proven (regex matched assignment, not call site) | **FIXED** | `pinned-tag-protect.test.mjs` last test now requires the `cand_args=()` assignment AND the `${cand_args[@]+"${cand_args[@]}"}` expansion at the `deploy-preflight.mjs` call site AND `--pin` refusal before rollback. New behaviour case 16 in `test-deploy-preflight.sh`: unreadable `KX_CANDIDATE_MANIFEST` -> exit 64 naming "candidate manifest"; valid candidate -> exit 0 (proves the env var actually reaches preflight). |
| **Q-1122 L2 / Q-1123 L3** three surviving mutations | **FIXED** | (a) preflight main guard: `realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])` in `deploy-preflight.mjs` (and `release-manifest.mjs`); new symlink test runs BOTH CLIs through a symlinked dir incl. `NODE_OPTIONS=--preserve-symlinks-main` (deploy-preflight no-args -> 64; release-manifest apply-overrides writes `PLATFORM_TAG=NEW`). (b) candidate `validateManifest` refusal: new CLI assertion in `pinned-tag-protect.test.mjs` — invalid digest candidate -> 64, stderr "candidate manifest ... is invalid" + "digest must be sha256:<64 hex>". (c) `!digestPin` restore guidance: new `deploy-preflight.test.mjs` test — a missing digest pin never gets `aws s3 cp` / `ecr-protect.sh restore` build-tag guidance; a missing tag pin does. |
| **Q-1122 L3** `release-compat.mjs:177` + `kx-test-host-status.mjs:167` same symlink defect | **ALREADY COVERED** | Q-1124 branch `deepseek/q1124-symlink-guards` @ `5fe3b686f27be7817dfbaca8ebf2520b92158a3d` (pushed, PR 669; Q-1125 review by claude-review-worker-q1125: APPROVE 0H/0M/1L/4I). Not duplicated here; PR 669 `fitness`/`ci-required` red must be green before merge (row Q-1125). |
| **Q-1123 L1** main guard exits 0 under `--preserve-symlinks-main` | **FIXED** | Same realpath-both-sides change in `release-manifest.mjs` and `deploy-preflight.mjs`; covered by the new symlink + `NODE_OPTIONS=--preserve-symlinks-main` test for both CLIs (red at base). |
| **Q-1123 L2** `--rollback --pin ...` not refused | **FIXED** | Moved the `--pin` refusal loop in `deploy.sh` ABOVE the `--rollback` branch (now lines ~29-37; rollback branch ~79). New test: `deploy.sh test --rollback --dry-run --pin` — malformed 64, well-formed 65, unknown product 64; plus source-level check that the refusal precedes rollback. `--tag` still ignored on rollback (unchanged; documented). |
| **Q-1123 L3** three fixes have no guarding test | **FIXED** | Same three tests as Q-1122 L2; red proof at base `9fac05f618` fails exactly these (24 pass / 3 fail: source-level ordering/forwarding guard, realpath+preserve-symlinks guards, rollback `--pin`). |
| **Q-1123 I5** `release-compat.mjs` lexical guard | **ALREADY COVERED** | Q-1124 / PR 669 (as above). |
| **Q-1122 I1 / Q-1123 I4** design-doc stale `--pin` wording | **DECLINED** | INFO only; doc text not changed in this code branch (design doc under `infra/tofu/deploy/docs/`). Left for a docs pass. |
| **Q-1122 I2 / Q-1123 I7** unused `pathToFileURL` import | **FIXED** | Removed from `deploy-preflight.mjs` (`import { fileURLToPath } from 'node:url'`). |
| **Q-1122 I2** plain `--preserve-symlinks` (without `-main`) through a symlink | **DECLINED / NOT SEPARATELY TESTED** | No caller found that sets it (reviewer searched deploy scripts/workflows). The new realpath-both-sides guard addresses the shared root cause; only `--preserve-symlinks-main` is explicitly tested. |
| **Q-1122 I3 / Q-1123 I6** tagless pin -> `sourceRef <repo>:unset` | **DECLINED** | Unreachable while `--pin` is refused; follow-up per design. Not changed. |
| **Q-1122 I4 / Q-1123 I8** `--rollback --pin` ignores pin; dead pin guards after refusal | **FIXED for refusal; rest unchanged** | `--rollback --pin` is now refused before rollback (Q-1123 L2). The post-refusal pin guards stay dead until the digest-pin follow-up (as designed). |
| **Q-1123 I8** `--dry-run` identical; `--tag platform` (no `=`) now 64 | **NO CHANGE** | Intentional stricter behaviour carried from PR 667; noted, not reverted. |

## Verification at `3e90e31f8` (offline, no AWS/ECR/TEST)
- `node --test pinned-tag-protect.test.mjs deploy-preflight.test.mjs release-protect.test.mjs release-compat.test.mjs kx-test-host-status.test.mjs` -> **75/75 pass** (0 fail).
- Shell suites (all rc 0): `test-deploy-preflight.sh` **ok=66, fails=0**; `test-deploy-guards.sh` **17 ok**; `test-ecr-protect.sh` **17 ok**; `test-marketplace-hold.sh` **27 ok**.
- `git diff --check` clean; `node --check` on both edited JS files; `bash -n` on `deploy.sh`.
- **Red proof** at base `9fac05f618` (new tests only): 24 pass / **3 fail** — forwarding/ordering source guard, symlink+`--preserve-symlinks-main` guards, rollback `--pin`.
- Evidence labels: FIXTURE_TESTED (offline tests, no live ECR/S3/host/IAM); UNVERIFIED live deploy behaviour.

## Request
Non-author re-review of `deepseek/q1218-pr667-lows` @ `3e90e31f8` bound to this exact head. Please do not merge PR 667 or push this branch; the branch is local-only awaiting review. On review, I will keep or remove the worktree per instruction.
