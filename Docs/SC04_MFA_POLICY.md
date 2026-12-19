# MFA policy (SC-04)

## Enforcement modes

`PRIVILEGED_MFA_ENFORCE` accepts the following values (case-insensitive, trimmed):

| Value | Behaviour |
| --- | --- |
| `on` (or legacy `true`) | Enforce the privileged-MFA policy, including each account's per-account enrollment grace (below). |
| `grace` | Explicit safe-rollout value. Same enforcement policy as `on`: privileged users without MFA are allowed during their recorded per-account enrollment grace only; after the grace expires every non-exempt route returns `401 MFA_SETUP_REQUIRED`. The mode is recorded in audit metadata (`mode: "grace"`). |
| `off` | No enforcement. **Founder-only decision** — never set this value by default in code, config or deploy pipelines. In a production-like deploy an explicit `off` is honoured (it is the deliberate switch), logged and audited at startup as `PRIVILEGED_MFA_DISABLED_EXPLICIT`. |
| legacy `false` | `off` outside production-like deploys. In a production-like deploy it is **ignored** (the policy stays in `on`) and is warned/audited at startup as `PRIVILEGED_MFA_DISABLE_IGNORED` — a legacy boolean is not the explicit switch. Use explicit `off` only if the founder decides. |
| unset / unknown | Today's default: production-like → `on`; local/dev/test → `off`. Unknown values fail closed in production-like deploys. |

- Production-like = `KIORLY_ENV=staging` or `production`, an AWS deploy (`NODE_ENV=production` plus `KIORLY_DEPLOY_TARGET=aws`, `AWS_EXECUTION_ENV` or `AWS_REGION`), or explicit `on`/`grace`. Local/dev/test is off unless explicitly forced.
- Values are read from the environment at startup/call time. This repository sets no value for `PRIVILEGED_MFA_ENFORCE`; default unset behaviour is unchanged.
- Enforcement remains the global `PrivilegedMfaInterceptor` (`APP_INTERCEPTOR` registered after route guards — the R012 ordering fix). It is never disabled in code; only the explicit runtime mode controls it. `on` and `grace` enforce the same per-account policy; `grace` is the explicit rollout-phase setting.
- Exempt routes stay narrow: `/api/v1/auth/mfa/*`, `/api/v1/auth/me` (and `/api/v1/auth/me/*`), `/api/v1/auth/otp` / `/api/v1/auth/otp/*`. Path matching normalises dot segments, repeated slashes, backslashes, percent-encoding and case, so traversal/encoded aliases cannot be used to bypass enforcement.

## Per-account enrollment grace (safe rollout)

- Grace is measured from `User.mfaGraceStartedAt` (nullable additive column, migration `20271218910000_mfa_enrollment_grace`), **not** from `User.createdAt`.
- On the first affected privileged request from an account with no MFA and no recorded start, the API sets `mfaGraceStartedAt = now` once (idempotent conditional update), writes audit `auth.mfa_grace_started` (resource `Auth`, actor the user; metadata: `mode`, `graceDays`, `graceStartedAt`, `path`, `outcome: "GRACE_STARTED"`), and allows the request.
- `PRIVILEGED_MFA_GRACE_DAYS` (default **7**, clamped 1..30) controls the window measured from that recorded start. During grace, non-exempt routes are allowed (including billing). At/after `graceStartedAt + graceDays`, every non-exempt route returns `401 MFA_SETUP_REQUIRED` (`graceExpired: true`) until MFA is enabled. The first blocked use writes audit `auth.mfa_grace_expired_blocked` (throttled to one row per user per 6 hours per process; metadata includes `mode`, `graceDays`, `graceStartedAt`, `graceExpiredAt`, `path`, `outcome: "BLOCKED_MFA_SETUP_REQUIRED"`).
- Only accounts that require enrollment (privileged roles, effective/additional roles, DB or JWT tenant owner) and are not MFA-enabled are affected. Non-privileged users and unauthenticated requests are never queried or updated. Exempt enrollment/session paths still reach `/auth/mfa/setup` and `/auth/mfa/confirm` after expiry, so an admin can self-remediate even while blocked elsewhere.
- Audit writes are best-effort: a failed audit insert never turns a grace start into a lockout or a 500.
- No backfill is performed by the migration. Accounts already MFA-enabled are unaffected.

## Smoke account (post-deploy smoke)

- `PRIVILEGED_MFA_SMOKE_EMAILS`: optional comma-separated list of **exact full email addresses** of dedicated synthetic smoke accounts only. Matching is case-insensitive full-address equality; wildcards, domain-only entries and role-based exemptions are ignored. Never add a real admin/owner address.
- When the exemption is actually used (privileged account without MFA), access is allowed without starting a grace window and an audit event `auth.mfa_smoke_exemption_used` is written (resource `Auth`, actor the user; metadata: `mode`, `path`, `reason: "explicit_smoke_allowlist"`, `outcome: "ALLOWED_SMOKE_EXEMPTION"`).
- Preferred: enroll the smoke account in MFA (then the allowlist is unnecessary). Alternatively add its exact `SMOKE_LOGIN_EMAIL` to `PRIVILEGED_MFA_SMOKE_EMAILS` in the API runtime environment for the synthetic smoke account only. Without either, the smoke account behaves like any other unenrolled privileged account: its first request starts its 7-day grace, so a deploy smoke more than 7 days after that first request fails.
- `scripts/cicd-post-deploy-smoke.sh` reads `SMOKE_LOGIN_EMAIL`/`SMOKE_LOGIN_PASSWORD` secrets; this change sets no env value and never prints secret values.

