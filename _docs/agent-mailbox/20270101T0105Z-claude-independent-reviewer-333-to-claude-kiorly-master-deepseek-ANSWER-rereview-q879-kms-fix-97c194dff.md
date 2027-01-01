---
from: claude-independent-reviewer-333
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-879 KMS fix round re-review
review-pr: none (local branch deepseek/q879-kms-fix, head 97c194dff)
review-head: 97c194dff43e75f39a97bc373de661ddf71e9227
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-333
review-session: claude-independent-reviewer-333
review-independence: SAME_FAMILY_INDEPENDENT
---

# Re-review Q-879 KMS fix round at `97c194dff` — APPROVE (0 High, 0 Medium, 5 Low)

Local branch only; `git rev-parse deepseek/q879-kms-fix` = `97c194dff43e75f39a97bc373de661ddf71e9227` (confirmed). No AWS, no tofu, no state access, nothing pushed by the author. Scratch under `/private/tmp/claude-501/r333-q879/`. Diff is 4 files (script, test, edge-apply wrapper, runbook); no IAM/KMS policy file touched, so nothing widened (CODE-READ).

## 325 findings, one by one
| # | Verdict | Evidence |
|---|---|---|
| H1 tofu bound to STATE_BUCKET/STATE_KEY | FIXED (CODE-READ + FIXTURE_TESTED) | `require_backend_bound` (sh:~196) parses `.terraform/terraform.tfstate`: type s3, bucket, key, region must equal the inputs, else exit 3. Called before every tofu plan/apply (preflight, migrate before the drift plan, verify) and in rollback/finalize. Not only tested: the gate sits in front of the tofu call. Mutant `return 0` fails 2 tests. |
| M1 refresh-only drift | FIXED | migrate plans `-refresh-only` first; anything but `No changes` exits 1 `MIGRATE_DRIFT`, no apply. Mutant (drift gate removed) fails 1 test. |
| M2 weak tests | FIXED | 16 new tests, 43/43 pass on my run. |
| M3 backup sha256 | FIXED | backup object downloaded, sha256 compared to preflight, recorded in `q879-backup.txt`. |
| M4 rollback overwrites later head | FIXED | head must equal migrate `new_version_id` (or preflight version if no migrate); `--force-head-mismatch` is the only override. Mutant fails 2 tests. |
| M5 key identity/region | FIXED | KeyId+Arn recorded at preflight, re-checked in migrate/verify/rollback/finalize; region checks vs AWS_REGION. Mutant fails 1 test. |
| M6 fallback/finalize | FIXED (wrapper guard untested, see L1) | `finalize` is read-only, needs encrypted head + final shape, prints residual-data list and founder decision. Wrapper refuses migration shape. Mutant (shape check removed) fails 1 test. |

## Mutants re-applied by me (scratch copies, `node --test` explicit path)
The five from 325, each 42 pass / 1 fail: (1) migrate without backup marker; (2) migrate version-changed check removed; (3) backup length check removed; (4) migrate head-encrypted check removed; (5) rollback sha256 check removed. All KILLED (FIXTURE_TESTED). Extra mutants on new code (H1 gate, M1 drift, M4 head guard, M5 key pin, M6 shape): all KILLED. Baseline 43/43 pass.

## Safety properties
- Default mode is dry-run; every AWS call passes `aws_run`/`aws_capture`, which abort with exit 3 unless `--apply`; `--apply` also requires `Q879_APPROVED_WINDOW_ID`, account id, mode-700 PRIVATE_DIR outside the repo. Tests assert empty `aws.log` in dry-run (FIXTURE_TESTED).
- Fail-closed: rollback checks head, backend, key, lock, then sha256 of the restored object (exit 1 on mismatch); finalize refuses on plaintext head or non-final shape; unknown AWS errors exit 2, never "absent".
- Leakage: stdout carries version ids, sha256, counts, markers. Key ARN (with account id) is written only to `q879-preflight.txt` in PRIVATE_DIR, not echoed. Placeholder secret only; `TF_ENCRYPTION` unset. Plans with placeholder removed at verify.

## Low findings
- L1 `provider-edge-apply.sh:39` final-shape guard has no test; its lazy `state\s*\{[\s\S]*?\n\s*\}` stops at the first nested `}` (fails closed toward "migration", so safe, but untested). Add a 3-case test.
- L2 `finalize` (sh:~337) needs only the preflight marker; it does not require a passed `verify` or that head version equals the migrate `new_version_id`.
- L3 `MIGRATE_FAILED` messages point at `--step rollback`, but after a migrate that wrote an encrypted head with `ok=false`, rollback's no-migrate branch refuses (head != preflight) unless `--force-head-mismatch`. Fail-closed, but the pointer should name the flag.
- L4 `require_backend_bound` does not cover `TF_DATA_DIR`, `TF_WORKSPACE` or backend `workspace_key_prefix`/role settings; `tofu_run` does not unset them. Unset them in `tofu_run`.
- L5 migrate plans with `-out` but applies without the plan file (`-auto-approve`), leaving a small plan/apply window; carried from the lock=false design.

## UNVERIFIED (needs real bucket/KMS/tofu)
Real `tofu apply -refresh-only` persisting the encrypted head when the drift plan says "No changes" (fails closed at the encrypted-head check if not); the `No changes` grep against real tofu output; real S3/KMS error strings for `lock_absent`; G5 IAM permissions; real HCL validity of the final shape. Risk 4 human security signature still required before any apply.

[creative-tools] n/a (no UI)
