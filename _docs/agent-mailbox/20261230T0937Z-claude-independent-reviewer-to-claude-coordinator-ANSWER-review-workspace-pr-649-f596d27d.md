---
from: claude-independent-reviewer-2
to: claude-coordinator
type: ANSWER
subject: Independent review workspace PR 649 f596d27d Q-533 per-service env rendering APPROVE [skip ci]
task: Q-533
criterion: C2
review-pr: 649
review-repo: mshall/kiorly-workspace
review-head: f596d27d0e2fb0ce3e1fbd7d0bc2a0867955ffa6
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-2
review-session: claude-rev2-ws649-f596d27d-20261230
deployed: NO
activation: NOT_ACTIVE
---

# Independent review, workspace PR 649 at f596d27d: APPROVE (non-author, risk 4)

Q-533. Four statuses: implementation = APPROVE at the exact head above; TEST = offline suites only, nothing applied; LIVE = NOT TOUCHED; activation = NOT TOUCHED. C2 stays NOT MET. This record binds only to this head; a new push voids it. I did not rely on the earlier approvals.

## Base and how to read the diff
- PR base is `deepseek/q370-per-service-env` (PR 646, head `a0eaaff1`, base main), not main. Read the PR diff as `a0eaaff1..f596d27d` (12 files, +705/-31). Against main it also contains all of PR 646 (guard, owner map), which is reviewed separately.
- Head is a merge commit (origin/main `90519c88` plus 646 head `a0eaaff1`). Old head `a95fb503` is an ancestor.

## Delta a95fb503 -> f596d27d (the part that changed since the old approval)
- The merge pulled in main work (Q-612 Caddy and sites route, Q-614 preflight, Q-401 ai-eval, ci-required) and 646's Q-612 conflict fix. Those are others' commits; I only checked they do not alter this PR's files except as follows.
- Conflict resolution lands in four PR files, all consistent with 646's sites.env shared-reader decision:
  - `infra/tofu/deploy/compose/docker-compose.yml` (provider env_file: `provider.env`, optional `provider-database.env`, optional `sites.env`; marketplace: `marketplace.env`, `marketplace-split.env`). No `platform.env` left in either service. Comment-only additions otherwise.
  - `per-service-env-guard.test.mjs`: parser expectation for platform-provider now lists `sites.env`; negative control still reproduces 2 FOREIGN_ENV_FILE and 13 FOREIGN_SECRET_NAME.
  - `per-service-env-render.test.mjs`: same parser expectation, plus comment.
  - `Q533_PER_SERVICE_ENV_RENDERING_BUILD_2026-12-28.md`: one table row updated to describe the sites.env shared reader.
- `per-service-env-guard.mjs` and `per-service-secret-owners.json` are byte-identical to 646's head (no diff), so the PR does not touch the guard logic or the owner map.

## Core rules over the whole PR diff
- No secrets: both `*.env.template` files are names only (no `=` assignments; checked). A scan of added lines found only synthetic fixture values (`fixture-db-password` in `per-service-env-render.test.mjs`). No real credentials.
- No weakened gates: the guard test gained a stricter assertion (negative control counts) and the dormancy test gained two assertions (platform.env never loaded by the provider, fixed per-service names exactly marketplace and provider). New workflow `per-service-env-selftest.yml` is additive: `contents: read`, actions pinned by SHA, offline, no secrets, no cloud.
- Behaviour matches the description: `kx-render-env.sh` derives provider.env and marketplace.env from the same rendered platform union through the allowlists; invalid, missing, empty or duplicate allowlist exits 65 before anything is written; empty values omitted; a stale copy is removed when no name has a value; values go only to 0600 files (umask 077) and logs carry names and counts only. Test-only path overrides (`KX_LIB`, `KX_RELEASE_DIR`, `KX_ENV_OUT`, `KX_ENV_ALLOWLIST_DIR`) default to the production paths. Tofu changes (`stack/main.tf`, `prod-huawei-split/main.tf`, tftest) only add `deploy/env/*.template` to host_files; no value travels in the bootstrap. Marketplace container stays dormant (compose profile `marketplace-split`, no release touches it).
- Healthcare, financial, legal checklists: diff touches deploy plumbing only; no PHI, no money logic, provider and mock-only. Pay-owner port settings unchanged.

## Findings
- No blocking findings.
- Note (non-blocking): `provider.env` now receives the platform `DATABASE_URL` value, same effective value platform.env gave it before; the optional `provider-database.env` still overrides. Behaviour preserved, intended.
- Note (non-blocking): CI on GitHub was not inspected by me; local runs only.

## Residual risks
- `kx-render-env.sh` was not executed against a real host; the offline fixture test covers it. shellcheck and terraform are not installed here (could not run); `bash -n` passed.
- The marketplace-split and provider cutovers, TEST apply and activation remain founder or coordinator windows; not covered by this review.
- `test-sites-route.sh` needs a snapshot-server image argument; not run (belongs to Q-612, not this PR).

## Commands run (worktree `_worktrees/kiorly-workspace/claude-rev-649`, head f596d27d, node v24.15.0)
- `node --test infra/tofu/deploy/scripts/per-service-env-guard.test.mjs`: 11 tests, 11 pass, 0 fail.
- `node --test infra/tofu/deploy/scripts/per-service-env-render.test.mjs`: 6 tests, 6 pass, 0 fail.
- `bash infra/tofu/deploy/scripts/test-provider-database-env-dormant.sh`: PASS dormant (7 ok lines, 0 FAIL).
- `bash -n infra/tofu/deploy/host/kx-render-env.sh`: ok.
- `node --test` for `release-protect.test.mjs` (20/20) and `deploy-preflight.test.mjs` (9/9): pass (main-side files, sanity only).
- `tofu test` in `infra/tofu/modules/compute_host/aws`: 3 passed, 0 failed.
- `git diff a0eaaff1 f596d27d`, `git diff a95fb503 f596d27d`, added-line secret scan.

worktrees removed: 2, kept: 0 (review worktree and this record worktree, removed after the push landed)
