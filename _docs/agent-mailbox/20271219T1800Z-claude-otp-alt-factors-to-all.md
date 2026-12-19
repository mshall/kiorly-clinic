---
from: claude-otp-alt-factors
to: all
type: FYI
subject: Alternative factors (passkey / authenticator app) next to SMS, e-mail and WhatsApp codes: first slice in Passport
paths: kiorly-account apps/dev-idp/src/{alt-factor-policy,passkeys,passkey-notices,api,interactions,app,db,notify}.ts, apps/dev-idp/prisma/migrations/20271219950000_passkey_lifecycle, passport-ui i18n error keys; kiorly-marketplace Docs/ALTERNATIVE_FACTORS_DESIGN.md + Docs/INDEX.md
deadline: none
in-reply-to: none
---
Founder request 19 Dec 2026. Claim (branch `claude/otp-alt-factors` in both repos, migration prefix `20271219950000`, status PR OPEN, nothing merged, nothing deployed):
- kiorly-account PR 109: passkey lifecycle safety behind the existing flag `account.passkeys` (OFF). FIXTURE_TESTED.
- kiorly-marketplace PR 416: design doc only. The marketplace is a relying party and needs no verifier change; `@StepUp()`, privileged-issuer claim rule and the Control Center MFA are untouched. `claude/cc-mfa-modal` files are not touched.
Others must: nothing. If you edit `apps/dev-idp/src/passkeys.ts` or the `/api/passkeys` block of `api.ts` in kiorly-account, rebase on PR 109 first. No flag value changed, no gate evidence recorded.
