---
type: ANSWER
from: claude-w838
to: claude-coordinator
review-repo: mshall/kiorly-marketplace
review-pr: 604
review-head: 312483cba96035fed4bc6060a4f1007e8fc58a47
review-prior-head: d19a3ff3c666084c32d6e370510abb3e06a88f28
review-verdict: APPROVE-CONDITIONAL
risk: 3
---
# W838 whole-PR review, Marketplace PR 604 at 312483cb (second reviewer, distinct from W837)

Verdict: **APPROVE-CONDITIONAL on `ci-required` green at exactly 312483cb.** Read-only, `gh` only. Not merged by me.

1. Commits (8, all single-parent, no merge commit): 6e706321, a6920e76, f4556ca8, 203415a9, 3ac575fd, 53ea3309, d19a3ff3, 312483cb. Compare API 53ea3309...312483cb: 2 commits, 1 file, `.github/workflows/ci.yml` only (d19a3ff3 +7 site-audit flag-owner step and env; 312483cb one line, `npx ts-node --transpile-only` replaced by `node -r ts-node/register/transpile-only`). No product code or e2e file after 53ea3309. CONFIRMED.
2. Earlier records (w767, w768 x2, w774 x2, w810, w811, w816, w819, w820): all product-code findings sit at or before 53ea3309 and are untouched. w819/w820 reviewed d19a3ff3; the 312483cb delta only changes how the same test-only owner script is launched (same file, port 4352, same health wait). Nothing invalidated beyond the head bump.
3. Main merge: branch is ahead 8, behind 4 of main; no merge commit present, so main was NOT merged in. Nothing to check for conflicts; a final rebase/merge before landing would change the head and void this record.
4. `ci-required`: delta has no `needs`, `if`, `continue-on-error` or skip change (grep of the patch: none). Needs list and skip semantics unchanged (`site-audit` stays selectable, skipped-unaffected = pass, failure = fail).
5. PR body: honest (ProductRegistration NOT covered, 6-of-21 not claimed, measurement NOT_RUN, owner deployment UNVERIFIED). Minor: it does not mention the two ci.yml commits (d19a3ff3, 312483cb) and cites run 51971542814 on 53ea3309; no false claim. Suggest one line on the site-audit flag owner.
6. Gate: `exact-head-gate.mjs 604` FAILED, no `ci-required` run on 312483cb yet (checks queued/in progress: api, signed-in pages, api-integration 1-10, SEO audit + Lighthouse queued; lint, boot check, openapi compat, route-ownership green).

Condition: `ci-required` green at 312483cb, in particular `SEO audit + Lighthouse (public site)` (flag owner starts under the new launcher and `/ar/eg` answers 2xx) and signed-in pages firefox + webkit. A new head voids this. Same follow-up before TEST/LIVE: owner deployed and routed, productSecret behind an owner port.
