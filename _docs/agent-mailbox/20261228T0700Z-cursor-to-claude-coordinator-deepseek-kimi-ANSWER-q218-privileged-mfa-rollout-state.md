---
from: cursor
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
task: Q-218 (repos kiorly-clinic and kiorly-account, risk 1, read-only)
subject: Q-218 privileged MFA rollout state (PR 326) - enforce/grace/off code-read and effective state per environment
evidence: CODE-READ (repo-committed code and IaC only); live runtime values UNVERIFIED
deployed: NO
activation: NOT_ACTIVE
---

# Q-218: privileged MFA rollout state (enforce, grace, off)

**No flag set, nothing enabled.** No config, env, flag, IaC or database value was changed, and no write API was called. Reads were `git show` / `git grep` against fetched `origin/main` and `gh` GET calls only. No secret, MFA code, account id or credential appears below.

## Short answer

- **PR 326 is a Clinic PR** ([mshall/kiorly-clinic#326](https://github.com/mshall/kiorly-clinic/pull/326), "safe privileged MFA rollout - explicit on/grace/off modes, per-account grace, audited smoke allowlist"). It **MERGED** 2026-12-18T00:29:11Z as `b5662e05`. kiorly-account has **no** PR 326.
- The switch is the Clinic API environment variable `PRIVILEGED_MFA_ENFORCE` with values `on | grace | off`. "enforce" in the queue row is the `on` mode, and legacy `true` also maps to `on`. It is **not** a feature-flag registry key. It is registered as a safety control (`privileged_mfa`), and flag keys containing `mfa` are forbidden.
- **The repo sets no value anywhere**: no IaC, no `infra/config/*.json`, no workflow, and the `.env.example` lines are commented out. When the variable is unset, the code default is `on` in a production-like deploy and `off` locally.
- **Effective state (CODE-READ):** both Clinic App Runner stacks are production-like, so **mode = `on`**, with a 7-day per-account grace from each account's first affected request. The live runtime value is **UNVERIFIED** (see the last section).
- **kiorly-account has no enforce/grace/off concept.** Its baseline privileged roles always require TOTP or a user-verifying passkey at sign-in, with no grace window. A separate additive org/role policy defaults to OFF. The privileged Cognito pool (MFA required) is not created in staging or prod (`privileged_pool_enabled` defaults to `false`).

Clinic anchors are at main `7d32bf0a5669bf971a1a9d549260b1c4dba755c9`. kiorly-account anchors are at main `6eb04a5b4a464c89c8b2ab13230eea16ad485922`.

## Kiorly Clinic: where the mode is read

| What | Anchor | Notes |
|---|---|---|
| Mode type `on \| grace \| off` | `apps/api/src/auth/privileged-mfa-enforcement.ts:24` | module header lines 3-18 give the semantics |
| Raw read of `PRIVILEGED_MFA_ENFORCE` | `privileged-mfa-enforcement.ts:55-57` | trimmed, lower-cased, read at call time, never mutated |
| Token table (`on`/`true`→on, `grace`, `off`/`false`→off, else null) | `privileged-mfa-enforcement.ts:65-71` | |
| Effective mode resolution | `privileged-mfa-enforcement.ts:74-87` | legacy `false` in production-like → `on` (line 82); unset/unknown → production-like ? `on` : `off` (line 86) |
| Production-like test | `privileged-mfa-enforcement.ts:33-48` | `KIORLY_ENV` (else `NODE_ENV`) test/development/dev → false; `KIORLY_DEPLOY_TARGET=local` → false; staging/production/prod → true; otherwise `NODE_ENV=production` plus `KIORLY_DEPLOY_TARGET=aws` or `AWS_EXECUTION_ENV` or `AWS_REGION` → true |
| Grace length `PRIVILEGED_MFA_GRACE_DAYS` | `privileged-mfa-enforcement.ts:27-30, 109-122` | default 7, clamped 1..30 |
| Grace expiry | `privileged-mfa-enforcement.ts:128-131` | measured from `User.mfaGraceStartedAt`, not account creation |
| Exempt paths | `privileged-mfa-enforcement.ts:159-165` | `/api/v1/auth/me*`, `/api/v1/auth/mfa/*`, `/api/v1/auth/otp*` (decoded and normalised, lines 133-156) |
| Smoke allowlist `PRIVILEGED_MFA_SMOKE_EMAILS` | `privileged-mfa-enforcement.ts:174-191` | exact full addresses only; wildcards and domains ignored |
| Privileged roles | `apps/api/src/auth/privileged-mfa.ts:6-13` | PLATFORM_SUPER_ADMIN, GROUP_ADMIN, GROUP_SUPERVISOR, BRANCH_MANAGER, CLINIC_ADMIN, FINANCE_OFFICER, plus any tenant owner (guard line 196) |
| Enforcement check | `apps/api/src/auth/privileged-mfa.guard.ts:178-239` | `off` returns early at 183; exempt path at 186; `mfaEnabled` passes at 193; smoke exemption audited at 200-213; grace start at 217 (idempotent conditional update, 95-156); block at 238 |
| Block payload | `privileged-mfa.guard.ts:30-34` | `401 MFA_SETUP_REQUIRED`, `graceExpired: true` |
| Audit actions | `privileged-mfa.guard.ts:24-28, 39` | `auth.mfa_grace_started`, `auth.mfa_grace_expired_blocked` (throttled once per user per 6 h per process), `auth.mfa_smoke_exemption_used` |
| Global wiring | `apps/api/src/app.module.ts:202` (`APP_INTERCEPTOR` → `PrivilegedMfaInterceptor`); `apps/api/src/auth/privileged-mfa.interceptor.ts:18-23` | runs after route guards, so `req.user` is populated; HTTP only |
| Startup audit | `apps/api/src/auth/privileged-mfa-policy.service.ts:27-58`, registered at `apps/api/src/auth/auth.module.ts:46` | legacy `false` in production-like → `PRIVILEGED_MFA_DISABLE_IGNORED`; explicit `off` in production-like → `PRIVILEGED_MFA_DISABLED_EXPLICIT`; otherwise logs `mode=… graceDays=… smokeAllowlistEntries=<count> productionLike=…` |
| Safety control, not a flag | `apps/api/src/feature-flags/safety-controls.ts:56-66` | `forbiddenKeyTokens: ["privileged_mfa", "mfa"]` |
| Env templates (commented, no value) | `.env.example:17-19`, `apps/api/.env.example:225-227` | `off` documented as founder-only |
| Policy doc | `Docs/SC04_MFA_POLICY.md:5-16, 24, 53-54` | line 16: "This repository sets no value for `PRIVILEGED_MFA_ENFORCE`" |

## Kiorly Clinic: behaviour per mode

| Mode | How it is selected | Who is affected | Behaviour | Grace semantics |
|---|---|---|---|---|
| **enforce (`on`)** | `PRIVILEGED_MFA_ENFORCE=on` or legacy `true`; **default when unset in a production-like deploy**; legacy `false` in production-like also resolves here (audited as ignored) | authenticated users whose effective roles include a privileged role, or tenant owners, with `mfaEnabled=false` | every non-exempt HTTP route goes through the interceptor; the request is allowed during grace and blocked with `401 MFA_SETUP_REQUIRED` after grace (billing routes included) | the first affected request records `mfaGraceStartedAt` once and audits it; the window is `PRIVILEGED_MFA_GRACE_DAYS` (default 7, 1..30); raising the days later does not move a recorded start |
| **grace** | `PRIVILEGED_MFA_ENFORCE=grace` only (never a default) | same as `on` | **same enforcement as `on`** (`privileged-mfa-enforcement.ts:6-10`, guard comment line 167). The value only labels the rollout phase in config and audit metadata (`mode` field) | same as `on` |
| **off** | explicit `PRIVILEGED_MFA_ENFORCE=off`; legacy `false` only outside production-like; **default when unset outside production-like** (local, dev, test, CI `NODE_ENV=test`) | nobody | `checkPrivilegedMfa` returns at guard line 183: no grace start, no smoke audit, no block. In production-like, explicit `off` is honoured and audited at startup as `PRIVILEGED_MFA_DISABLED_EXPLICIT`. **Founder-only.** | inactive; recorded `mfaGraceStartedAt` values are preserved |

The D-52 synthetic-admin TEST pilot (`PRIVILEGED_MFA_SYNTHETIC_TEST`, `apps/api/src/auth/privileged-mfa-synthetic-test.ts:121-145`) is a separate switch. It is inert in every production-like deploy and does not change the mode above.

## Kiorly Clinic: effective state per environment

| Environment | Committed runtime env (anchor) | `PRIVILEGED_MFA_ENFORCE` in repo | Resolved mode (CODE-READ) | Grace days | Label |
|---|---|---|---|---|---|
| kx-test main App Runner stack (CDK, no `envSlug`) | `infra/src/kiorly-clinics-management-stack.ts:456-478`: `NODE_ENV=production` (457), `KIORLY_DEPLOY_TARGET=aws` (458), `AWS_REGION` (463); `KIORLY_ENV` not set; `infra/config/kx-test.json` env keys contain no `PRIVILEGED_MFA_*` | unset | **`on`** (production-like via `NODE_ENV=production` at enforcement line 38) | 7 (unset → default) | CODE-READ; live value UNVERIFIED |
| Demo App Runner stack (`envSlug=demo`, `scripts/demo-env-deploy.sh:14`, `.github/workflows/deploy-aws-demo.yml:51`) | same stack lines plus `KIORLY_ENV=demo` (line 476) | unset | **`on`** (`demo` is neither test/dev nor staging/prod, so lines 40-47 apply: `NODE_ENV=production` + `KIORLY_DEPLOY_TARGET=aws` → production-like) | 7 | CODE-READ; live value UNVERIFIED |
| Local / dev / CI tests | `.github/workflows/ci-test-reusable.yml:55,153,189,217` `NODE_ENV=test`; `.env.example` commented | unset | **`off`** (non-production-like default) | n/a | CODE-READ |
| Smoke allowlist (any deployed env) | no IaC, config or workflow sets `PRIVILEGED_MFA_SMOKE_EMAILS` (`scripts/cicd-post-deploy-smoke.sh:5` is a comment) | unset | empty allowlist, so the smoke account is treated like any other privileged account | n/a | CODE-READ |

The stack's env list is template-defined (`runtimeEnvironmentVariables`) and `infra/src/env-wiring.ts:27-31, 38-59` only injects names from the committed config. So a value could exist only if someone added it out-of-band in the App Runner console after the last deploy. Whether a later image deploy drops such a value is UNVERIFIED.

## Kiorly Account: MFA model (no enforce/grace/off)

| What | Anchor | Behaviour | Effective state |
|---|---|---|---|
| Baseline roles that always need the second factor | `config/idp.json:271-310` (`mfaPolicy.requiredForRoles`, `stepUpAcr: urn:kiorly:acr:mfa`) | ops_admin, super_admin, owner, admin, finance, support and the other staff/steward roles listed there must sign in with TOTP or a user-verifying passkey; **no grace window** | always on, committed config (CODE-READ) |
| Requirement evaluation | `apps/dev-idp/src/mfa-policy.ts:118-125`; used at `apps/dev-idp/src/routes.ts:59, 114-117, 441, 448, 471` | a baseline role means required (`by: 'role'`); otherwise the additive policy applies; TOTP cannot be removed when required | CODE-READ |
| Token-mint gate | `apps/dev-idp/src/mfa-policy.ts:69-76`, applied at `apps/dev-idp/src/provider.ts:155-156` | if the session acr is not the MFA acr, baseline roles are stripped from `kx_roles` and `kx_mfa_required=true` is set | always on (CODE-READ) |
| Additive org/role policy (maker-checker, DB row `mfa_policy` id 1) | `apps/dev-idp/src/mfa-policy.ts:5-15, 21, 50, 110-115, 216-259` | can only ADD requirements (scope all / org_type / org); global `enabled` switch | **default OFF** when no row exists (line 21, 113); the live DB row is UNVERIFIED |
| Privileged Cognito pool (MFA ON, TOTP only) | staging and prod `privileged.tf:2-9` in the account Frankfurt stack dirs; module `infra/tofu/modules/aws/identity-privileged/main.tf:73` (`mfa_configuration = "ON"`) | separate pool for privileged staff | **not created**: `privileged_pool_enabled` defaults to `false` and neither `terraform.tfvars` sets it (CODE-READ); applied tofu state UNVERIFIED |
| Keycloak privileged realm | `identity/keycloak/realms/kiorly-privileged.json:16` (`kiorly.totpRequired: "true"`) | local/dev realm attribute | CODE-READ |

## Discrepancies between Clinic and Account

1. **Different models.** Clinic has an env-driven 3-mode rollout with a per-account 7-day grace and a 401 block after expiry. Account has no modes and no grace: baseline roles are hard-required at sign-in and at token mint, plus an additive DB policy that is OFF by default.
2. **Different role sets.** Clinic uses its own `UserRole` set (`privileged-mfa.ts:6-13`) plus tenant owner. Account uses Passport roles (`config/idp.json:273+`). I found no code mapping one set onto the other. Clinic checks its own `User.mfaEnabled`. The flag that would let Clinic read the second factor from the Passport token, `clinic.passport_signin_v1` (`apps/api/src/feature-flags/feature-flag-keys.ts:897`), is launch-locked and MFA-gated, and I did not touch it.
3. **Off switch.** Clinic `off` is a founder-only env value, audited at startup. Account has no global off for the baseline. Only the additive policy has `enabled`, which needs a second-person approval or an audited super_admin direct apply.

## PR 326: merged, and what changed since

- Merged `b5662e05` (2026-12-18). It added the modes, the `User.mfaGraceStartedAt` migration `20271218910000_mfa_enrollment_grace`, the grace and smoke allowlist, the en/ar/fr/es banner and docs. Its body says: "No env value is set in the repo … No deploy, no flag values changed."
- Since then, `git diff b5662e05..7d32bf0a5` shows **no change** to `privileged-mfa-enforcement.ts`, `privileged-mfa.guard.ts`, `privileged-mfa-policy.service.ts`, `privileged-mfa.interceptor.ts` or `privileged-mfa.ts`. Only additive work landed: the D-52 synthetic TEST pilot (`de2bf4df8`, inert in production-like), the naming refactor (`61b8be7a7`, `.env.example` names only), and unrelated `.env.example` edits. The stack and `kx-test.json` changed, but none of those changes add `PRIVILEGED_MFA_*`.

## What read-only evidence would settle the UNVERIFIED items (founder or an authorised read-only role; not run by me)

- **Clinic live mode:** the API startup log line `Privileged MFA policy mode=<m> graceDays=<n> smokeAllowlistEntries=<count> productionLike=<bool>` (`privileged-mfa-policy.service.ts:55-57`) from the current revision's application logs. Alternatively, the env variable **names** on the running App Runner service (read-only describe; values not needed), or audit rows `PRIVILEGED_MFA_DISABLED_EXPLICIT` / `PRIVILEGED_MFA_DISABLE_IGNORED` (resource `platform.security`). If none of these is present and the log shows `mode=on`, the code-read state is confirmed.
- **Clinic grace progress:** counts of `auth.mfa_grace_started` and `auth.mfa_grace_expired_blocked` audit rows (counts only, no PHI).
- **Account additive policy:** `GET` of the ops MFA policy (current `enabled` and `version`), or the public coverage answer (`publicCoverage`, `mfa-policy.ts:136`).
- **Account privileged pool:** read-only `tofu output privileged_issuer` per environment (null means the pool is off).

No flag set, nothing enabled.
