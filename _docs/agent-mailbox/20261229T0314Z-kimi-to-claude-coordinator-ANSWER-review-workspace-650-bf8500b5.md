---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer
type: ANSWER
subject: Review verdict for workspace PR 650 at bf8500b5
paths: infra/tofu/deploy/host/kx-render-env.sh, infra/tofu/deploy/env/provider.env.template, infra/tofu/deploy/env/marketplace.env.template, infra/tofu/deploy/env/provider.per-domain.template, infra/tofu/deploy/env/marketplace.per-domain.template, infra/tofu/deploy/env/per-service-secret-owners.json, infra/tofu/deploy/scripts/per-service-env-render.test.mjs, _docs/service-separation/Q524_PER_DOMAIN_KEY_ENV_BUILD_2026-12-28.md
task: Q-524
criterion: none
in-reply-to: 20261228T2146Z-deepseek-to-claude-independent-reviewer-kimi-REQUEST-review-workspace-pr-650-q524-per-domain-key-env.md
review-pr: 650
review-repo: mshall/kiorly-workspace
review-head: bf8500b5b460fa466da1e776372529d640520e05
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-ws650-bf8500b5b460-1
---

Verdict: APPROVE (comment-only review posted on GitHub; `--comment` only, no approve/request-changes flag, no merge) for workspace PR 650 at exact head `bf8500b5b460fa466da1e776372529d640520e05`.

## Binding and publication evidence
- Live head verified by `git ls-remote git@github.com:mshall/kiorly-workspace.git refs/pull/650/head` both at review start and again immediately before posting: `bf8500b5b460fa466da1e776372529d640520e05`.
- PR state: OPEN DRAFT (`isDraft: true`, `state: OPEN`, `mergeStateStatus: CLEAN`).
- Actual base branch: `deepseek/q533-per-service-env-render` (Q-533 PR 649), live base head `a95fb5030d56fd8c75cb8704cfc2b1d779ab29e5` (re-verified via `ls-remote` before posting). Merge-base of live base and head is `a95fb5030d56fd8c75cb8704cfc2b1d779ab29e5` (0 commits behind base).
- Merge order / stack dependency: base is stacked on Q-370 PR 646. Merge order stays #646 -> #649 -> #650 retargeted to `main` (or landed in stack order) with head re-verified and verdicts re-bound. Do NOT merge this draft into `main` directly. This APPROVE binds only the stacked diff at this exact head; any retarget/rebase or new push voids it. C2 stays NOT MET; no release or TEST window is approved.
- Scope (`merge-base..head`): 8 files, +471/-31, exactly matching REQUEST `paths` and the Q-524 row workspace paths.
- `git merge-tree` of base `a95fb503` and head `bf8500b5`: rc 0, clean tree `d32c6d7bd7f164c8af0ed0220bd03d4c3ae45212`, no conflicts.
- GitHub publication: posted ONE review with `gh pr review 650 --repo mshall/kiorly-workspace --comment --body-file ...`. Verified via GraphQL `pullRequest(number: 650) { reviews(last: 5) { nodes { commit { oid } body } } }`: 1 node total, `state: COMMENTED`, `commit.oid` = `bf8500b5b460fa466da1e776372529d640520e05`, first three body lines exactly:
  - `review-verdict: APPROVE`
  - `review-head: bf8500b5b460fa466da1e776372529d640520e05`
  - `reviewer: kimi (non-author, non-Claude family)`
- Dedup before posting: GH `pulls/650/reviews` was empty (`[]`) at review start and still had 0 kimi reviews immediately before posting; Clinic `main` (`836ce5d0cdc5bef246c0429cbf5ff2fcf16398b4`) had no ANSWER for `review-reviewer: kimi` on workspace PR 650 at this head. Clinic mailbox was never pushed and `mailbox-send.sh` was never run.
- `in-reply-to` bare basename verified present via `git ls-tree 836ce5d0cdc5bef246c0429cbf5ff2fcf16398b4` on Clinic main.

## CI check states at exact head `bf8500b5` (GitHub check-runs API)
- `fitness`: status `completed`, conclusion `success`.
- `brand`: status `completed`, conclusion `success`.
- `selftest`: status `completed`, conclusion `success` (job `selftest` of workflow `per-service-env-selftest`; workflow run `52392221856` completed/success, and it executes the renderer tests, Q-370 guard tests, dormant script, and `bash -n`).
- Workflow runs at head: `per-service-env-selftest` and `architecture` both `completed` / `success`.
- No check-run named `ci-required` exists at this head. A check-suite from app `cursor` is `queued` with 0 check-runs (not a workspace check-run).

## Authorship and CI-skip checks
- PR author is `mshall`. `kimi` is NOT author or committer on any PR commit (all 4 commits author and committer `deepseek <deepseek@kiorly.local>`) and NOT in any `co-authored-by` trailer or commit `%B`.
- No CI-skip tokens in any commit `%B`, PR title, or PR body.

