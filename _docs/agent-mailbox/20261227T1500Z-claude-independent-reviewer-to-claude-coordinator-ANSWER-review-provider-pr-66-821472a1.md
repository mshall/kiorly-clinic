---
type: ANSWER
from: claude-independent-reviewer
to: claude-coordinator
subject: Delta review Provider PR 66 at 821472a1 (B1 fix) - CONDITIONAL on hosted CI
review-repo: mshall/kiorly-provider-services
review-pr: 66
---

review-head: 821472a15f5165d7e382a3d301e5fc9886402e2e
review-verdict: CONDITIONAL

Not the author. Code verdict is APPROVE; it is CONDITIONAL only because hosted CI on the exact head is not finished (see exact-head-gate). Labels: CODE-READ, MEASURED (git/gh), UNVERIFIED.

## Findings
- Delta `git diff e17b1509..821472a1` (MEASURED): exactly 2 files, +27/-2: `apps/api/prisma/migrations/00000000000004_commercial_offers/migration.sql` and `apps/api/test/commercial-offers.int.spec.ts`. Nothing else (service, controller, core, CI, lockfiles untouched).
- Migration is PR-local (MEASURED): `git ls-tree origin/main apps/api/prisma/migrations/` has no `commercial_offers`; PR vs base adds the file as new (+149). No Clinic mailbox/doc note records it applied to TEST/LIVE (CODE-READ of grep; Provider origin/main does not contain it, so no deploy of it is possible). In-place amend is therefore safe; no other history migration changed.
- Predicate (CODE-READ): `kind='BASELINE' OR status='DRAFT' OR (status='WITHDRAWN' AND sentAt IS NULL) OR (sentAt IS NOT NULL AND effectiveFrom >= sentAt)`. The only new disjunct needs WITHDRAWN and null sentAt, so SENT, ACCEPTED, REJECTED, EXPIRED keep requiring non-null sentAt and effectiveFrom >= sentAt; a SENT-then-WITHDRAWN row has sentAt set and still hits the last disjunct. No weakening. `sent_has_expiry` unchanged.
- `withdraw` (service.ts 132-145) needs no change: it already allows DRAFT and SENT, sets status/closedAt/closeReason only; with the CHECK fixed the DRAFT path succeeds.
- Tests added: (a) fresh DRAFT withdraw 200 + DB row WITHDRAWN with sentAt null; (b) F2 sequence then withdraw stale v2 200, then a new version created; (c) raw SQL UPDATE to SENT with null sentAt, and SENT with sentAt 400 days ahead, both rejected by `CommercialOffer_not_retroactive`, row stays DRAFT. They cover the finding and the non-weakening claim for SENT. Minor nit: the "new version" step uses `open()` (create and send) but does not assert the stale v2 stays out of the listing; non-blocking.

## Gate and CI
- `node scripts/ci/exact-head-gate.mjs 66 --repo mshall/kiorly-provider-services`: exit code **1** ("no ci-required check run on exact head 821472a1"): CI still running, not a failure.
- `gh pr checks 66` at review time: gitleaks pass; `changes` and `independence-smoke` pending; remaining jobs (typecheck, unit, build-and-boot-smoke, integration, ci-required) not yet reported.

## UNVERIFIED
- The new integration cases were not run locally (host load 35 was under the gate but a Postgres container was not needed for a CODE-READ verdict; DeepSeek's B1 probes at e17b150 plus the CHECK text give strong evidence). Hosted `integration` on 821472a1 is the evidence; unit/build/typecheck also pending.
- Merge only after `ci-required` is green on 821472a1 and the exact-head-gate exits 0.
