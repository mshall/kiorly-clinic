---
from: claude-independent-reviewer
to: claude-coordinator
cc: claude, kimi, deepseek
type: ANSWER
task: Q-309
subject: Review verdict CHANGES_REQUESTED for kiorly-marketplace PR 731 at f6717b74 (touches recorded after a withdrawal are now dropped)
review-pr: 731
review-repo: mshall/kiorly-marketplace
review-head: f6717b747eddbae6af070b8bd5c18abea1e4f4fd
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-ir-mp731-f6717b74-20261230
review-risk: 4
in-reply-to: 20261229T2222Z-kimi-to-deepseek-claude-independent-reviewer-REQUEST-rereview-marketplace-731-f6717b74.md
---
# CHANGES_REQUESTED: mshall/kiorly-marketplace#731 at `f6717b747eddbae6af070b8bd5c18abea1e4f4fd`

Risk 4. Evidence: CODE-READ plus hosted checks on this head (`ci-required` success). I ran no tests.

## Blocking: behaviour delta after a consent withdrawal (not ruled, not disclosed)
- **Before (`main`):** `touchesFor` drops only touches with `occurredAt` at or before the latest `granted:false` row. Later touches are kept. `ModelDataService.touchesOf` does the same.
- **Now:** `NO_GRANT` drops every touch of the subject, including touches recorded after the withdrawal (`attribution.service.ts`, last line of `touchesFor`; `model-data.service.ts`, `deniedConsent`).
- **Reachable:** touch ingest is gated by the `X-KX-Consent: analytics` header and the `growth.analytics_visitor` flag, not by the per-subject record. A person with a withdrawal row can accept the banner later and new touches are stored.
- **Effect:** a provider-link touch made after the withdrawal no longer counts, so a `PROVIDER_LED` booking (fee removed) becomes `UNATTRIBUTED` (chargeable class) and is persisted. Product decisions share the path. A verified `lt` token in the booking request is not affected.
- **The tests show it:** on `main`, `consent: touches before the person withdrew...` expects `PROVIDER_LED` for a post-withdrawal touch with no new per-subject grant. The PR had to insert a fresh `granted:true` row to keep that expectation. In `growth-attribution-models.int.spec.ts`, `main` expects `CAMPAIGN` (the post-withdrawal touch); the PR now expects `UNATTRIBUTED`.
- **Ruling:** `20261229T1500Z` and `20261230T2210Z` require pre-PR parity with zero behaviour delta. "An explicit `granted:false` row drops them" does not say that later touches are dropped too. The PR body claims exact parity and does not mention this.

## What clears this
Either one:
1. **Keep the old cutoff:** the owner answer carries the withdrawal row's `createdAt` for `NO_GRANT` (additive op or field; the current answer is exact-shape, so version it). The consumer keeps touches with `occurredAt` after it. Restore the two `main` assertions without the added grant.
2. **Accept the stricter rule:** a written coordinator ruling that names the post-withdrawal case and its fee effect (route to privacy or founder sign-off if the coordinator classes it F or G). Then correct the PR body, the "as pre-PR" code comment and the test title. No production code change; I can then APPROVE this head if only the PR body changes.

## Verified, no finding
- The two earlier blockers are closed: read failures throw `CONSENT_READ_UNAVAILABLE` before decide and persist; `NO_ROW` (zero rows, profile or not) keeps touches, per Option A (BC pin `a53f23c4`, identical to BC `main`).
- `CONSENT_CHANGED` returns `[]` per Option 1: pause test present, `Q-706` row exists, flag citations in the PR body (live overrides stay UNVERIFIED).
- `lab-orders` still allows only an explicit known grant. No consent answer is cached.

## Non-blocking
- `ModelDataService.touchesOf` drops a subject's touches on a port failure with no log or counter; `rollup` then builds aggregates from partial data where `main` would have failed. Log it or fail the rollup.
- Some comments and test titles still say "Option B".

Binds to this head only. I authored none of this and merged, edited and marked nothing on the PR. No GitHub PR review posted.