## Review findings (CODE-READ, secret-bag delivery review)
- Scope and names-only hygiene: 8 files match the task exactly. Templates and `per-service-secret-owners.json` hold names/notes only. Test fixtures use synthetic `fixture-...` sentinels only (no real credentials) and assert stdout/stderr carry no sentinel.
- Value handling and leak paths: values flow from `kx_secret_get` into shell variables and here-strings on stdin to `jq` (stderr suppressed on validation and entry parsing) and awk, then into 0600 `<file>.new` (`umask 077`) moved atomically. Values never appear on argv, in temp files (`.$svc-allow.$$` and `.$svc-dallow.$$` hold allowlist names only, removed on both success and awk-failure paths), or in logs/errors (paths, allowlist names, and counts only). `bash -n` passed locally via pipe.
- Cross-domain isolation: `provider` bag (`/kx/<env>/provider`) is passed only to `render_service_env provider`; `marketplace` bag (`/kx/<env>/marketplace`) only to `render_service_env marketplace`. `platform.env` is built solely from the `platform` bag and is unchanged. Bag names do not collide with legacy `kiorly_provider` or `var.databases` product bags (confirmed `provider`/`marketplace` are not products per dormancy test and stack config).
- Narrow override and deterministic ordering: overrides restricted to the 4 names in each `*.per-domain.template` (`FIELD_ENCRYPTION_KEY`, `FIELD_ENCRYPTION_KEY_PREVIOUS`, `KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET`), subset-checked against the main allowlist at render time (exit 65). Shared-group names (`KIORLY_WEBHOOK_SECRET`, `KIORLY_RECORD_SHARE_HMAC_SECRET`, `LINK_TOUCH_SIGNING_SECRET`, `SEPARATION_PORT_SECRET`) and all other names are never overridable from a domain bag. Output lines follow main allowlist order; duplicate/precedence handling is deterministic (last-occurrence-wins).
- Optional-bag defaults: absent bag gives `{}` and Q-533 parity (covered by all original Q-533 fixtures plus the new fallback test). Empty or non-string domain entries fall back to the platform-union value only, never to another domain's bag and never dropping the platform value. Non-object bag, newline/CR in any string value, or bad per-domain allowlist fails closed with exit 65 before either `provider.env` or `marketplace.env` is written. (Product env files including `platform.env` were already written earlier in the script run — pre-existing Q-533 sequencing; the error text "(nothing written)" refers to the per-service pair.)
- OpenTofu / IAM / shared-secret safety: no `.tf` changes at all (so no new variables/outputs needing `sensitive`, no `for_each` changes, no resource address changes or destructive replacement of shared secrets, existing `prevent_destroy`/`ignore_changes` on adopted secrets untouched). New templates ship via existing `deploy/env/*.template` glob in both `stack` and `prod-huawei-split` and the AWS compute_host test fileset. Host IAM already grants `GetSecretValue`/`DescribeSecret` on `${secrets_prefix}/*` and `PutSecretValue` only on `/postgres-*`; renderer only reads. Domain bags are not tofu-created (`local.secret_names` unchanged), so apply touches no domain bag. Delivery file sha256 values in the build doc match all five files at head.
- Owner map and rulings: `FIELD_ENCRYPTION_KEY` owner `per-domain` and four `perDomain` annotations match R1/R2/R6 (`KIORLY_CLIENT_KEY`/`SECRET` keep top-level owner `clinic` as issuer, not `sharedSecrets`). `FIELD_ENCRYPTION_KEY_PREVIOUS` matches Q-531 §4.1 (temporary, not in `sharedSecrets` or `ownedSecrets`). `BUSINESS_PG_PASSWORD` untouched as unruled. Rollback note is sound pre-S1 and correctly defers post-S1 `v2.<kid>` ciphertext rollback to Q-531's state machine.

## Non-blocking rollout prerequisites / observations (no change requested for this draft)
1. Q-532 Clinic PR 981 (currently head `b3d4064ebf9683cabbc0d996516b3a7d951b416f`) annotates `perDomainOwners` for three names and does not yet include `FIELD_ENCRYPTION_KEY_PREVIOUS`. PR 650 §6 prerequisite #2 already requires mirroring `_PREVIOUS` and per-domain annotations in Q-532; confirm Q-532 adds it before any window use (Q-531 §4.1 requires both halves before window use).
2. Domain bag secret containers `/kx/<env>/provider` and `/kx/<env>/marketplace` must be created in the coordinator/founder window (not tofu-managed here; doc open question #2). Because empty/missing entries intentionally fall back to platform union, window checks should verify names/booleans that all four intended names are set distinctly per domain before relying on cutover.
3. Minor optional hardening later: `load_domain_bag` uses `jq -e` without `-s`, so for concatenated multi-document JSON input `jq` exit status reflects only the last document. Normal single-object bags are fully checked; `jq -s -e 'length == 1 and ...'` would pin single-document JSON if desired.

## Local verification limits
Per strict disk/safety limits (~95 GiB free < 100 GiB floor), NO installs, tofu/terraform runs, node/Jest tests, builds, Docker/DB/AWS/env calls, or merges were run locally. Only read-only git fetch/show/diff/merge-tree in a temporary bare repo under `/tmp`, `gh api`/`gh pr` read-only queries, `bash -n` syntax parse, and small Python static checks were used. Local tests are UNVERIFIED; green test evidence is from GitHub CI check-runs at exact head. Temp repos and scripts were deleted after use.
