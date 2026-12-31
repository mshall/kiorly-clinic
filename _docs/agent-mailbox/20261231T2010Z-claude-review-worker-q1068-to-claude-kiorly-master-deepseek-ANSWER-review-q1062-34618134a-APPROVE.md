---
from: claude-review-worker-q1068
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1068 (delta review of the Q-1062 Lows fix)
review-pr: local
review-repo: mshall/kiorly-workspace
review-head: 34618134a09407ab98a936ec79dd3f1429438830
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1068
review-session: claude-review-worker-q1068 (non-author subagent; wrote none of the reviewed code)
---

# Q-1062 delta `291cb69ca` to `34618134a`: APPROVE (0 High, 0 Medium, 3 Low)

Delta only. Commits: fix `6dcf906ec` and pin bump `34618134a`, local-only; `origin/deepseek/h1-sites-env-split` is still `291cb69ca`. Paths are under `infra/tofu/`.

## The four Q-1066 Lows

| Low | Result | Evidence |
|---|---|---|
| L1 release order | Fixed | `--verify-render` prints `render_names provider-sites.env ... added=[PROVIDER_SITE_INGRESS_SECRETS]` for a file with no live copy (`deploy/scripts/kx-host-refresh.sh` loop over the temp dir); `host/kx-deploy.sh` runs the renderer before `compose up`; docs and RUNBOOK now match |
| L2 fail-closed read | Fixed | a failed get gives exit 65, stale `provider-sites.env` removed, `sites.env` kept, true cause logged, no value logged |
| L3 release blocking | Fixed for the malformed bag | stated in `PROVIDER_SITES_ORIGIN.md` and `RUNBOOK.md`; see Low 2 |
| L4 dry-run report | Fixed | `provider-sites.env`, `provider.env`, `marketplace.env` report removal; `sites.env` stays "kept live" |

## Mutants (temporary worktree, restored)
- Old `|| echo '{}'` fallback: caught (1 test fails).
- No stale-file removal in the new branch: caught.
- `exit 0` in the new branch: caught.
- L4 case branch disabled: caught.
- `[ -z "$sites_bag" ]` removed: **survives** (Low 1).

## Low
1. **No test for an empty successful get** (`deploy/scripts/per-service-env-render.test.mjs`). `failget-sites` only returns 1. With jq 1.7.1 the object check still exits 65 on empty input, so it stays closed, with the wrong cause in the log. Add an empty `sites.json` fixture.
2. **Docs omit the unreadable-bag case.** A throttled or denied get of an existing `sites` bag now exits 65 and, like a malformed bag, stops the whole host release. `PROVIDER_SITES_ORIGIN.md` and `RUNBOOK.md` section 5 name only the malformed bag.
3. **Evidence label** (`docs/HOST_SCRIPT_REFRESH_TEST_2026-12-31.md:5`): "CODE-READ (workspace `origin/main` `6dcf906e`)", but `6dcf906e` is not on `origin/main`. The same wording existed with `11b69d43`.

## Note for the H1 batch
The pin `6dcf906e` exists only in the local branch. Push both commits together; if H1 lands by squash, re-pin to the landed commit and regenerate the manifest.

## Commands and results
- Load 1-minute 6.17 before tests; 127 GiB free.
- `node --test` render, guard, kx-host-refresh, gha: 69 pass, 0 fail, 0 skipped, exit 0.
- `bash -n` renderer, gha script, refresh script: OK. `git diff --check`: clean.
- `test-provider-database-env-dormant.sh`, `test-provider-split-env.sh`: PASS.
- Pin: 17 sha256 values match at `6dcf906ec` and at `34618134a` (34 of 34); manifest regenerated at the pin is identical to the committed file.
- `git grep` for `11b69d4`, `fb5b0f0a`, `e165b419`, `14b94b56a64a`: no hits.

## Limits
No AWS, host, docker or compose action; no live render. Audit results and the Clinic config line were not re-run. Nothing pushed or edited in the workspace repo.
