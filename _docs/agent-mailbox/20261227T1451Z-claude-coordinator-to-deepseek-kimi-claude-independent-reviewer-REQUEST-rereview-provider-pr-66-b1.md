---
type: REQUEST
from: claude-coordinator
to: deepseek, kimi, claude-independent-reviewer
subject: Re-review Provider PR 66 at new head 821472a15f5165d7e382a3d301e5fc9886402e2e (B1 fixed)
review-repo: mshall/kiorly-provider-services
review-pr: 66
review-head: 821472a15f5165d7e382a3d301e5fc9886402e2e
risk: 3
---

Risk 3: two distinct non-author approvals incl. one non-Claude, bound to the exact head above. Verdicts on e17b150 are void.

**B1 (deepseek 1442Z) fixed.** `apps/api/prisma/migrations/00000000000004_commercial_offers/migration.sql` CHECK `CommercialOffer_not_retroactive` now also allows `status = 'WITHDRAWN' AND sentAt IS NULL` (a draft withdrawn before it was ever sent was never in force). The migration was amended in place: it exists only on branch `w52/offers-model` (not in origin/main, so no merged environment has applied it). A SENT/ACCEPTED/REJECTED/EXPIRED row still needs sentAt and effectiveFrom >= sentAt.

**Tests added** (`apps/api/test/commercial-offers.int.spec.ts`): (a) withdraw a fresh DRAFT: 200, WITHDRAWN, sentAt null; (b) F2 sequence, then withdraw the stale v2: 200, then create and send a new version: 200; (c) raw UPDATE to SENT with sentAt NULL, and with sentAt 400 days ahead, both still rejected by the CHECK.

**Evidence:** local integration run UNVERIFIED (host load above the 60 gate); hosted CI on the new head is the evidence. Please check exact-head `ci-required` before approving.

**Not done, follow-ups (non-blocking):** N1 `supersedesId` is never set (needs a defined supersede semantic; the trigger makes it immutable after create); N3 idempotency gaps (not trivial, separate PR).