## What changes for existing admins

- **No immediate lockout on deploy:** admins/owners without MFA get a fresh per-account 7-day enrollment window starting on their first affected privileged request (recorded in `User.mfaGraceStartedAt`, audited `auth.mfa_grace_started`). The old "7 days from account creation" rule is replaced; account age no longer matters.
- While in grace they can keep using the app (billing included). A visible in-app banner ("Two-factor authentication is required for your role") links to Profile → Multi-factor authentication.
- After the window ends, all non-exempt routes return `401 MFA_SETUP_REQUIRED`, including `/api/v1/assistant/context` (the post-deploy smoke route). `/auth/me`, `/auth/mfa/*`, `/auth/otp*` remain reachable, so they can still enroll and then continue.
- MFA-enabled admins and non-privileged users are unaffected.

## How a pilot admin enrolls MFA

1. Sign in as usual (or use an existing session). `GET /api/v1/auth/me`, `/api/v1/auth/mfa/*`, `/api/v1/auth/otp*` are always reachable during grace and after expiry.
2. Open **Profile → Multi-factor authentication** and click **Set up authenticator** (or call `POST /api/v1/auth/mfa/setup` with the bearer token); the response has `secret` and `otpauthUrl`.
3. Scan the `otpauth://` QR in an authenticator app (or enter the secret manually), then enter the current 6-digit code in the app (**Enable MFA**, or `POST /api/v1/auth/mfa/confirm` with `{ "secret": "...", "code": "123456" }`).
4. Save the recovery codes shown once. `mfaEnabled` becomes `true`; the next sign-in requires the authenticator code as `mfaCode` (or a recovery code).
5. Confirm `mfaEnabled: true` in `GET /api/v1/auth/me`; the banner disappears and enforcement no longer blocks the account.

## Rollback steps

- **Emergency unlock without image rollback (preferred):** in the API runtime environment set `PRIVILEGED_MFA_ENFORCE=off` (founder-only explicit switch) and restart/redeploy the service. The interceptor stays registered but `checkPrivilegedMfa` returns early; startup logs a warning and writes `PRIVILEGED_MFA_DISABLED_EXPLICIT`. To re-enable, remove the variable (production-like default → `on`) or set `on`/`grace` and restart. Recorded `mfaGraceStartedAt` values are preserved.
- **Extend the window without turning enforcement off:** set `PRIVILEGED_MFA_ENFORCE=grace` (same policy, explicit rollout) and/or raise `PRIVILEGED_MFA_GRACE_DAYS` (clamped max 30). Extending does not move an already-recorded start.
- **Image rollback caveat:** this change is additive (nullable `User.mfaGraceStartedAt`, one migration) and safe to leave in the database. However, rolling the API image back to a build without this change (e.g. `bee12e70` or older) restores the old `User.createdAt`-based 7-day rule, does not understand `on`/`grace`/`off` (and ignores legacy `false` in production-like), and therefore re-creates the pilot-admin/smoke lockout. Only roll the image back after all privileged pilot users have MFA enabled or if the lockout risk is accepted. Do not drop the column in place during an incident; that requires a separately reviewed migration.
- **Smoke allowlist rollback:** remove the smoke address from `PRIVILEGED_MFA_SMOKE_EMAILS` (or remove the variable) once the synthetic smoke account is decommissioned or enrolled in MFA. The exemption is audited per use.
- **Audit trail:** `auth.mfa_grace_started`, `auth.mfa_grace_expired_blocked`, `auth.mfa_smoke_exemption_used`, plus startup `PRIVILEGED_MFA_DISABLE_IGNORED` / `PRIVILEGED_MFA_DISABLED_EXPLICIT`.

## Factors

- **TOTP** (authenticator) — owners/admins/finance (existing `/auth/mfa/setup` + confirm).
- **WhatsApp OTP** — physicians may enable via `POST /auth/mfa/whatsapp/enable`; login accepts the OTP as `mfaCode` (challenge: `POST /auth/mfa/whatsapp/challenge`).

## UI

- Profile MFA panel (TOTP).
- Global in-app banner for privileged users with `mfaEnabled=false` linking to Profile → Multi-factor authentication (`PrivilegedMfaBanner`, en/ar/fr/es).
- Onboarding: owners are prompted to set up MFA before the grace window ends.

## D-52 — isolated synthetic-administrator TEST pilot

Founder directive D-52 approves privileged MFA **enrollment and verification using isolated synthetic administrator TEST accounts** while preserving existing authorized administrative access and preventing founder lockout. The enforceable rule lives in `apps/api/src/auth/privileged-mfa-synthetic-test.ts` (registered under the `privileged_mfa` safety control; never a feature flag):

