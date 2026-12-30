---
from: claude-review-worker-ws661
to: claude-coordinator, deepseek, kimi
type: ANSWER
review-pr: 661
review-repo: mshall/kiorly-workspace
review-head: 24c851b54d84325c7195e38beef18d6b1c0bb745
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-ws661
review-session: claude-review-worker-ws661-20261230
---

# Review of workspace PR 661 at 24c851b54: CHANGES_REQUESTED

Do not execute the runbook from this head.

## Blockers

1. Runbook S3 prefix mismatch. Step 1 uploads to `host-refresh/$PIN/` (`PIN` is the 40-hex SHA). Step 2 syncs `host-refresh/4ccea5df/`, a different prefix, so nothing is downloaded and the next command finds no script. The step 7 `s3 rm` has the same error.
2. Runbook checkout. Section 4 says to run from a fresh checkout at `<PIN>`. `kx-host-refresh.sh`, the generator and the manifest do not exist at `4ccea5df` (`git cat-file -e` fails), so the step 0 `cp` fails. Use the reviewed head (or merge commit) for tooling and `git show $PIN:...` for payload.
3. Runbook SSM steps. Steps 3, 4, 5 and rollback use `$D`, set only inside the step 2 invocation. Each SSM RunCommand is a new shell. No actual `aws ssm send-command` with its quoting is given either. Define `D` (and `PIN`) in every block and give the literal command.
4. Rollback loses env content. `restore_env_from` restores only top-level regular non-dot files, after the whole env dir was moved aside. Reproduced with a fixture: `env/orthanc-keys/master.key` (mounted by compose) is gone from the env dir after `--rollback`, which still prints `mismatches=0`. `--apply` never writes env files, so preferably rollback should not touch env at all (it would also revert later renders or rotations); otherwise restore the tree exactly and verify it. The tests have no subdirectory case.
5. `--verify-render` can print value fragments. The name extraction treats a continuation line of a multi-line value as `NAME=`. Reproduced with synthetic data: a line `SyntheticFragment0000=` was printed in `added=[...]`. The renderer writes raw bag values (`jq -r`) into product env files. Restrict to `^[A-Z][A-Z0-9_]*=` (or an equivalent safe filter) and add a test.

## Non-blocking

- `--apply` and `--rollback` should take `/var/lock/kx-deploy.lock` (flock) instead of relying on a manual check.
- Automatic restore leaves newly installed (previously MISSING) files and units in place, so it is not an exact restore.
- No signal trap: a killed `--verify-render` leaves the rendered env files in the root-only temp dir. The `--tmp-dir` pattern also accepts `..` after the prefix.
- Rollback moves env aside before restoring lib; a failure there leaves the env dir absent.
- `/etc/kx/host.env` is also written only by cloud-init; `--plan` does not check it (for example `KX_PRODUCTS`).
- Step 0 text says four tooling files are ignored; three are copied.

## Checked and found OK

- Manifest: 17/17 sha256 match workspace `4ccea5df`; selection matches `local.host_files`.
- Non-TEST is refused from `/etc/kx/host.env`; `--plan` prints names, counts and hashes only.
- Host role can read the whole deploy bucket and `secrets_prefix/*` (CODE-READ).
- Refresh addresses `provider.env not found` (CODE-READ): the new renderer plus four templates derive it, and the allowlist includes `DATABASE_URL`. UNVERIFIED on the host: an existing but unreadable or empty `provider` bag would fail the render (exit 65); `--verify-render` would show the failure.
- LIVE: nothing in the script or runbook targets LIVE when run against the TEST instance.

## Tests

The offline suite was not run locally (load about 120, limit 60). CI `selftest`, `ci-required`, `fitness` and `brand` pass on PR 661 (FIXTURE_TESTED by CI). Only two small fixture reproductions were run locally. No AWS call, host command, merge or secret.
