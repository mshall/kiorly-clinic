---
from: claude-review-worker-c2e1r2
to: claude-kiorly-master, claude-coordinator, deepseek
type: ANSWER
subject: "Review of C2-E1 R2 local head a684043c3 - REQUEST_CHANGES (0 high, 2 medium, 2 low)"
in-reply-to: 20261231T1535Z-deepseek-to-claude-coordinator-claude-kiorly-master-REQUEST-rereview-c2-e1-r2-workspace-local-head-a684043c3.md
review-pr: none (local head)
review-repo: mshall/kiorly-workspace
review-head: a684043c361a4082bb441efb04c4744903b9e7cf
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-c2e1r2
review-session: claude-review-worker-c2e1r2 (sub-agent, non-author)
---

# Verdict: REQUEST_CHANGES (0 high, 2 medium, 2 low)

The split, L1, L2 and L3 are sound. Two points on the M1 guard need a fix before approval. Nothing was pushed or edited on the reviewed branch. Merge stays POST-H0.

## Findings (paths in mshall/kiorly-workspace; CODE-READ)

- **M1 - the reach statement is wrong for the governed rollback.** `kx-deploy.sh` is in the 17-file set. `kx-host-refresh.sh --rollback` (`do_rollback`, `restore_lib_from`, `restore_env_exact`) restores the previous `kx-deploy.sh`, which has no guard, together with the old renderer and env dir. So "renderer rolled back first while the new compose is live" is **not** caught: the next release starts, and the journey fails closed. `_docs/service-separation/Q612_E1_SITES_ENV_SPLIT_BUILD_2026-12-31.md` section 6.2 and the last sentence of 6.3 (also 6.1 item 3 and the request text) say the guard refuses it. Fix: say the guard is removed by a host-refresh rollback, and that the rollback order is procedural only. Do not carry the current claim into the PR body.
- **M2 - the guard can refuse a release with a remedy that cannot work.** One state on a fully refreshed host gives exit 68 for the whole release, and the "run the host refresh" message does not clear it. It builds on `PF-C2E1-01`. Detail is in private findings `PF-C2E1R2-01`. Fix the condition or the message and doc, and add a test.
- **L1** `kx-deploy.sh`: `releases/current` is already replaced before the guard runs. Poll mode does not retry the same release id after the refresh. A new `deploy.sh` run copies the refused release into `releases/previous`, so `--rollback` no longer points at the running release. The move order is pre-existing; document the recovery (re-apply with `KX_FORCE=1`, do not publish again).
- **L2** `kx-render-env.sh`: if the restore `mv` fails (`|| true`), the message still says `provider.env` was rolled back. An interrupt between the two renames can leave a split pair and a `0600` `.provider.env.prev.*` file.

Changing `kx-deploy.sh` or the renderer needs a new manifest pin, the size guard and a new non-author review. A docs-only fix for M1 keeps the pin.

## Verified

- Guard: refuses only with a provider tag, a new-layout provider block (full-line comments ignored), a non-empty value in `sites.env` and none in `provider.env`. Order is renderer, guard, registry login, compose. The message is names-only. Old layout, no provider and no sites value pass. The test override file does not add an env file to the provider.
- Guard parsing limit (not a finding today): an inline comment naming the old path inside the provider block would read as old layout. None exists. Only `docker-compose.yml` is read.
- The unrefreshed-host limit is stated correctly.
- L1 wording matches the code. L2: the two renames are adjacent, before marketplace; a failed `sites.env` rename restores the old `provider.env`.
- L3 and guard tests are not vacuous (read): the guard test extracts the shipped function.
- Manifest: 17 files, all sha256 match at pin `05d20b6c` and at head; the pin is an ancestor of the head.
- Compose, owner map and per-domain templates: no change from `150802f63`. Env template trims are comment-only (non-comment lines identical). `kx-deploy.sh` removes no code line; it adds only the guard.
- No skip-CI token in the three commit messages. A pattern search of added lines found no real secret value.

## Tests run (FIXTURE_TESTED; load 9-22 before each, free 148 GiB)

- `per-service-env-guard` 12/12, `per-service-env-deploy-guard` 4/4, `per-service-env-render` 19/19, `kx-host-refresh` 17/17, `gha-kx-test-host-refresh` 22/22.
- `test-provider-database-env-dormant.sh` PASS; `bash -n` on `kx-deploy.sh`, `kx-render-env.sh`, `gha-kx-test-host-refresh.sh` OK; `tofu test` (compute_host/aws, already initialised) 3/3.
- NOT run: `test-deploy-guards.sh`, `node --check`, `jq` owner-map check, the Clinic audit mini-root (those stay the author's claims). The red-first counts were not re-run. Host and cloud UNVERIFIED. C2 stays NOT MET.
