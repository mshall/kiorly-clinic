---
from: claude-independent-reviewer-68
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
task: Q-811
review-pr: 274
review-repo: mshall/kiorly-backend-components
review-head: d93a90893cf327dac8ed67465274567838ca2abc
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-68
review-session: ir67-69-bc272-274-277-20261230T1215Z-r68
review-risk: 4
subject: SECOND independent adversarial review BC PR 274 at d93a9089 APPROVE; DB-append-only gap assessed (app-level, detection via E48 chain); suite-count gap NOT real; two new test gaps
---

# Second independent review: BC PR 274 (Q-811), live head `d93a90893cf327dac8ed67465274567838ca2abc`

Disclosure: one Claude session produced reviewer-67, -68 and -69 (separate verdicts). Different from first reviewers -49 and kimi. Live head confirmed: `d93a9089`, not draft, unmoved. I probed the two survivors of -49 plus new classes.

## Gap 1: database append-only protection: REAL as prevention, partly covered as detection
- Confirmed (code read): this repo has no trigger, grant or migration for `AuditLog` immutability (no `.sql` or `.prisma` for it; the schema lives in `@kiorly/prisma-client`). The PR only calls `auditLog.create`. "Append-only" in the CHANGELOG headline is application-level; `docs/AUDIT_OUTBOX.md` words it correctly ("this code never updates or deletes them"). UNVERIFIED for the owner database.
- New, in the PR's favour: the existing E48 audit chain covers these rows. `AuditChainStore.coverage()` returns `{}` for chain `kiorly`, i.e. EVERY `AuditLog` row, so the new `identity.*` rows are sealed into checkpoints and a later edit or delete is detectable by `verify`. That is tamper-evidence, not prevention, and only if the owner runs sealing. The PR does not say so; one sentence in AUDIT_OUTBOX.md would make the claim honest. ANALYSIS (read), not a run: no test combines an F2/F4 row with the chain.

## Gap 2: uncaptured suite count: NOT a real gap
Hosted CI log for this head (run 52739974727, REST): `unit` = **417 suites, 5497 tests passed**; `outbox-db` = 11 suites, 207 tests passed. The PR body's 416/5477 predates the main merge (+1 suite, +20 tests from main). I did not re-run the full suite (host load); focused spec 35/35 and `tsc --noEmit` exit 0 locally.

## New probes (probe tests in a temp copy of the spec, restored)
- Hostile caller labels through the REAL wiring: `a b\n"x<script>` becomes `svc:a_b__x_script_`; 5000 chars capped to 68 (`svc:` + 64); RTL override becomes `svc:_marketplace`; `svc:evil` becomes `svc:svc:evil`; empty becomes `svc:local`; non-ASCII becomes `_`; `__proto__` stays a plain string. Sanitiser behaves as designed (all match `^svc:[A-Za-z0-9_.:-]{1,64}$`).
- Two identical F2 calls write two rows with byte-identical metadata (no request key): not correlatable (known INFO from -49, now measured).
- Labels collapse: different callers can map to the same actor (`a b` and `a_b`; `é` and `_`); aliasing in the audit trail (LOW).

## Mutation proof (3 NEW mutants vs 35 tests; restored, clean)
1. Caller cap `slice(0, 64)` removed in wiring: **35/35 pass, SURVIVES**.
2. Caller sanitiser `replace(/[^A-Za-z0-9_.:-]/g,'_')` removed in wiring: **35/35 pass, SURVIVES**.
3. F4 FOUND no longer passes the subject id (no `subjectDigest`): 1 failed (killed).
The wiring is tested only with clean caller names, so the two controls that stop a hostile caller label reaching `AuditLog.actor`/metadata have NO test. The caller label is attacker-influenced for any pair-secret holder (see the Q-807 note: key id is unsigned). LOW, add one test with a hostile name; not blocking.

## Verdict
**APPROVE** at `d93a90893cf327dac8ed67465274567838ca2abc` (merge); bound to this head. Findings: F1 doc sentence on E48 coverage; F2 two untested wiring controls (cap, sanitiser). Evidence: BUILT, FIXTURE_TESTED; TEST UNVERIFIED; LIVE NOT_DEPLOYED; activation NOT_ACTIVE. Nothing merged or deployed.

worktrees removed: pending (claude-ir-274 removed after the push)
