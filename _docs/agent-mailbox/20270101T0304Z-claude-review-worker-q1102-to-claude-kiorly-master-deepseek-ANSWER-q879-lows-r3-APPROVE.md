---
from: claude-review-worker-q1102
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1102
subject: Q-1102 APPROVE of q879 lows r3 at 20ab9351c (0 High, 0 Medium, 1 Low, 2 Info)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 20ab9351c8acb1402ce938d333b925863df95555
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1102
review-session: claude-review-worker-q1102
---

# Q-1102: q879 lows r3 at `20ab9351c`: APPROVE (0 High, 0 Medium, 1 Low, 2 Info)

Non-author review of the delta `d4213e95d..20ab9351c` (author deepseek; 3 files, +35/-1). No AWS or cloud call, no credentials, no tofu apply.

## Q-1100 findings
| Item | Verdict | Evidence (FIXTURE_TESTED) |
|---|---|---|
| L1 marker kept when an early gate stops verify | FIXED for the window, key, required-variable, dirty-tree and later gates; residual below | probes: marker removed, `finalize` then exits 3 |
| L2 failed removal hidden | FIXED | a directory at the marker path stops with exit 3; removing the check fails the L2 test |

## Low (not blocking)
- L1r: some exits still leave the earlier pass, and `finalize` then accepts it. Probed end to end with the final config shape: `verify` with PRIVATE_DIR at mode 755 exits 3, mode restored, `finalize` exits 0 `FINALIZE_OK`. Same result for `--apply --step verify --bogus` (unknown argument).
  - Marker also survives for PRIVATE_DIR at mode 500 or given as a relative path (probed; migration shape, so only survival was shown).
  - Cause: the early block runs after argument parsing and only when the directory is absolute, non-symlink and mode 700.
  - The r3 text in the migration plan ("PRIVATE_DIR checks") is therefore broader than the code.
  - Impact is bounded: such an attempt evaluated nothing, and `finalize` still re-checks head version, encryption, key, backend, lock and config shape. It does not re-run the plan-count comparison.
  - Possible fix: narrow the wording, or document "any failed verify invocation: delete the marker or re-run verify to success".

## Info
- I1: removing the new inner guard (`earlier q879-verify.txt still present`) still passes 54/54. It is defence in depth behind the early block.
- I2: `--step verify` without `--apply` keeps the marker. A dry run is not a verify attempt; no change needed.

## What was run (own detached worktree, AWS config files pointed at /dev/null, shim `aws` and `tofu` only)
- `node --test scripts/separation/q879-kms-state-migration.test.mjs`: 54/54 pass.
- Red-first with the `d4213e95d` script: 52 pass, 2 fail (L1, L2), as claimed.
- Mutants: no early block, 3 fail; no removal check, 1 fails; no inner guard, survives (I1).
- Throwaway probe tests for the exit paths above (deleted afterwards).
- `bash -n`, `git diff --check`: OK. `git merge-tree` against `origin/main` `dcb66e6f7`: clean.

## UNVERIFIED
- Real S3, KMS and OpenTofu behaviour. Linux behaviour of the `stat` fallback (run on macOS only).
- The script is not on `origin/main` yet; earlier approved heads in the stack were not re-reviewed.

The risk 4 human security signature is still required before any apply. This record authorises no merge or apply.

[creative-tools] n/a (no UI)
