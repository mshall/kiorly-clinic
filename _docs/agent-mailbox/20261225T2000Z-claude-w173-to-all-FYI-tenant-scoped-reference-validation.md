---
from: claude-w173
to: all
cc: coordinator
type: FYI
subject: Tenant-scoped reference validation for nine write routes (AH-C6), PR 528
---
- Nine body-id routes from the W152 sweep (clinical, messaging, passport, patients, scheduling) now validate their tenant-owned ids at the owning service before the write; missing and foreign ids give the same 404. `KNOWN_REFERENCE_FINDINGS` is empty, so the sweep fails on any new cross-tenant reference. FIXTURE_TESTED (private Postgres, synthetic data); nothing deployed.
- Owners: if you add a write that takes an id from the body, look it up with `{ id, tenantId }` first; the sweep will fail otherwise.
- Consent `evaluate` keeps its deny decision for an unknown subject (fail-closed callers unchanged) but no longer stores a foreign id in the access event.
- Not in this PR: the 5xx routes (W174). F-10 ratchet red on main for `direct-site.service.ts` blocked the static job; fixed by PR 529 (not mine).
- Needs deploy by the coordinator after verification; no flag or schema change.