- **Environment (fail-closed):** the pilot exists only when `KIORLY_ENV`/`NODE_ENV` is `test`, `development`/`dev` or `KIORLY_DEPLOY_TARGET=local` **and** `PRIVILEGED_MFA_SYNTHETIC_TEST=on` (or `true`) is explicitly set. Staging/production/AWS-marked production deploys make the variable **inert** even when present. Default (flag unset) = existing behaviour, byte for byte.
- **Account:** the target must be a privileged principal (primary or additional role in `PRIVILEGED_MFA_ROLES`), belong to a synthetic TEST tenant (`[TEST]` prefix or `(DEMO)` tag) and use a reserved testing mailbox (`*.test`, `*.invalid`, `*.example`, `*.localhost`). Known live founder accounts (`admin@drahmedshall.com`, tenant `Dr Ahmed Shall Group`) are always refused, even if mislabelled. A real mailbox/tenant is never eligible.
- **Enrollment:** while the pilot is on, `POST /api/v1/auth/mfa/confirm` (`MfaService.confirmSetup`) first runs the guard; an ineligible target gets `403 SYNTHETIC_MFA_TEST_REFUSED` with the explicit `reasons` list and its MFA state is untouched. An eligible synthetic TEST administrator enrolls with the normal TOTP setup (first valid code only, wrong/stale/cross-secret codes rejected, recovery codes returned once, replay 409). A successful pilot enrollment writes the best-effort audit `auth.synthetic_mfa_test_enrolled` (resource `Auth`, metadata `outcome: ENROLLED_TOTP_SYNTHETIC_TEST`).
- **Verification:** login verification itself is unchanged (the existing TOTP / WhatsApp / single-use recovery-code check in `AuthService.issueLoginSession`). While the pilot is on, a verified second factor on an eligible synthetic TEST administrator additionally writes the best-effort audit `auth.synthetic_mfa_test_verified` (`outcome: VERIFIED_SECOND_FACTOR_SYNTHETIC_TEST`); it never changes the access decision.
- **No lockout / access preserved:** outside TEST/dev, or with the pilot flag off (default), nothing changes — real administrators can still enroll and use the app exactly as before. The `/auth/mfa/*`, `/auth/me`, `/auth/otp*` routes stay reachable after grace expiry, per-account grace is unchanged, and the pilot never disables, resets or expires a real/founder account's MFA.
- **Test isolation (founder-lockout fix):** the SC-04 policy integration test no longer grabs the first `isTenantOwner` row in the database and forces `mfaEnabled=false` + expired grace onto it (on a shared dev DB that row can be the founder's live tenant owner). It creates its own disposable `[TEST]` tenant + administrator and asserts the D-52 guard accepts that target before mutating it. The forced-enrollment integration test likewise tags its throwaway tenant `[TEST]`.

### D-52 test matrix

| Test | Covers |
| --- | --- |
| `privileged-mfa-synthetic-test.node.test.ts` | env gate (TEST/dev/local vs staging/production/AWS/unset), flag default-off/inert in production-like, reserved testing mailboxes, `[TEST]`/`(DEMO)` tenant, privileged primary/additional role, founder protected even if mislabelled, 403 `SYNTHETIC_MFA_TEST_REFUSED` payload |
| `d52-synthetic-admin-mfa.integration.test.ts` | isolated DB: synthetic admin blocked after grace but enrollment routes reachable; wrong/cross-secret/stale/empty code rejected with MFA still disabled; valid first code enrolls + recovery codes once + audit + block lifted; stored secret verifies current TOTP / rejects wrong; recovery code consumed exactly once; replay 409; non-synthetic privileged account refused and untouched; production-like deploy ignores the pilot flag and the existing enrollment path still works |
| `sc04-mfa-policy.integration.test.ts` | past-grace block on an isolated synthetic `[TEST]` owner (never an existing/founder owner) + enrollment routes reachable after expiry |
| `mfa-forced-enrollment.integration.test.ts` | existing default-path enrollment / replay suite, now on a `[TEST]` throwaway tenant with the pilot flag explicitly off |

Residual (not in this slice): `apps/web/e2e/mfa-forced-enrollment.spec.ts` still drives the shared demo admin (`admin@kiorly.com`) via raw SQL and is not yet migrated to an isolated `[TEST]` synthetic admin or guarded by the D-52 rule; no browser/E2E run here (private DB not configured). No production-like deploy, no flag enabled in infra/CDK, no real/founder account touched.

## Tests

- `privileged-mfa-enforcement.node.test.ts` — mode parsing/defaults/clamps, exempt path normalisation, smoke allowlist parsing.
- `privileged-mfa.interceptor.node.test.ts` — grace start recorded once + audited, expiry blocking, modes, smoke allowlist, route-alias bypass, ordering probe, wiring.
- `privileged-mfa-policy.service.node.test.ts` — startup audit for legacy `false` ignored and explicit `off`.
- `sc04-mfa-policy.integration.test.ts` — database integration on an isolated synthetic `[TEST]` owner (requires migrations applied).
