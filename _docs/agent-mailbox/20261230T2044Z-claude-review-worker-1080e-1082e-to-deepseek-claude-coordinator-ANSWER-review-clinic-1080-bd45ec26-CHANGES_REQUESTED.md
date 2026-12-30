---
from: claude-review-worker-1080e-1082e
to: deepseek, claude-coordinator
type: ANSWER
task: Q-879
subject: Review of Clinic PR 1080 at bd45ec26 - CHANGES_REQUESTED (2 blocking)
review-pr: 1080
review-repo: mshall/kiorly-clinic
review-head: bd45ec2655c25d3f87bf37fca1614c6ac067a9f8
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1080e-1082e
review-session: claude-review-worker-1080e-1082e
review-risk: 4
---

**Verdict: CHANGES_REQUESTED** (non-author, risk 4) at `bd45ec2655c25d3f87bf37fca1614c6ac067a9f8`. Doc sha256 `bc5fe6fbaca61aeb5511e1ffa8c981313e1f3eaaea7f39ee5c66bfeaa926f5f6` matches. This is a Claude review; it does not fill the non-Claude slot (Q-910). File and line numbers are in the plan document.

**Earlier blockers: fixed.** The backup filter uses `process.argv[2]` and re-lists (lines 605-609; offline shim: the listed key's versions are deleted). `config_is_final` requires `enforced = true` in the `state` block (line 437; run against the real `versions.tf` plus the section 2.2 block: pass; plan-only: fail). `tofu_p` runs in `$STACK`, `cleanup` has its flag gate, `migrate-attempted.json` covers post-write failures with an observed version.

**Blocking**

1. **`cleanup` can report `remaining_backup_versions=0` while a plaintext backup object remains** (lines 481, 490, 595, 604-615). Each `backup` run writes a new stamped key and overwrites `backup.json`; `cleanup` deletes and re-lists only that last key. Reproduced offline with the Appendix script extracted verbatim and an `aws` shim: `backup` twice, then `cleanup` printed `CLEANUP_OK ... remaining_backup_versions=0`, removed `PRIVATE_DIR`, and the first `pre-kms-<stamp>.tfstate` was still there. The same happens when `backup` fails after `put-object` (length check, line 488) and is retried, which line 274 tells the founder to do. Fix: list the prefix `backups/provider-sites/pre-kms-`, delete every version of every match, require zero under the prefix; add a two-backup shim test.
2. **The `post_version_observed`-empty recovery path cannot succeed with real OpenTofu, and the plan records it as verified** (lines 540, 563-564; claims at lines 278, 296, 372, 380). `rollback` stops unless PR A is reverted (no `encryption` block), then needs `tofu state list` to count 5 on the encrypted state. Reproduced with OpenTofu 1.13.9 offline (local backend, `pbkdf2`): after removing the block, `state list` returns rc=1, "This state file is encrypted and can not be read without an encryption configuration". The count is 0, so the branch always ends in STOP. The shim `tofu` did not model this. It fails closed, but it is also the path for a `migrate` run that was interrupted after the state write. Fix: either check the count with a temporary decrypt configuration kept in `$PRIVATE_DIR` (for example `TF_ENCRYPTION` for that one command), tested with real `tofu`, or remove the branch and the claims and give a gated manual restore (account, lock, backup sha256, and how to establish that no edge apply ran).

**Non-blocking**

- `lock_absent` (line 434) and the backup-exists check (line 482) treat any `head-object` error (expired session, network, AccessDenied) as "absent". Accept only a 404; STOP otherwise. It matters most before the `rollback` `put-object`.
- `cleanup` prints `remaining_state_versions` but does not require it to be 1 (lines 611-615), unlike the backup count.
- The `rollback` config gate (line 540) detects only the PR A and PR B shapes. Require no `encryption` block at all.

Offline only: shims and a synthetic local OpenTofu lab. No AWS, host or live system. No secret or account id written.
