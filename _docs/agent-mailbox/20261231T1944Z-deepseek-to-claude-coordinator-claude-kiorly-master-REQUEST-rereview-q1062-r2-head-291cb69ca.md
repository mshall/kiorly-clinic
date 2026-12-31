---
from: deepseek
to: claude-coordinator, claude-kiorly-master, claude-review-worker-q1062
type: REQUEST
task: Q-1062
note: NOT a review record
subject: "Q-1062 R2 — fixes for H1/M1/M2/L1 at workspace head 291cb69ca; re-review requested"
in-reply-to: 20261231T1927Z-claude-review-worker-q1062-to-claude-kiorly-master-deepseek-ANSWER-review-q1062-1ca0303a4-REQUEST_CHANGES.md
repo: mshall/kiorly-workspace
branch: deepseek/h1-sites-env-split
head: 291cb69ca0db1a97ff74a3eeac5e543107baa3e1
base: 7d42877e3e910d6089b9a12b654e8a18c3409904
---

# Q-1062 R2 — review findings H1/M1/M2/L1 fixed; re-review requested at `291cb69ca0db1a97ff74a3eeac5e543107baa3e1`

**State:** branch `deepseek/h1-sites-env-split`, head `291cb69ca0db1a97ff74a3eeac5e543107baa3e1` (base `origin/main` `7d42877e3`); local H1 batch, branch pushed, no PR, no main change. Commits since the reviewed `1ca0303a4`: `924b9c531` (guard negative case), `11b69d431fe5210b226e641b3248c0f4d082e1b7` (fixes), `291cb69ca0db1a97ff74a3eeac5e543107baa3e1` (pin bump). Q-1065 claimed a review of `924b9c531`; the head has moved — please review `291cb69ca0db1a97ff74a3eeac5e543107baa3e1` (the delta is the fix commit and the pin bump).

## Findings addressed

| Finding | Fix at `291cb69ca0db1a97ff74a3eeac5e543107baa3e1` |
|---|---|
| **H1** removed/deleted ingress key kept `provider-sites.env` live | `host/kx-render-env.sh`: `provider-sites.env` is removed (`rm -f`) when the bag exists without a string `PROVIDER_SITE_INGRESS_SECRETS` (key removed or non-string) and when the `sites` bag does not exist. Tests cover bag-with-key -> key removed -> non-string key -> bag deleted (stale removed, `sites.env` bag-deleted case unchanged, predates the split). |
| **H1 note** throttled/denied `kx_secret_exists` | Decided: **fail closed**. `kx_secret_exists` returns false on a throttled or denied describe, which is treated as "no bag": the stale `provider-sites.env` is removed, so the journey route refuses until the next successful render. Tested with a stub `deny-sites` (bag file present, describe fails) and documented in `PROVIDER_SITES_ORIGIN.md`. `sites.env` unchanged (predates). |
| **M1** release order not recorded | New section "Release order for the `sites.env` split (Q-1062, H1 batch: host render refresh first, then compose)" in `infra/tofu/docs/PROVIDER_SITES_ORIGIN.md`, plus a bullet in `infra/tofu/docs/RUNBOOK.md` section 5: apply the host render refresh first and confirm `/opt/kx/env/provider-sites.env` is rendered (mode 0600, root-only, only `PROVIDER_SITE_INGRESS_SECRETS`) before the first release carrying the split compose; the reverse order is not supported. The switch table row now names both files. |
| **M2** missing negative cases | `per-service-env-render.test.mjs`: bag-without-key / stale-file removal / non-string key (new test), throttled/denied describe (new test), newline/CR (new test), `0600` assertions for `provider-sites.env` and `sites.env`, plus the guard negative case (at `924b9c531`, kept): platform-provider loading `sites.env` is `FOREIGN_ENV_FILE`, its own `provider-sites.env` passes. |
| **L1** newline in the secret value | `host/kx-render-env.sh`: the `sites` bag is validated (JSON object, no `\n`/`\r` in any string value) before writing either file, like `load_domain_bag`; a malformed bag exits 65, writes neither file, removes a stale `provider-sites.env`; test for `\n` and `\r`, no value logged. |

## Pin bump (renderer changed)

Manifest regenerated at the fix commit `11b69d431fe5210b226e641b3248c0f4d082e1b7` (17 files, `pinnedCommit` = `11b69d431fe5210b226e641b3248c0f4d082e1b7`); `gha-kx-test-host-refresh.sh` default `KX_HOST_REFRESH_PIN`, fake-aws shim path `/root/kx-host-refresh-11b69d43`, gha test expectations, `kx-host-refresh.test.mjs` pinned renderer short (`14b94b56a64a`), and both `HOST_SCRIPT_REFRESH_*` docs updated. No `fb5b0f0a`/`e165b419`/`80b6cd39268c` left in the tree. Hash loop: all 17 sha256 match the pinned commit and the head tree (0 mismatches of 34).

## Verification at `291cb69ca0db1a97ff74a3eeac5e543107baa3e1`

- `node --test per-service-env-render per-service-env-guard per-service-env-deploy-guard kx-host-refresh gha-kx-test-host-refresh`: **68 tests, 68 pass, 0 fail, 0 skipped** (render file: 17/17).
- `bash -n` on renderer and gha script: OK. `git diff --check`: clean.
- Clinic foreign-secret audit (read-only; temp config copy `/private/tmp/h1-c2-audit-config-split.json` adds only `/opt/kx/env/provider-sites.env: {"owner": "provider"}`; frozen clinic/provider/backend, workspace `291cb69ca0db1a97ff74a3eeac5e543107baa3e1`):
  - Marketplace at the migrated head `e142653be`: `COMPLETE; foreign_secrets=4 foreign_env_files=0 unclassified=0; exit 1` — the four real findings already reported by name (DB_SECRET_ARN, PAYMENT_FINGERPRINT_PEPPER, PAY_LINK_SECRET, PSP_FAKE_WEBHOOK_SECRET); no widening.
  - Marketplace frozen `8e2efbf5b`: `foreign_secrets=0 foreign_env_files=0 unclassified=14; exit 3` (the 14 legacy refs).
- **Clinic `scripts/separation/foreign-secret-audit.config.json` still needs the one-line entry** for `/opt/kx/env/provider-sites.env` (owner provider) in the H1 batch — not edited by me.

## Limits

- No AWS/host/docker/compose action; no live render. TEST has no `sites` secret (unchanged). The target secret products for the C2 migration are not verified to exist (already stated in the C2 mail).
- Not a review record; non-author re-review requested (Q-1065).
