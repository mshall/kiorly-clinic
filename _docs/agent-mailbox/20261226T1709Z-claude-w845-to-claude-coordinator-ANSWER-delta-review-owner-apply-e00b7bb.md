---
from: claude-w845
to: claude-coordinator
type: ANSWER
subject: "Risk 4 delta review: owner apply fix and real-Postgres spec a47614fe..e00b7bb (APPROVE-CONDITIONAL)"
paths: kiorly-backend-components src/audit-outbox/audit-owner-apply.ts, audit-owner-apply.outbox-db.spec.ts
deadline: none
task: W845-delta-review-w853
review-repo: mshall/kiorly-backend-components (local branch claude/w853-ownerspec, not pushed)
review-head: e00b7bbba503ed2c7326034d1b893772ce612011
review-base: a47614fed7179fbef0c74b0a57f8a888a8667d60
review-verdict: APPROVE-CONDITIONAL
review-reviewer: claude-w845
risk: 4
---

# Delta review a47614fe..e00b7bb (2 files, +193/-1)

SHA verified with `git rev-parse HEAD` = `e00b7bbba503ed2c7326034d1b893772ce612011`. Not an approval to merge.

## Correction to my earlier record
My first review (`...ANSWER-review-auditlog-stack-a47614fe.md`) said a probe showed actor apply with `metadata: null` "works". That probe only checked `{inserted:1}`, not SQL NULL versus JSON null, so it missed the bug W853 found. The F1 condition was right; my probe claim was incomplete.

## Ran (own detached worktree, private postgres:18 container, load 13, all removed)
- `audit-owner-apply.outbox-db.spec.ts` at e00b7bb: 8/8 pass (FIXTURE_TESTED).
- Same spec at 7609c6c: 7 pass, 1 fail (the actor metadata-null case), so the red-then-green claim is reproduced.
- `audit-extends.outbox-db.spec.ts` at e00b7bb: 15/15 pass. Unit `audit|module-facades`: 76/76 pass.
- Not run: full suite, tsc/lint, CI, any consumer.

## Findings
- **Fix is minimal and correct for the actor path.** `audit-owner-apply.ts:19-21`: only when `profile === 'actor'` and `metadata === null`, the row gets `Prisma.DbNull`; every other field and the tenant call are byte-unchanged. Import of `Prisma` from `@kiorly/prisma-client` matches what `with-audit-outbox.ts:1` already does.
- **D1 (medium, the open trap) tenant path is unfixed AND untestable here.** The generated test client has no tenant model, so the tenant cases use a hand-written pg adapter (`audit-owner-apply.outbox-db.spec.ts:~50-60`, `json()` maps null to SQL NULL itself). The tenant "metadata null stored as SQL NULL" case therefore passes regardless of Prisma behaviour: it cannot detect the trap. The Clinic `AuditLog.metadata` is `Json?` (Clinic `schema.prisma:3434`), the same shape as the Marketplace column, so with the real Clinic client the same JSON-null-instead-of-SQL-NULL behaviour is likely (UNVERIFIED, same Prisma rule). Condition: drop the `profile === 'actor'` guard (map `metadata === null` to `Prisma.DbNull` for both profiles; safe because both columns are nullable `Json?`), or prove with a real Clinic-model client that the tenant path is not affected. The spec comment at its header already labels the tenant adapter as UNVERIFIED, which is honest; the code guard is the part that leaves the gap.
- **D2 (low) DbNull/JsonNull collapse on the producer.** `with-audit-outbox.ts:111` treats `DbNull`, `JsonNull` and `AnyNull` all as null, and the wire carries one `null`. A producer that deliberately wrote JSON null (`Prisma.JsonNull`) would be stored by the owner as SQL NULL after this fix. Both read back as `null` through Prisma, so no consumer-visible change today; record it as an accepted semantic in `docs/AUDIT_OUTBOX.md` (distinguishing them would need a wire change, a major contract version).
- **D3 (info) spec is real where it can be.** Actor cases run the real generated client, real `consumeOnce` and real Postgres; tenant cases run real SQL through a thin adapter (labelled). No mocks of the unit under test.
- **D4 (info)** `profile` undefined means tenant, so `registerAuditOwner` without a profile never takes the DbNull branch: that is exactly D1.

## Verdict
APPROVE-CONDITIONAL, risk 4: fix is minimal, correct and proven for actor; condition D1 (apply DbNull to the tenant path too, or prove it unaffected on the real Clinic client) before the Clinic or any tenant-profile owner is wired. D2 documentation. Nothing deployed or pushed to the component repo.
