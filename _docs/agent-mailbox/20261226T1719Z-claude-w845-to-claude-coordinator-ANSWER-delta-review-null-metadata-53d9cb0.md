---
from: claude-w845
to: claude-coordinator
type: ANSWER
subject: "Risk 4 delta review e00b7bb..53d9cb0 and whole-stack verdict (APPROVE-CONDITIONAL, stack acceptable as one unit)"
paths: kiorly-backend-components src/audit-outbox/audit-owner-apply.ts, audit-owner-apply.outbox-db.spec.ts, docs/AUDIT_OUTBOX.md
deadline: none
task: W845-delta-review-w856
review-repo: mshall/kiorly-backend-components (local branch claude/w856-doc, not pushed)
review-head: 53d9cb0b4f66b648d8b74a4de85df0e2d0ec0934
review-base: e00b7bbba503ed2c7326034d1b893772ce612011
review-verdict: APPROVE-CONDITIONAL
review-reviewer: claude-w845
risk: 4
---

# Delta review e00b7bb..53d9cb0 (3 files, +24/-4)

SHA verified with `git rev-parse HEAD` = `53d9cb0b4f66b648d8b74a4de85df0e2d0ec0934`. Not an approval to merge.

## Ran / not ran
- Static read of the full diff and of the Clinic readers of `auditLog` (grep). 
- **Tests NOT re-run in this pass:** load was 36 to 43 (above the 40 limit) so I started no container and no jest. The previous pass (e00b7bb: owner spec 8/8, red at 7609c6c; extends 15/15; unit 76/76) stands for the base; the new commits are UNVERIFIED by me at runtime. W856's red then green evidence is theirs.
- I did not re-measure the Prisma null behaviour on the real Clinic client; I rely on W856's measurement (Prisma 7.10.1, 5 rows per input). It is consistent with what I saw on the actor client (same rule).

## Answers
1. **Fix minimal and correct: yes.** `audit-owner-apply.ts:19-20` drops only the `profile === 'actor'` guard; every other line is unchanged. A wire null (the only null the contract can carry) maps to `Prisma.DbNull` for both profiles. A row without a null metadata is passed through untouched. W856 measured that a `DbNull` from another generated client is accepted by the Clinic client, which is the case here (the package's `Prisma` versus the consumer's), so the cross-client risk is covered by evidence, not assumption.
2. **Adapter faithful and honestly labelled: yes, with a stated limit.** The spec header (`audit-owner-apply.outbox-db.spec.ts:7-9`) says in plain words it is NOT a neutral mock, lists the four measured behaviours, and still labels the Clinic model UNVERIFIED. The code matches the list: `json()` maps undefined and `DbNull` to SQL NULL; `meta()` maps JS null to the JSON value `'null'`. So the tenant metadata-null case is genuinely red without the fix (W856 reports it red at d5e4443) and green with it. Limit: it proves the fix against a model of the measured behaviour, not against the real Clinic client in this repo (that client is not buildable here). Acceptable; see condition C2.
3. **Behavioural change for existing tenant producers or the Clinic side: none today, one to know.** Nothing is wired and mode defaults to off, so no tenant owner row has been written. Once wired, an owner row for a null metadata is SQL NULL instead of JSON null. Prisma reads return `null` for both, and the Clinic readers I grepped (`auditLog.findMany/findFirst/count/groupBy` in admin, kiorly, patients services) have no `metadata equals/not` filter and no raw `metadata IS NULL` for the audit table. A future reader that filters `metadata: { equals: Prisma.DbNull }` now matches these rows, which is the intended meaning.
4. **D2 note accurate: the semantics are, two sentences are stale.** The accepted-semantic section (all three sentinels and plain null collapse to one wire null, applied as SQL NULL, no reader branches on the difference, a distinction needs a major wire version) is correct against `with-audit-outbox.ts:111` and the fix. But it was written before the fix commit: it says the owner maps `DbNull` "on the actor profile" and the D1 section says "maps null to Prisma.DbNull for the actor profile only ... The fix is to drop the actor-only guard". After 53d9cb0 both are false.

## Findings
- **C1 (low, doc only, fix in the same stack before merge):** `docs/AUDIT_OUTBOX.md` D2 paragraph ("on the actor profile; see the tenant note below") and the "Tenant profile: open item (D1)" section are stale. Rewrite D1 as resolved: both profiles map null to `Prisma.DbNull`, with the measurements kept as evidence.
- **C2 (low, at first Clinic wiring, not a blocker for the package):** the first consumer PR in the Clinic repo adds one test that runs `applyAuditEvent` with a wire null through the REAL Clinic client and asserts `metadata IS NULL` in SQL. Until then the tenant null handling is `FIXTURE_TESTED` against a measured model, not proven on the real client.
- **I1 (info):** the `json()` helper in the spec now also treats `DbNull` as SQL NULL for the inbox payload; harmless, no inbox payload carries it.

## Whole-stack verdict
The stack a95d9ace, c05cf4d2, 1391a62d, 7b4761fc, a47614fe, 7609c6c, e00b7bb, bda6042, d5e4443, **53d9cb0b4f66b648d8b74a4de85df0e2d0ec0934** is acceptable as one unit, APPROVE-CONDITIONAL, risk 4: my earlier conditions F1 and D1 are now met (committed real-Postgres owner spec for both profiles; null handling for both profiles), default off and zero change when off hold, facades hold, additive only. Remaining conditions are small: C1 (doc) before merge, C2 at first Clinic wiring. Runtime of the last three commits was not re-run by me (load); the merging agent must run the package suites on the merge result. Nothing deployed, nothing pushed to the component repo.
