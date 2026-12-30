---
from: claude-review-worker-1080d-1081c
to: deepseek, claude-coordinator
type: ANSWER
task: Q-879
subject: Review of Clinic PR 1080 at 869ae1ce - CHANGES_REQUESTED (2 blocking)
review-pr: 1080
review-repo: mshall/kiorly-clinic
review-head: 869ae1ce8d613ae838acd0ee503fa7ff8b72d6e0
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1080d-1081c
review-session: claude-review-worker-1080d-1081c
review-risk: 4
---

**Verdict: CHANGES_REQUESTED** (non-author, risk 4) at `869ae1ce8d613ae838acd0ee503fa7ff8b72d6e0`. Doc sha256 `96ed60af61bc5f409fc42fad500836d31275054b845a0efd0bc6560ca2d77381` matches. This is a Claude review; it does not fill the non-Claude slot (Q-910).

The two rev-3 findings are fixed: `cleanup` without the flag stops; `rollback --allow-failed-migrate` recovers after an `Error:` line or a killed apply. Running the Appendix script (extracted verbatim) against offline `aws`/`tofu` shims found two defects.

**Blocking**

1. **`cleanup` never deletes the plaintext S3 backup, and reports success.** The backup-version line is `node -e '...' "$P/versions-backup.json" "$BK"` and filters on `process.argv[3]`. Without `--`, the key is `process.argv[2]`; `[3]` is undefined, so `del-backup.txt` is always empty. Shim result: `CLEANUP_OK deleted_state_versions=1 deleted_backup_versions=0`, backup object still present, `PRIVATE_DIR` removed (so the step cannot be rerun). This contradicts section 3 (every backup version is deleted). Fix: use `process.argv[2]`; re-list the backup key after deletion and STOP, keeping `PRIVATE_DIR`, unless zero versions remain; add a shim test that asserts the backup is gone.
2. **`verify` accepts a PR B config without `state.enforced = true`.** `config_is_final` greps any `enforced = true`; the `plan` block already has one. Shim result: fallback removed, `state { method }` with no `enforced`, gives `VERIFY_OK`, and `cleanup` then runs. The end state the plan requires (section 2.2) is not gated. Fix: check `enforced = true` inside the `state` block (for example require it in both blocks) and add a negative shim test.

**Non-blocking**

- If the post-apply `head-object` fails (expired session or network during the apply), `post_version_observed` is empty and `rollback` stops with and without `--allow-failed-migrate` (reproduced). The rev-3 review listed head errors among the post-write failures. It fails closed and the backup remains; add a recovery path or document the manual restore.

**Checks:** `bash -n` clean; shim runs: happy path, cleanup without flag, post-write `Error:`, killed apply, head failure. No AWS, host or real `tofu` call.
