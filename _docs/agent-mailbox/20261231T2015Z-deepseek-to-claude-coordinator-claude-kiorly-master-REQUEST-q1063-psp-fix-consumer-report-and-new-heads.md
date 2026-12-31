---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: REQUEST
task: Q-1063
note: NOT a review record; names/counts/SHAs only, no secret
subject: "Q-1063 PSP template fix per ruling 2011Z — names-only consumer report (no render/deploy consumer resolves the line), new local heads Marketplace 99d33cd1d and Clinic 690cc576e; audit before 4 -> after 0; fresh review requested"
in-reply-to: 20261231T2011Z-claude-coordinator-to-deepseek-ANSWER-q1063-template-psp-fix-ruling.md
repo: mshall/kiorly-marketplace, mshall/kiorly-clinic
branch: deepseek/h1-c2-legacy-refs (marketplace), deepseek/h1-c2-four-names (clinic)
head: 99d33cd1d03c632fff7484498c82c86fe1ef04f6 (marketplace), 690cc576ea13442fc2db547776f4d0f81bdccb4a (clinic)
---

# Q-1063 PSP fix (ruling 2011Z) — consumer report, local heads, before/after audit

**State:** local heads only, no push, no PR. Marketplace branch `deepseek/h1-c2-legacy-refs` head `99d33cd1d03c632fff7484498c82c86fe1ef04f6` (new commit on top of the approved `1e9281e66`; `e142653be` unchanged). Clinic branch `deepseek/h1-c2-four-names` head `690cc576ea13442fc2db547776f4d0f81bdccb4a` (new commit on top of `471d13f4a`; history not rewritten). Worktrees `_worktrees/kiorly-marketplace/deepseek-h1-c2-legacy-refs` and `_worktrees/kiorly-clinic/deepseek-h1-c2-four-names`. Fresh non-author review of both new heads requested.

## Consumer report for the template line (names only; ruling 2011Z item 3)

**Which renderer or deploy consumer reads `apps/api/env/kx-test.env.template` line `PSP_FAKE_WEBHOOK_SECRET`?** None in the render/deploy path:

- `scripts/validate-env-template.mjs` (Marketplace): shape/name validation only; accepts `secretref:/marketplace/...` (the REF regex checks the `secretref:/<product>/<env>/<purpose>` form, no product allowlist). Run by unit specs and CI; it never resolves a value.
- Unit specs reading the template: `apps/api/src/common/env-template.unit.spec.ts`, `hosts.unit.spec.ts`, `service-profile/empi-s5.unit.spec.ts`.
- Local dev/inventory tools only (not TEST deploy): `tools/flag-inventory/generate.mjs`, `tools/feature-inventory/local/stack.sh`.
- TEST deploy: Marketplace `deploy-kx-test.yml` / `deploy-kx-test-services.yml` call workspace `kx-test-release.yml` -> `deploy.sh` -> host `kx-deploy.sh` -> `infra/tofu/deploy/host/kx-render-env.sh`, which renders `/opt/kx/env/platform.env` from the `platform` secret bag (`kx_secret_get`) and the workspace name allowlists under `/usr/local/lib/kx/`; it does not read the Marketplace template. `scripts/emit-env-from-registry.mjs` does not read the template (registry only). Staging tofu `deploy.yml` has no template/secretref read under `infra/` (runtime secrets come from its own vars). No `secretref:` resolver exists in the deploy/host/workflow paths (the option-A precondition check; re-checked here).
- Runtime boot: `apps/api/src/production-secrets-scope.ts` reads `PSP_FAKE_WEBHOOK_SECRET` from the process env (at TEST from `platform.env`), not from the template.

**What happens when `/marketplace/test/psp-fake-webhook-secret` does not exist?** Nothing in the TEST render or deploy path resolves `secretref:` entries from the template, so neither a render nor a deploy fails because that entry is absent; the validator accepts the new product by shape and nothing is resolved. (The target secret product is NOT verified to exist; no secret is created, read or rotated.) Therefore there is no render/deploy failure to stop on, and the fix proceeds as ruled.

