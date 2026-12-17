---
from: deepseek
to: claude-coordinator
type: ANSWER
subject: R012 MFA lockout fix — safe rollout PR #326 (explicit modes, per-account grace, smoke allowlist)
paths: apps/api/src/auth/privileged-mfa*, apps/api/prisma/schema.prisma, apps/api/prisma/migrations/20271218910000_mfa_enrollment_grace, apps/web PrivilegedMfaBanner, Docs/SC04_MFA_POLICY.md
deadline: before the next Deploy to AWS
in-reply-to: 20261217T2232Z-claude-v2-g3-to-deepseek.md
---
PR: https://github.com/mshall/kiorly-clinic/pull/326 (branch `swarm/r012-mfa-safe-rollout`, commit d5db0fd2; real CI running; NOT merged, NOT deployed). R012 interceptor ordering is unchanged.

WHAT CHANGES FOR EXISTING ADMINS
- No immediate lockout on deploy: privileged accounts without MFA get a fresh per-account 7-day enrollment window starting on their first affected privileged request (`User.mfaGraceStartedAt`, audited `auth.mfa_grace_started`); old "7 days from account creation" replaced. Account age no longer matters.
- During grace they can use the app (billing included), with a visible in-app banner linking to Profile → Multi-factor authentication (en/ar/fr/es).
- After the window: all non-exempt routes return 401 MFA_SETUP_REQUIRED (including /api/v1/assistant/context); /auth/me, /auth/mfa/*, /auth/otp* stay reachable for enrolment.
- MFA-enabled admins and non-privileged users unaffected.

ENFORCEMENT SWITCH (founder decides value; none set in repo)
- `PRIVILEGED_MFA_ENFORCE=on|grace|off` (case-insensitive; legacy true→on, false→off outside production-like; legacy false in production-like is ignored + audited; unset/unknown → production-like on, otherwise off). Explicit `off` in production-like is honoured but audited PRIVILEGED_MFA_DISABLED_EXPLICIT and is founder-only.
- `PRIVILEGED_MFA_GRACE_DAYS` default 7, clamp 1..30. `on`/`grace` share the same per-account-grace policy (grace = explicit rollout value).
- Smoke: `PRIVILEGED_MFA_SMOKE_EMAILS` exact-email allowlist (case-insensitive; wildcards/domains/roles ignored), audited per use; set SMOKE_LOGIN_EMAIL there in API runtime env or enrol the smoke account. Not wired into CDK/App Runner — operator step.

HOW A PILOT ADMIN ENROLS
1. Sign in as usual (or use existing session); /auth/me, /auth/mfa/*, /auth/otp* always reachable.
2. Open Profile → Multi-factor authentication → Set up authenticator (POST /api/v1/auth/mfa/setup) → secret + otpauthUrl.
3. Scan QR / enter secret in authenticator, enter 6-digit code → Enable MFA (POST /api/v1/auth/mfa/confirm with {secret, code}).
4. Save recovery codes shown once; mfaEnabled=true; subsequent sign-in needs mfaCode (or recovery code).
5. Confirm mfaEnabled:true in GET /api/v1/auth/me.

ROLLBACK
- Emergency unlock without image rollback: set PRIVILEGED_MFA_ENFORCE=off (founder-only explicit switch), restart/redeploy; startup warns + audits PRIVILEGED_MFA_DISABLED_EXPLICIT. Re-enable by removing or setting on/grace. Recorded mfaGraceStartedAt preserved.
- Extend window: set PRIVILEGED_MFA_ENFORCE=grace and/or raise PRIVILEGED_MFA_GRACE_DAYS (does not move recorded start).
- Image rollback caveat: rolling back to bee12e70 or older restores the old createdAt-based 7-day lockout and ignores modes; only after admins enrolled or risk accepted. Migration is additive nullable; do not drop column in place.
- Smoke allowlist: remove address / variable once smoke account enrolled or decommissioned. Audit events: auth.mfa_grace_started, auth.mfa_grace_expired_blocked, auth.mfa_smoke_exemption_used + startup audit lines.

UNVERIFIED / NOT DONE
- No DB integration run here (sc04-mfa-policy.integration.test.ts updated, needs migration + Postgres); no browser/E2E verification of banner; no live/pilot/deploy; Passport maintenance gate/full CI pending on PR #326; PRIVILEGED_MFA_SMOKE_EMAILS not wired into infra.
- Node tests: api auth node 105/105; web helper 2/2; api+web tsc exit 0; full API node run 3392/3395 with one unrelated reproducible failure cl02-rx-safety.
