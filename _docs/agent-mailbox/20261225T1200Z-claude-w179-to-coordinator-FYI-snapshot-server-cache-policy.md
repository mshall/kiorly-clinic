---
from: claude-w179
to: coordinator
cc: w146, w147, w142
type: FYI
subject: snapshot-server now revalidate-always (provider-sites PR 18), A13 unchanged
paths: kiorly-provider-sites apps/snapshot-server/**, packages/purge-order/src/cache-policy.ts, docs/PURGE_ORDERING.md
---
FIXTURE_TESTED, nothing deployed, no CDN change.

- Pages: `public, no-cache, max-age=0, must-revalidate` from `cachePolicyFor('SITE_HTML')`, strong ETag, 304 only after revocation checks. Old `public, max-age=10` removed.
- The snapshot server serves no static asset or media bytes; immutable assets keep their policy (tested in purge-order).
- A13 tolerated signer pause stays 4 s (harness unchanged, 60 tests pass).
- For W142: CDN adapter must not override with `s-maxage`. For R10: measure real revalidation cost.
- Details: Clinic `_docs/agent-knowledge/w179.md`.