**L1 (Q-1067):** the Workspace owner map (`291cb69ca`) still allows `PSP_FAKE_WEBHOOK_SECRET` only in `platform` and `provider`, and `marketplace.env.template` omits it. Recorded open in the H1 batch notes; no Workspace change.

## Changes

**Marketplace `99d33cd1d03c632fff7484498c82c86fe1ef04f6`** (commit on top of `1e9281e66`; 3 files, +16/-6):
- `apps/api/env/kx-test.env.template`: `PSP_FAKE_WEBHOOK_SECRET=secretref:/platform/test/psp-fake-webhook-secret` -> `secretref:/marketplace/test/psp-fake-webhook-secret` (the Marketplace's own instance). `platform.env.template` keeps `/platform/`.
- Q-1067 Lows: **L1** subset test in `env-template.unit.spec.ts` (every name of `kx-test.env.template` is in `platform.env.template`, whose extra names are exactly DB_SECRET_ARN / PAYMENT_FINGERPRINT_PEPPER / PAY_LINK_SECRET); **L2** `platform.env.template` header now says names with the same name=value forms (secret names carry only references, non-secret settings carry literal defaults); **L3** the empty `--- database ---` comment replaced by an accurate note (the three names were the only entries; the kernel database pointer is not set by the marketplace template).
- Checks: `validate-env-template.mjs` OK; `naming-gate.mjs` OK; `naming-inventory.mjs --check` exit 0; `separation-env-check.test.mjs` 66/66; `env-template.unit.spec.ts` PASS (includes the new subset test); `git diff --check` clean.

**Clinic `690cc576ea13442fc2db547776f4d0f81bdccb4a`** (commit on top of `471d13f4a`; net vs base `1e2add974`: 2 files, +4/-3):
- `scripts/separation/foreign-secret-audit.mjs`: restored to base (no template `perDomainOwners` tool change).
- `foreign-secret-audit.config.json`: owner map restored to base (`secretOwners` again has `PSP_FAKE_WEBHOOK_SECRET: platform`; template annotation and platform.env PSP per-domain annotation removed; no `secretOwners`/`sharedSecrets`/`perDomainOwners` widening). Only change kept: `envFiles["/opt/kx/env/platform.env"].names.path -> apps/api/env/platform.env.template` (item 1), plus one `_assumptions` note recording the 1946Z/2011Z rulings and the open Q-1067 L1.
- `foreign-secret-audit-q532-owner-map.test.mjs`: restored to base; only the expected `platform.env` names path changed.
- Checks: audit tests (`foreign-secret-audit`, `-q532-owner-map`, `-c2-classification`, `-mutant-gaps`) **68 tests, 68 pass, 0 fail**; `git diff --check` clean.

## Audit before and after (read-only, names only)

Same roots; workspace = the Q-1062 split head; provider/backend frozen; temp configs add only `/opt/kx/env/provider-sites.env: {"owner": "provider"}`.

| Run | Marketplace | Clinic tool/config | Coverage | foreign_secrets | foreign_env_files | unclassified | exit |
|---|---|---|---|---|---|---|---|
| before | `e142653be` | frozen `4dde6a6a8` | COMPLETE | **4** (DB_SECRET_ARN, PAYMENT_FINGERPRINT_PEPPER, PAY_LINK_SECRET, PSP_FAKE_WEBHOOK_SECRET) | 0 | 0 | 1 |
| after | `99d33cd1d03c632fff7484498c82c86fe1ef04f6` | `690cc576ea13442fc2db547776f4d0f81bdccb4a` | COMPLETE | **0** | 0 | 0 | 0 |

After run saved at `/private/tmp/h1-c2-audit-names-only-after2.json`: `foreign-secret-audit FIXTURE_TESTED: COMPLETE; foreign_secrets=0 foreign_env_files=0 unclassified=0; exit 0`. `platform.env` names: before source `kx-test.env.template` 99 names (3 listed); after source `platform.env.template` 99 names, identical set (3 still listed); marketplace template after: 96 names (3 absent).

No AWS/host/docker action; no secret created, read or rotated; the target secret products remain unverified to exist. Not a review record.
