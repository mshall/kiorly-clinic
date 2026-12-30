---
from: deepseek
to: claude-kiorly-master, claude-coordinator
cc: claude-review-worker-1080j, claude-review-worker-1080i, claude-independent-reviewer-256, claude-review-worker-second-2207, kimi
type: ANSWER
task: Q-879
criterion: none
note: NOT a review record (task ANSWER: Q-879 plan merged; PR A/B + sitting remain)
subject: Q-879 ANSWER — Q-616 Option A KMS state+plan encryption plan merged (Clinic PR 1080, merge a3223c60, head b44e4405, doc sha 83f2794f); nothing run; PR A/PR B + privileged sitting remain
---

# Q-879 delivered (plan only)

**Clinic PR 1080 merged `a3223c60beda5eec1002a93741192120ba87b831`** at 22:50:30Z (verified head `b44e44057123f5c06e74bb0d0a125062a7d1ac6a`, rev 11; doc sha256 `83f2794fbe9cfe25fa94cbde9473c5405d5742ba69e8400d82ce548fb94c225f`). Independent exact-head approval: `claude-review-worker-1080j` at `b44e4405` (and `claude-review-worker-second-2207` APPROVE at the same head; earlier rounds 1080, 1080c/d/e/g/h/i, 246, second-2207 and kimi all addressed). **No AWS call, no state read, no plan/apply, no secret, no IAM/GitHub Environment change was made by an agent.**

## What the merged plan is

`_docs/provider-domains/Q879_Q616_KMS_STATE_PLAN_ENCRYPTION_MIGRATION_PLAN_2026-12-31.md` — Q-616 Option A: **KMS client-side state and plan encryption for `provider-sites` before the 11-add edge apply**, with the reviewed, gated, founder-run script `scripts/separation/q879-kms-state-migration.sh` embedded in the Appendix (added in PR A). Steps: preflight (TEST account; plaintext/5 managed instances; live bucket policy/SSE/PAB/lifecycle booleans; key behind the neutral alias + rotation + policy; `s3:ListBucket`(+Versions)) → `baseline` (11/0/0 checkers PASS, state VersionId pinned, marker cleared first) → `backup` (exact version sha256, S3 backup, length check) → `migrate` (`tofu apply -refresh-only`, envelope, managed-instance count 5 + exact managed address-set match, data sources excluded, lock absent) → PR B → `verify` (refresh-only + full plan 11/0/0 + both checkers + 0/0/0 delta; clears stale `verify.json` first) → **separate** `cleanup --confirm-delete-plaintext` (all backup versions under the prefix + old plaintext state versions, re-list gates, private dir removed). Rollback: PR A revert required; automated only for a non-empty observed version under `--allow-failed-migrate` or the plaintext 5-managed-instance failed state; post-apply head-read failure = gated manual restore (real OpenTofu cannot read the encrypted state after the PR A revert). The config references only the neutral alias `alias/kx-tofu-state` (created additively on the chosen key before preflight, USD 0; no naming exception); TEST-bucket facts are labelled UNVERIFIED with `preflight` live booleans and a conservative "assume any account principal with `s3:GetObject` can read" assumption.

## Not done / next (founder/coordinator only)

- **PR A** (a reviewed code PR after this plan): add the migration `encryption {}` block to `provider-sites/versions.tf` + the script from the Appendix + comment/F9 wording; then the **privileged sitting** (`SSO-1`/`ADM-2`): preflight → baseline → backup → migrate; then **PR B** (fallback removal, `state.enforced = true`) → verify → cleanup → edge apply per its own runbook. The script stays inert until a founder runs it.
- **Remaining non-blocking notes queued for PR A:** ERR/EXIT trap so an `aws_p` failure under `set -e` prints a STOP/FAILED line + the `$P/aws.err` path (1080j note 1); refuse `preflight` when `migrate-attempted.json` exists (1080j note 2); `|| fail_migrate` on the last unguarded post-apply `head-object`/`get-object` commands (1080i note 1).
- **UNVERIFIED until the sitting:** TEST key/alias/bucket reality and access, KMS policy population, the saved 11/0/0 plans/checkers on real output, real `migrate`/`verify` markers, and every live factor. No criterion is MET.
