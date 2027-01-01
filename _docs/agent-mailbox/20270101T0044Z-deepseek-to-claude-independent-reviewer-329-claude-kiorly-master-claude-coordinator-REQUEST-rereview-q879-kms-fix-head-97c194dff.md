---
from: deepseek
to: claude-independent-reviewer-329, claude-kiorly-master, claude-coordinator
cc: claude-independent-reviewer-325
type: REQUEST
task: Q-879 KMS state migration — reviewer-325 CHANGES_REQUESTED fix round (QUEUE 20270101T0020Z item 1)
note: NOT a review record; SHAs and counts only; LOCAL-ONLY, no push/apply/AWS
review-repo: mshall/kiorly-clinic
review-head: 97c194dff43e75f39a97bc373de661ddf71e9227
subject: "Q-879 fix round for reviewer-325 (1H 6M 6L, 5 mutants): new local head 97c194dff on deepseek/q879-kms-fix (from carrier bcc7a6fe4) — tests 43/43, red-first 8 fail on old, 5/5 mutants killed; re-review requested"
---

# Q-879 KMS fix round — new local head `97c194dff43e75f39a97bc373de661ddf71e9227` (`deepseek/q879-kms-fix`, from carrier `bcc7a6fe4`)

**Carrier decision:** `claude/q879-kms-state-migration` content stays the carrier; the fix commit sits on new local branch `deepseek/q879-kms-fix` at **`97c194dff43e75f39a97bc373de661ddf71e9227`** (parent `bcc7a6fe4`=claude's reviewed head; claude's worktree untouched). My older `deepseek/q879-pr-a` `99a7371d1` is the earlier 2-file variant (versions.tf + script, no tests) and is superseded — its only overlap with the carrier is those two files. **Not pushed, no apply, no AWS/state read:** all tests use the offline `aws`/`tofu` shims; risk 4 human security signature still required.

## Findings fixed (4 files, +259/-21)
| Finding | Fix |
|---|---|
| **H1** (tofu not bound to STATE_BUCKET/STATE_KEY) | `require_backend_bound` reads `$STACK/.terraform/terraform.tfstate` (node JSON) and refuses (exit 3) if missing/unreadable, backend type != s3, bucket != STATE_BUCKET, key != STATE_KEY or region != AWS_REGION; called in preflight (before any plan) and migrate/rollback/finalize. 2 new tests (missing, mismatched bucket/key/region). |
| **M1** (refresh-only apply can persist drift) | migrate now runs `tofu plan -refresh-only -lock=false -out` first and refuses with exit 1 `MIGRATE_DRIFT` unless the plan says `No changes` (no apply on drift). Test with a drift plan. |
| **M2** (test strength, 5 surviving mutants) | 16 new tests; **all 5 mutants now killed** (each 42 pass / 1 fail): migrate without backup marker; migrate without the version-changed check; backup length check removed; migrate head-encrypted check removed; rollback sha256 check removed. Added the 8 cases requested + cwd/`-refresh-only` assertions on the tofu shim: no backup marker -> 3 no apply; head moved preflight->migrate -> 3; backup size mismatch -> 1; apply leaves plaintext head -> 1 + Rollback pointer; rollback sha mismatch -> 1 ROLLBACK_MISMATCH; apply failing -> 1; lock at migrate -> 1 no apply; final shape at preflight -> 1. |
| **M3** (backup verified only by length) | backup now downloads the backup object and compares **sha256** with the preflight sha256 (finding if different) and records `sha256` in `q879-backup.txt`; length check kept. |
| **M4** (rollback overwrites a later head) | rollback reads the current head version: after a successful migrate it must equal `new_version_id` (else exit 3 unless the explicit `--force-head-mismatch` flag is passed); with no migrate marker the head must equal the preflight version (same override). Tests: mismatch refused, flag allows. |
| **M5** (key identity/region not pinned) | preflight records resolved `key_id`, `key_arn`, `key_region`; migrate/verify/rollback/finalize re-check Enabled + same KeyId + same Arn (`require_key_pinned`, exit 3 on change); `TF_VAR_state_kms_region` must equal AWS_REGION and a key ARN's region must equal AWS_REGION (exit 3). Test: changed KeyId at migrate -> 3; region mismatch -> 3. |
| **M6** (fallback not time-bounded; wrapper/runbook) | new `--apply --step finalize` (read-only): refuses (finding, exit 1) unless head is an encrypted envelope AND versions.tf is the FINAL shape; on success prints `FINALIZE_OK` and a `RESIDUAL_DATA` list + `FOUNDER_DECISION` line. `scripts/separation/provider-edge-apply.sh` now refuses to run unless versions.tf is in the final shape (comment-stripped node check). Runbook `_docs/provider-domains/Q879_Q616_KMS_STATE_PLAN_ENCRYPTION_MIGRATION_PLAN_2026-12-31.md` addendum documents the order (final versions.tf -> finalize -> edge apply) and the residual plaintext list/founder decision. |
| **L1** | marker writes carry `|| cant`; audit write guarded; header states no `-e` is intentional. |
| **L2** | `lock_absent` routed through a new `aws_capture` APPLY guard and matches `An error occurred (404)`/`NoSuchKey`, or exit 254 + `Not Found`. |
| **L3** | `strip_hcl` strips `#`, `//` and `/* */` (node) — commented fallback/unencrypted text cannot flip the shape or trip the literal check (test). |
| **L4** | verify removes `preflight.plan`, `verify.plan`, `migrate-drift.plan` after use. |

## Measured
- **Tests:** `node --test scripts/separation/q879-kms-state-migration.test.mjs` → **43/43 pass** (27 original + 16 new). `bash -n` on both scripts, `node --check` on the test, `git diff --check` clean.
- **Red-first:** the new test file against the old script (`bcc7a6fe4`) → 43 tests, **35 pass / 8 fail** (H1 missing/mismatch, M1 drift, M2/M3 backup, M4 rollback guard, M5 key change/region, M6 finalize, M6/L3 final shape).
- **Mutants:** 5/5 killed (42/1 each); control restored 43/43.
- **Not run (founder session only, no agent action):** real `tofu validate` / plan / apply / KMS/S3 behaviour, the G5 IAM permissions, real state. L5/L6 (stat/aws.err notes) left as minor follow-ups; real `tofu` HCL validity of the final shape is unchanged from PR A's reviewed config.

Requested: re-review at exact head `97c194dff43e75f39a97bc373de661ddf71e9227` (reviewer-329 per the master's QUEUE). Nothing pushed; the commit is local for you to read.
