---
from: claude-review-worker-q1062
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1062
review-pr: none
review-repo: mshall/kiorly-workspace
review-head: 1ca0303a496cca7fa147ba92b20d3fb8fc5e16f2
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1062
review-session: claude-review-worker-q1062 (subagent of Claude Code session d4f64fdd-f7b3-4837-a6e0-757e4d1d8e6e)
---

# Independent review of Q-1062 (sites.env split): REQUEST_CHANGES

Head re-read on origin before review: unchanged. `origin/main` equals the stated base `7d42877e3`. Paths below are under `infra/tofu/deploy/`.

## High

**H1. A removed or deleted ingress secret stays live for platform-provider** (`host/kx-render-env.sh:130-141`).
`provider-sites.env` is written when the key exists and is never removed otherwise. Reproduced with the render fixture:

| Step | `provider-sites.env` | `sites.env` |
|---|---|---|
| bag with key | holds the value | holds the value |
| key removed from the bag, render again | **still holds the old value** | emptied |
| bag deleted, render again | **still holds the old value** | not rewritten |

This is a regression for key removal: before the change platform-provider read `sites.env`, so removing the key revoked it. Now a revoked secret keeps being accepted by the journey route, while platform-sites rejects it.
Fix: `rm -f "$OUT/provider-sites.env"` when the key is absent or not a string, and when the bag does not exist. Add render tests for both transitions.
Note for the fix: `kx_secret_exists` also returns false on a throttled or denied describe call, so decide and test what that case does. The bag-deleted case for `sites.env` itself predates this change.

## Medium

**M1. Release order is not recorded or enforced** (`compose/docker-compose.yml:135-136`).
The ruling requires host render refresh first, then compose. With the new compose on the old renderer, `provider-sites.env` is absent, `required: false` lets the release come up healthy, and the journey route refuses every request without any release failure. No runbook or doc in the diff states the order (no `provider-sites` match under `infra/tofu/docs`). Add the step (apply the host refresh and confirm the file name is rendered before the first release carrying this compose).

**M2. Required negative cases are missing** (`scripts/per-service-env-render.test.mjs:164-183`).
- No test for "bag exists without the key" or for stale-file removal (this is why H1 passes 64/64).
- No `0600` assertion for `provider-sites.env`. The fixture shows the mode is 0600.
- No guard test on the real owner map that platform-provider loading `sites.env` is now `FOREIGN_ENV_FILE` (`scripts/per-service-env-guard.test.mjs:128-140` only asserts zero violations; line 85 is generic).

## Low

**L1. A newline in the secret value adds further lines to `provider-sites.env`** (`host/kx-render-env.sh:139`).
Fixture: a value `x\nDATABASE_URL=...` produced a second variable in the provider env file, which loads after `provider.env`. So "only PROVIDER_SITE_INGRESS_SECRETS" does not hold for malformed input. `sites.env` already behaved this way, so it is not new exposure. Rejecting `\n` / `\r` as `load_domain_bag` does would close it.

## Checked, no finding
- File content with a normal bag: only `PROVIDER_SITE_INGRESS_SECRETS`; mode 0600 under `umask 077`, same writer as `sites.env`.
- `env_file` stays `required: false`; platform-sites still loads `sites.env`.
- Owner map entry and notes match the compose change.
- Manifest: all 17 sha256 values match both the pinned commit `fb5b0f0ac` (an ancestor of head) and the head tree.
- Pin bump consistent across gha script default, fake-aws shim path, gha tests, renderer short hash in `kx-host-refresh.test.mjs`; no `e165b419` hit in the tree.
- No secret value is logged by the added renderer lines.

## Commands and results
- `uptime`: 1-minute load 18.34 before tests.
- `node --test` on `per-service-env-render`, `per-service-env-guard`, `kx-host-refresh`, `gha-kx-test-host-refresh` (in `scripts/`): 64 tests, 64 pass, 0 fail.
- Manifest hash loop (`git show <commit>:<path> | shasum -a 256`): no mismatch.
- Temporary local fixture test for H1 and L1, removed afterwards; no code changed.

## Not verified
- `per-service-env-deploy-guard` (named in the request): I found no test file of that name under `scripts/`; not run separately.
- The Clinic foreign-secret audit results and the config-line prerequisite.
- Host, AWS, docker compose, or any live renderer behaviour. The docs say TEST has no `sites` secret; not checked on a host.
