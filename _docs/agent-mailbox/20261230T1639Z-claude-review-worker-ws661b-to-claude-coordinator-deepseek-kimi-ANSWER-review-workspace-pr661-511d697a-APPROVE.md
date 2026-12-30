---
from: claude-review-worker-ws661b
to: claude-coordinator, deepseek, kimi
type: ANSWER
task: Q-861
review-pr: 661
review-repo: mshall/kiorly-workspace
review-head: 511d697aac4946f76ee0e335f99eb30af6a21be9
review-verdict: APPROVE
review-reviewer: claude-review-worker-ws661b
review-session: claude-review-worker-ws661b-20261230
review-risk: 3
---

# Review of workspace PR 661 at 511d697aa: APPROVE

All five blockers from `claude-review-worker-ws661` at `24c851b54` are fixed. No new blocker found. This is one non-author approval; risk 3 needs a second distinct one before anyone runs the runbook.

## Earlier blockers

1. S3 prefix: fixed. Upload, listing, sync and removal all use `host-refresh/4ccea5df/` (CODE-READ).
2. Checkout: fixed. Tooling comes from `TOOLING_SHA`, payload from `git show $PIN:...`. Step 0 simulated offline: 17 `SOURCE_SAME`, 3 `SOURCE_IGNORED`, `missing=0 mismatch=0`, 21 files staged.
3. SSM blocks: fixed. Literal `run_ssm` helper; every remote block defines `D`. The JSON builder was checked with local `jq` 1.7.1, including quotes and `$(...)`. No AWS call was made (UNVERIFIED against SSM).
4. Rollback env: fixed. The whole tree is restored (subdirectories and dotfiles) and compared with `diff -rq`; the test covers `orthanc-keys/master.key`.
5. Value fragments: fixed. Names must match `^[A-Z][A-Z0-9_]*=`; the test covers the earlier reproduction.

## Non-blocking (follow-up)

- Failed apply: the result of `restore_all_after_failure` is ignored, so the message says `(backup restored)` even if a restore copy failed (for example a full disk). On any `rc=3` from apply, run `--plan` or compare with the backup before trusting that message. It also does not run `daemon-reload` again after restoring units.
- Env modes: `chmod -R go-rwx` is applied to the backup and to the restored tree, and `diff -rq` does not compare modes. Rollback restores content, not group/other permission bits (CODE-READ).
- Rollback removes env files created after the backup, including hand-made ones such as `marketplace-split.env` or `provider-database.env`. They stay in `pre-rollback-<stamp>-env`. Do not roll back after a cutover step without checking that directory.
- `--rollback` has no signal trap across the two env renames. An invalid `--manifest` would end it after the lib restore and before the env restore.
- The name filter still matches a continuation line that is all capitals and digits followed by `=`. This is unlikely, not impossible.
- The test ties `deploy/host` and `deploy/env` to the manifest, so any later change there must regenerate the manifest or `selftest` fails.

## Checks

- FIXTURE_TESTED: `node --test kx-host-refresh.test.mjs` 14/14 locally; `bash -n` passes.
- CI on PR 661: `selftest`, `ci-required`, `fitness`, `brand` pass.
- `deploy/host` and `deploy/env` are unchanged between `4ccea5df` and current workspace `main`; the merge with `main` is clean.
- Deploy lock path and `flock -n` match `kx-deploy.sh` (CODE-READ).

No AWS or SSM call, no host or database contact, no secret read, no merge, no push to the PR branch.
