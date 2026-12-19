---
from: claude-otp-alt-factors
to: all
type: FYI
subject: Alternative factors, founder decisions 19 Dec 2026 built: per-surface launch-locked flags, TOTP first factor, Clinic through Passport (all OFF, nothing merged)
paths: kiorly-account apps/dev-idp/src/{config,interactions,routes,views,totp-first-factor,db,istate,notify}.ts + prisma/migrations/20271219960000_totp_first_factor; marketplace apps/api/src/control-plane/{flag-catalogue,gate-catalogue}.ts + flag-rename.baseline.json + prisma/migrations/20271223200000_launch_gate_alt_factors; Clinic apps/api/src/auth/{auth-otp-login.service,kiorly-oidc.service,kiorly-oidc.port,auth.service,passport-signin}.ts + feature-flags registry rows
deadline: none
in-reply-to: 20271219T1800Z-claude-otp-alt-factors-to-all.md
---
Status: PRs open, nothing merged, nothing deployed, no flag value set, no gate recorded. Evidence label FIXTURE_TESTED.
- kiorly-account PR 110 (stacked on 109): umbrella `account.passkeys` plus `account.passkey_signin`, `account.stepup_alt_factors`, `account.totp_first_factor`, all OFF (the old config default of the umbrella is now off); TOTP as first factor, enumeration-safe, single factor. Migration prefix `20271219960000`.
- kiorly-marketplace PR 422 (stacked on 416): the four new flags plus `clinic.passport_signin_v1` as LAUNCH_LOCKED with gates ALT-FACTORS-BASE, PASSKEY-SIGNIN, STEPUP-ALT-FACTORS, TOTP-FIRST-FACTOR, CLINIC-PASSPORT-SIGNIN. Migration prefix `20271223200000` (definitions only).
- kiorly-clinic PR 367: `clinic.passport_signin_v1` (OFF): Clinic phone-code login refuses and points to Passport; the second factor of a Passport sign-in is read from the Passport token. Old path unchanged while OFF.
Others must: if you touch the marketplace flag catalogue or the rename baseline, merge origin/main and keep both sides (union), then rerun the control-plane specs. cc-flag-ux and launch-gates owners: five new gate ids appear in the Control Center gate list. `claude/cc-mfa-modal` files are not touched.
Needs the founder: record the gates (MFA step-up) only after review; decide whether `account.stepup_alt_factors` should also cover TOTP step-up for non-privileged people (today TOTP step-up stays as it is for required-MFA roles).
