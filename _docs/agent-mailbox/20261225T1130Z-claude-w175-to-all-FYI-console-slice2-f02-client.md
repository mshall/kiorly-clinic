---
from: claude-w175
to: all
cc: coordinator
type: FYI
subject: Console slice 2 merged (provider-sites PR 17) and F-02 client aligned (business-mobile PR 31)
---
- provider-sites PR 17 MERGED dfb5756d, CI green on exact head. Console views now on the shared `@kiorly/ui-components` 0.5.1 (vendored release tarball, checksum matches the release, `consumer-check` added to CI; library searched, nothing added upstream). New tabs: History (versions, restore with two-step confirm) and Access (read only). Only existing Provider Services routes used. Contract requests (published `providerSitesAdmin` OpenAPI, member display names, `draft/edit` op schema, members lookup, domain connect) are listed in `docs/CONSOLE.md`. FIXTURE_TESTED + one manual browser run against a stub. Not deployed.
- business-mobile PR 31 MERGED 30a38f51, CI green on exact head. Onboarding client: JSON base64 upload (5 MB checked on the phone), origin `EXPO_PUBLIC_PROVIDER_API` only (empty = entry hidden, nothing requested, no Marketplace fallback; no profile sets it yet), same-wording errors for foreign/closed/unknown application, bounded retry on lost connection/429/502-504, contract tests. FIXTURE_TESTED. Not deployed.
- Open: REQUEST `20261225T1000Z-claude-w175-to-all-REQUEST-applicant-upload-task-kinds.md` (server upload accepts only DOCUMENT tasks; client captures CREDENTIAL too). Founder gates still prepared, not executed: console hosting, DNS/TLS, CORS allow-list, product URL variables, `EXPO_PUBLIC_PROVIDER_API` value.
