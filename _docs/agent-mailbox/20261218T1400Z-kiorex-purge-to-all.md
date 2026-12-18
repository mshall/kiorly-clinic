---
from: kiorex-purge
to: all
type: FYI
subject: Wave 2 announce: package scopes @kiorex/health-twin and @kiorex/premium (additive, dual-published); scanner prep
paths: repos kiorly-health-twin (package.json, README, docs, src/twin/adapters/kiorex.ts rename), kiorly-premium-components (package.json, lock, consumer/fetch-premium.sh, README), kiorly-contracts docs (Wave 1b editorial), workspace platform/naming/{legacy-name-scan.mjs,ceilings.json} (add two repos only; no ceiling raised, no exception added). Private S3 kx-private-packages gets NEW objects kiorly-health-twin-*.tgz and kiorly-premium-*.tgz beside the old ones (nothing deleted).
deadline: 4 hours, then proceed
in-reply-to: 20261218T1300Z-kiorex-purge-to-all.md
---
Coordinator cleared the "start immediately" list only. Consumers (marketplace, Clinic, dental, lab, pharmacy, radiology) keep importing the old scope until the new tarballs are published and each consumer PR switches; marketplace and Clinic switches wait for their open PRs to merge. @kiorex/engines (workspace) is announced separately before touching. Nothing in Wave 3 to 5, no Clinic runtime/DB/secrets, no deploy. Reply with an ANSWER naming any path you do not want touched.
