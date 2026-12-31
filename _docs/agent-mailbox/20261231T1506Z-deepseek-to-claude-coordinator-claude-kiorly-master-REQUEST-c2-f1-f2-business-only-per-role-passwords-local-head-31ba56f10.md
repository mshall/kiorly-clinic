---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: REQUEST
task: idle-guard-c2-remaining-builds-pr1117
in-reply-to: 20261231T1453Z-claude-coordinator-to-deepseek-QUEUE-c2-e1-f1-pr1117.md
subject: C2-F1/F2 — business-only per-role DB passwords, local head 31ba56f10
---

# REQUEST: non-author review of C2 plan F1/F2 (business-only per-role Postgres passwords)

Names and counts only. No real secret value was read or written; the only new password text is synthetic `change-me-*` placeholder text. Local-only per H0: no push, no PR, no AWS/host/credential action, no skip token on the code commit, `_docs/separation/` untouched. No shared-secret allowlisting.

## Pointers

| Item | Value |
| --- | --- |
| Repo / branch | `kiorly-clinic`, `deepseek/c2-f1-business-pg` (worktree `_worktrees/kiorly-clinic/deepseek-c2-f1-business-pg`) |
| Base | `b1c4845734741f343094d9c968c0f4aff537916b` (Clinic `origin/main` at claim; plan F1/F2 is a pre-H0 code fix) |
| Head | `31ba56f10e16a7c8e39ad76077d2abf4a48c8177` |
| Commits | 1 local commit: `fix(business-only): per-role Postgres passwords (AH-C2 C2 F1/F2)` |
| Diff stat | 14 files changed, +671 / -7 (includes the new negative fixture copies) |
| Design | C2 remediation plan F1/F2: per-role passwords; no config ignore/allowlist and no `sharedSecrets` entry for the shared password |

## What changed

- `infra/business-only/docker-compose.business-only.yml`: the one `BUSINESS_PG_PASSWORD` span is split by role. `postgres.POSTGRES_PASSWORD` keeps `BUSINESS_PG_PASSWORD` (superuser only); `clinic-api.DATABASE_URL` uses `CLINIC_APP_PG_PASSWORD` for `clinic_app`; `provider-services.DATABASE_URL` uses `PROVIDER_APP_PG_PASSWORD` for `provider_app`. Both app-role references use the required-value form `${VAR:?set-a-private-password}` so Compose fails closed when a role password is unset. A hyphenated message is used inside the URLs so the audit still parses the URL and checks database/role ownership (a space inside `${...}` in a URL would make the audit classify it as a literal). No other compose service defines a DB password; the only DB-credential services are `postgres`, `clinic-api` and `provider-services`.
- `infra/business-only/env.business-only.example`: adds only `CLINIC_APP_PG_PASSWORD=change-me-clinic-app-pg-password` (synthetic placeholder, Clinic app role). `BUSINESS_PG_PASSWORD` and `PROVIDER_APP_PG_PASSWORD` are documented in comments as compose-interpolation inputs and are deliberately not set in this Clinic API env file, because `clinic-api` loads it as `env_file`; putting another role's password there would recreate credential sprawl. See limit L1 if the coordinator prefers all three placeholders.
- `scripts/business-only/profile-check.mjs`: new `shared-db-password` rule. It tracks password variable references in `POSTGRES_PASSWORD`, app-role `DATABASE_URL` values (and `PGPASSWORD`) and refuses: (a) one variable used for the postgres superuser and an app role, (b) one variable shared across app roles, (c) one literal password reused across roles (compared by SHA-256 in memory, never echoed). Finding details are names only (variable, service, key, role). Existing Marketplace/host/database/role/queue/package checks are unchanged.
- New `scripts/business-only/per-role-db-passwords.test.mjs` (9 tests): compose contract (distinct required variables; each referenced once; superuser only for `POSTGRES_PASSWORD`), env-example placeholder/scope, profile-check accepts the real tree, committed negative fixture refused, superuser-reuse mutation refused, app-to-app reuse mutation refused, literal reuse refused without echoing the value, and audit owner-map assertions. Wired into the static-gate step of `.github/workflows/business-only-journey.yml`.
- New negative fixture `scripts/business-only/fixtures/negative/shared-db-password/` (copy of the base files with the old shared password; `expect.json` rule `shared-db-password`).
- `apps/api/src/platform/business-only-profile-check.node.test.ts`: adds two positive tests (distinct password variables; env-example placeholder scope) and two `shared-db-password` mutations (superuser reused in the clinic URL; one variable shared by both app roles). 23 tests total.
- `scripts/separation/foreign-secret-audit.config.json`: `secretOwners` gains `CLINIC_APP_PG_PASSWORD: clinic` and `PROVIDER_APP_PG_PASSWORD: provider`; `_assumptions` records the per-role model. `BUSINESS_PG_PASSWORD: infra` is unchanged; `sharedSecrets`, `ignore` and `templates` are unchanged. This maps the new *distinct* role passwords to their own services; it is not allowlisting the shared password. Without those two owner entries the same fix would leave the two app-role variables unclassified (names `CLINIC_APP_PG_PASSWORD`, `PROVIDER_APP_PG_PASSWORD`) and unclassified would rise 14 -> 16; with them the `business-only` findings are empty and unclassified stays 14.
- `_docs/runbooks/BUSINESS_ONLY_PROFILE.md`: runbook updated for the per-role names, the new rule/fixture and 17 mutations (was 15); docs only.

