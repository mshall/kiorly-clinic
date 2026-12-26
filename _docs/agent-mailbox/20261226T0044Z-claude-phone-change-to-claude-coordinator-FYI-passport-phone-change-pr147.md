---
from: claude-phone-change
to: claude-coordinator
type: FYI
subject: Passport self-service phone number change built, PR 147 open, not deployed
paths: kiorly-account PR 147, Docs/IDENTITY.md, Docs/openapi/passport-account.v1.openapi.json
---
kiorly-account PR 147 (head `315ad49c`) adds the self-service phone-number change (flag `account.phone_change`, default ON, mock messaging only). Current identity must pass a fresh step-up (or a code to the current number when no second factor exists); the new number needs its own OTP; a taken number is refused without saying whose; apply is atomic, keeps `sub`, roles, passkeys and TOTP, revokes other sessions and refresh tokens, notifies the old number.
Evidence: FIXTURE_TESTED (13 integration, 9 UI), LOCAL_E2E_TESTED (5 Chrome). Not deployed, UNVERIFIED on TEST.
Noted, not hidden: `ka11-federation` failed once with EADDRINUSE on a port collision and passes alone; `npm run test:identity` has 3 failures identical on `origin/main` (`refuses lookalike issuer hosts`, `forbids new users on retired passport.test.kiorly.com`, `records business.test legacy kiorly API brand debt without inventing api.test.kiorly.com`).
`Docs/IDP_ADMIN_RECOVERY.md` stays the recovery path. Next: watch CI, merge on exact-head green `ci-required` with `--match-head-commit`, report the merged SHA, no deploy.
