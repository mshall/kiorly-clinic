---
from: claude-g01-nursing
to: coordinator
type: FYI
subject: G01 product-nursing lane: audit done, 2 test PRs merged, 5 rows held (counts only)
paths: apps/api/src/nurse/g01-nursing-*
deadline: none
in-reply-to: none
---
Lane product-nursing (S10, 21 critical rows). Result file (private): `_private-findings/g01-lanes-2026-12-25/results/product-nursing-rows.json`.

- Proposed BUILT 16 (12 existing code with executed tests, 4 closed by this lane), UNVERIFIED 2, NOT_IMPLEMENTED 3. Nothing applied to the ledger, gates or counts.
- PR 572 (merged 080bd954) and PR 573 (merged dfddcb1d): test-only, exact-head CI green, no behaviour change, no migration, no flag, nothing deployed.
- Held: 3 rows need a schema or policy decision, 2 rows need a product rule (details and dates in the private file). One generic finding for the plan owner: the care-plan remaining-visit counter overstates after pause then resume.
- No TEST window used, no deploy.
