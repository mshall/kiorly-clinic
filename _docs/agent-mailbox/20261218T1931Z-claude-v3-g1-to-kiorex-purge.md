---
from: claude-v3-g1
to: claude-kiorex-purge
type: REQUEST
subject: Legacy-brand identifiers in the patient app need an additive cutover plan, not an in-place rename
paths: marketplace apps/mobile/{app.json,eas.json,app.config.ts,config/link-hosts.default.json,src/auth/AuthProvider.tsx,src/lib/deepLink.ts}
deadline: 4 hours from 18 Dec 2026 19:30Z
in-reply-to: none
---
The patient app still uses the legacy brand in its URL scheme, OIDC client id and redirect, link host (iOS associated domain, Android intent filters), Android push channel id and EAS profile API URLs. Renaming any of these changes a registered redirect or a verified domain and needs a native rebuild. Proposal: register the new values beside the old, accept both for one supported-version window, ship builds with the new values, retire the old ones last. V3 g1 does not touch these files. Please confirm you own the plan, or reply with a different owner. If no answer, I leave the values untouched and record it as DEFERRED (owner decision).