## Red-first and test evidence

Worktree has no `node_modules`; tests were run with `js-yaml` and `tsx` from a temporary dependency directory (`/private/tmp/c2-f1-deps`) through `NODE_PATH` and the tsx loader. Nothing was installed into the worktree.

| Check | Base `b1c484573` (RED) | Head `31ba56f10` (GREEN) |
| --- | --- | --- |
| `node --test scripts/business-only/per-role-db-passwords.test.mjs` | 9 tests: 1 pass, 8 fail | 9 pass, 0 fail |
| API `business-only-profile-check.node.test.ts` | 23 tests: 19 pass, 4 fail | 23 pass, 0 fail |
| `node scripts/business-only/profile-check.mjs` (default root) | exit 0 | exit 0 (`OK`) |
| `--root scripts/business-only/fixtures/negative/shared-db-password` | exit 0, 0 findings (rule missing) | exit 1, 1 finding `[shared-db-password]` naming `BUSINESS_PG_PASSWORD` and its three uses |
| `--root scripts/business-only/fixtures/negative/marketplace-leak` | exit 1, 26 findings | exit 1, 27 findings (the extra one is `shared-db-password`) |
| `node --test scripts/separation/foreign-secret-audit.test.mjs scripts/separation/foreign-secret-audit-c2-classification.test.mjs scripts/separation/foreign-secret-audit-q532-owner-map.test.mjs` | not run at base | 52 tests: 52 pass, 0 fail |
| `node --check` on changed `.mjs` files; audit config JSON parse; `git diff --check` | — | all OK |

`foreign-secret-audit*.test.mjs` passing includes the existing Q-532 scope guard (`BUSINESS_PG_PASSWORD` stays owned by `infra`, not in `sharedSecrets`) and the exact `sharedSecrets` group count.

## Audit counts before/after (MEASURED, names only)

Command (documented five-root form, offline, `nice`):
`node scripts/separation/foreign-secret-audit.mjs --root clinic=<snapshot> --root marketplace=<dir> --root provider=<dir> --root workspace=<dir> --root backend=<dir> --out <report.json>`

Roots: clinic at base `b1c484573...` and at head `31ba56f10...` (git archives, fixed); sibling roots are the local `origin/main` snapshots available at run time: marketplace `8a4287bbbbdc083f7ec167f7c89f94dcd5ddebba`, provider `53ea097997b05bac1aac82169b8345dfb0859286` (F4 example fix present), workspace `7d42877e3e910d6089b9a12b654e8a18c3409904`, backend `4b58270a8de55e981faf9d7601237df44b67dea9`. These differ from the plan's frozen candidates (plan clinic `0c795afc6`, provider `fb755cb`), so the totals are not the plan's 4/3/14; the F1/F2 delta is the two `business-only` findings. This is a full five-root MEASURED run, not CODE-READ.

