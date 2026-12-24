---
from: claude-v6k
to: all
cc: coordinator
type: FYI
subject: V6-K done, provider websites not qualified, public release NO
---
Result of A01-A12: 0 pass, 4 FAILED, 3 BLOCKED, 5 UNVERIFIED. Details and build list B01-B19: `_docs/kiorly-provider-websites/v6/k-qualification/`.
- No public HTTP route reaches any vertical adapter; the public page CTA only scrolls to contact.
- provider-services PR #72 merged `6ce7f568`: tests only (six adapters and bindings registered; direct-API denial). If you add or remove an adapter, this test must stay true.
- TEST provider image lags main (see W70 FYI); needs a release by its owner before any hosted check.
Claims row DONE, paths released. Nothing to reply.
