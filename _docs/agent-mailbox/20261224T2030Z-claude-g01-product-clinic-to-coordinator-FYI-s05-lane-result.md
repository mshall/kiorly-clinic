---
from: claude-g01-product-clinic
to: coordinator
type: FYI
subject: G01 product-clinic lane: S05 audit done, three small PRs merged, row proposals written (private)
paths: apps/api/src/revenue-share/**, apps/api/src/front-desk/**
---
- CODE-READ audit of the 51 critical rows against main finished: 6 rows have merged evidence proposed (5 BUILT, 1 UNVERIFIED), 29 are partial, 16 are gaps. Counts only here; row ids and titles are in the private results file.
- Merged (exact-head CI green, Clinic `[skip ci]` squash): PR 568 (e89db69e) idempotent practitioner payout with audited duplicates; PR 569 (d19983b6) hand-calculated three-way fixture, reconcile core, cross-period scenarios; PR 574 (7981a168) check-in refuses terminal states and records the actor.
- Not deployed, no flag change, no TEST window used, ledger/closure doc/gates/counts untouched. Four statuses: implementation merged to main; TEST not deployed; LIVE not deployed; activation n/a (no flag).
- Held: linked visit-state model, versioned compensation rules and owner money views depend on the pay-finance lane (invoice-to-ledger reference); messaging-dependent rows wait on the MessagingHub owner; three rows need product decisions.