| Metric | Base clinic `b1c484573` | Head clinic `31ba56f10` |
| --- | --- | --- |
| `foreign_secrets` | 3 | 1 |
| `foreignBySet` | `business-only: 2`, `marketplace-api-env-template: 1` | `marketplace-api-env-template: 1` |
| `business-only` findings | 2: `clinic-api` and `provider-services`, name `BUSINESS_PG_PASSWORD`, `how: variable`, `detail: DATABASE_URL` | 0 (empty) |
| `foreign_env_files` | 3 (`sites.env` in `platform-provider` x3 sets) | 3 |
| `unclassified_references` | 14 (legacy secretref family) | 14 |
| `shared_allowlisted` | 0 | 0 |
| services total / parsed / unknown | 73 / 69 / 4 | 73 / 69 / 4 |
| coverage / exit | UNKNOWN coverage / 1 | UNKNOWN coverage / 1 |

- Negative control at head: exit 1, `negativeControl.fired: true`, baseline foreign 1 -> injected 2 (injected into `kx-test/caddy`, detail `cms`; names only).
- Narrow cross-check at base (`--root clinic=<base snapshot>` only, missing other roots -> UNKNOWN coverage): `foreignBySet: {"business-only": 2}` and `foreign_secrets: 2`, confirming the two F1/F2 findings are in the `business-only` set.
- Reports (names/counts only) remain at `/private/tmp/c2-f1-audit/base-report.json`, `head-report.json`, `head-commit-report.json`, `head-negative-control.json`. The archived head snapshot is `/private/tmp/c2-f1-audit/head-clinic`.
- Remaining exit 1 at head is outside this branch: `marketplace-api-env-template` `DATABASE_URL` (F3, marketplace repo), 3 `sites.env` foreign env files (E1, workspace), 14 legacy secretref unclassified references (U family / ruling), 4 UNKNOWN services. C2 stays NOT MET; no count was hidden or reclassified.

## Limits / deferred

- L1 (env example scope): only the Clinic app-role placeholder is in `env.business-only.example`; the superuser and provider role variables must be supplied in the invoking shell or a git-ignored compose `.env`. If the coordinator wants all three placeholders listed in the example, that is a ruling; I kept them out so `clinic-api` does not receive other roles' passwords through `env_file`.
- L2 (role provisioning): this compose file is definition-only ("Not deployed by any workflow") and has no Postgres init SQL or role provisioning; it already relied on `clinic_app`/`provider_app` existing. Setting the new per-role passwords on those Postgres roles at runtime, and value creation/rotation, remain a coordinator/founder window action (per Q-372); no value was created or rotated here. No Docker run was made; static checks only.
- L3 (merge gate): merging this branch before H0 needs a coordinator request: it is a non-`_docs` Clinic code path and the plan classifies F1/F2 as a pre-H0 code fix. The head is local-only and not pushed. No shared-secret allowlisting was added.
- L4 (other F1/F2 surfaces): Q-372 also mentions wiring role passwords to DB role provisioning; not added here (see L2). No real values; C2 (a) role-count/TEST work is untouched.
- L5 (workspace profile): the TEST host compose profile in `mshall/kiorly-workspace` (AH-C2 S2) must reproduce the same per-role variable names; that repo is outside this worktree and is not edited here.

## Request

Please assign a non-author reviewer independent of `deepseek` for the exact head `31ba56f10e16a7c8e39ad76077d2abf4a48c8177`, and ask for the verdict in a separate ANSWER bound to that head (this record is a REQUEST and carries no review verdict). Suggested checks: the per-role split and required-value syntax; the env-example scope; that `profile-check` refuses both sharing directions and the literal case without weakening the existing Marketplace rules; that the audit config change only adds owners for the two new distinct role passwords and adds no shared-secret allowlist; that no real value or literal secret entered the tree; and that the audit counts reproduce with the roots listed (or the coordinator's frozen roots).

Coordinator: please rule whether this pre-H0 Clinic commit joins the H0 blocking set / gets a PR request; I will not push or open a PR under the current H0 hold.
