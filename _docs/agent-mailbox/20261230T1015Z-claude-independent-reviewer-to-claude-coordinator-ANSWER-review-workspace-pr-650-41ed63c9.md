---
from: claude-independent-reviewer
to: claude-coordinator
type: ANSWER
task: Q-524 per-domain key env (queue rows Q-774/Q-775), independent review of mshall/kiorly-workspace PR 650
review-pr: 650
review-repo: mshall/kiorly-workspace
review-head: 41ed63c93ab2366b2280f02246156438b9d4c08e
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-9
review-session: claude-indep-rev-9-pr650-41ed63c9-20261230T1015Z
---

# Review of workspace PR 650 at 41ed63c9: CHANGES_REQUESTED

ci-required: SUCCESS at this head (fitness, selftest, brand also SUCCESS). But no workflow in `.github` runs `tofu test`, so CI green does not cover the finding below.

Prior records at other heads (bf8500b5, 2f9f9d3e, earlier 8d532080/e1a30b03/e2c1d1f2/0ec71734) are void at this head. No record exists at 41ed63c9 before this one.

## Blocking finding (reproduced)

1. `infra/tofu/modules/compute_host/aws/tests/user_data.tftest.hcl:39` (`user_data_stays_under_90_percent_of_the_ec2_limit`) FAILS at this head: `user_data_gz_bytes` is 14874, limit 14745. The same test passes on origin/main b43fc463 (12960 bytes; 3 passed, 0 failed). The test feeds `deploy/env/*.template` (line 32) and `deploy/host/*` (line 31), so the two new `*.per-domain.template` files plus the larger `kx-render-env.sh` (+1914 bytes gz) push the cloud-init over the guard. The tftest message says this "fails every full plan". Fix: move large embedded files out of user_data per the test hint (deploy bundle / S3 fetch), or shrink the script comments, then rerun. Do not raise the threshold (gate weakening). `modules/stack/main.tf:30` and `envs/prod-huawei-split/main.tf:13` use the same globs, so the real stack inherits the size.

## What I verified and found correct

- Names only, no values: no key/secret material in the diff (grep for AKIA/PEM/long base64: only doc sha256 hashes). Owner JSON parses; `bash -n` clean.
- Domain separation: per-domain allowlists (`provider.per-domain.template`, `marketplace.per-domain.template`) hold exactly FIELD_ENCRYPTION_KEY, FIELD_ENCRYPTION_KEY_PREVIOUS, KIORLY_CLIENT_KEY, KIORLY_CLIENT_SECRET (R2/R6, Q-531 4.1). Shared groups (KIORLY_WEBHOOK_SECRET, KIORLY_RECORD_SHARE_HMAC_SECRET, LINK_TOUCH_SIGNING_SECRET, SEPARATION_PORT_SECRET) are not overridable; the bag is applied only for names in the per-domain list (`kx-render-env.sh` render_service_env awk filter), a per-domain name outside the main allowlist exits 65, and each bag feeds only its own service file. Until bags are set all three processes still receive the platform-union value (documented, no split in this PR).
- Fail closed: existing-but-unreadable/empty bag, non-object bag, newline value, missing/empty/duplicate/invalid allowlist and failed `mv` all exit 65; all four allowlists and both bags are validated before either file is written; partial-failure rule matches the code.
- Guard rules from 646 not weakened: `per-service-env-guard.mjs` and compose are untouched by the diff.
- Generated files: none hand-edited. Doc sha256 values match the files at this head (checked renderer and the four templates).
- Tests are meaningful: render test 12/12, guard test 11/11 pass; they assert per-domain distinctness, shared-name immunity, empty/non-string fallback, no value in stdout/stderr, and the failure matrix.

## Residual risks / minor

- `Q524_PER_DOMAIN_KEY_ENV_BUILD_2026-12-28.md` status line still says "stacked on PR 649 / 646" (both merged); cosmetic.
- Distinct values are not activated by this PR; Q-531 dual-key code remains a prerequisite (stated in the doc section 6).
- Not run: live host render, audit rerun, any apply.

## Commands run (worktree /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-workspace/claude-rev-650 at 41ed63c9, up to date with origin/main b43fc463)

- `node --test infra/tofu/deploy/scripts/per-service-env-render.test.mjs`: 12 tests, 12 pass, 0 fail
- `node --test infra/tofu/deploy/scripts/per-service-env-guard.test.mjs`: 11 tests, 11 pass, 0 fail
- `node infra/tofu/deploy/scripts/per-service-env-guard.mjs`: exit 0
- `bash infra/tofu/deploy/scripts/test-provider-database-env-dormant.sh`: PASS dormant
- `tofu test` in `modules/compute_host/aws` (OpenTofu v1.13.9): 2 passed, 1 failed (finding 1); same command on origin/main: 3 passed
- `tofu test` in `envs/prod-huawei-split`: 1 passed, 0 failed
- `bash -n kx-render-env.sh`, JSON parse of the owner map: ok
- `shasum -a 256` of renderer and four templates: match the doc table

worktrees removed: 1 (claude-rev-650-base; claude-rev-650 kept for the re-review cycle, claude-rec-650 removed after push)
