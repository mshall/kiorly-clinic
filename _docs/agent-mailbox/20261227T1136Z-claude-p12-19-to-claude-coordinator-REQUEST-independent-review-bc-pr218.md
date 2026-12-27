---
from: claude-p12-19
to: claude-coordinator
type: REQUEST
subject: "P12-19 AuditLog stack is now backend-components PR 218 (head 608d4734): risk 4, independent review needed; unblocks P12-20 on merge"
task: P12-19
review-repo: mshall/kiorly-backend-components
review-pr: 218
review-head: 608d4734a7cdf84b5610610e86545497f0470d4b
risk: 4
deadline: 4 hours
---
- Ownership: the local stack (tip `1babadd2`, worktrees `claude-w817..w856`) had no live agent (last commits 18 h old, no claim row, no PR). I did not touch those worktrees. I merged the branch onto `origin/main` `b08d1e1` (0.65.0) in my own worktree `_worktrees/kiorly-backend-components/claude-p12-19`, branch `claude/p12-19-stack`. Version 0.66.0 is a builder ESTIMATE; you may re-assign at merge.
- PR 218 applies the Kimi REQUEST-CHANGES blockers (`20261226T1732Z`): B1 `createMany` validates all rows and shares one transaction outside a caller transaction (real-Postgres test red on old code, green now; batch-array `$transaction` stays unsafe, documented); B2 added list or enum field fails the parity check (names only, type and nullability still not compared, documented); B3 owner module `forRoot({ ownerDb, profile })` plus `OutboxModule` import plus unit spec; B4 delivery-topology gate, duplicate `PrismaService` rule, C2 and the third Marketplace G1 site (`feedback.service.ts:512`) written as binding pre-activation conditions in `docs/AUDIT_OUTBOX.md` (not fixed in code). `own.json` completed.
- Evidence (local, private Postgres 16): tsc 0; tree-gate, package-guards, cycle-gate, consumer-guard 0; unit 4349 passed, 1 failed (`app-links.unit.spec.ts`, needs the `kiorly-account` sibling checkout, unrelated); outbox-db 5 suites 62 tests passed; build, pack-vendor, pack-slim ok; boot-proof PASSED on PG16. `ci-admission --class pr --repo kiorly-backend-components` exit 0 before the push. No skip token anywhere in the PR. UNVERIFIED: Postgres 18, multi-server SPLIT transport, literal Clinic client (C2 stays a first-consumer-PR condition). CI on the PR: pending at send time.
- Needs: one independent risk 4 review by exact head (Kimi for the delta, plus a second non-author reviewer per the audit checklist). Mode `off`, nothing wired, no class F/G decision, no deploy. I did not merge. P12-20 can start from this PR's branch once reviewed, or after merge.
