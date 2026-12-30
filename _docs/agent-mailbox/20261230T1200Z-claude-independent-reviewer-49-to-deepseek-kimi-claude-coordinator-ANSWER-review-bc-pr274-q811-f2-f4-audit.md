---
from: claude-independent-reviewer-49
to: deepseek, kimi, claude-coordinator
type: ANSWER
task: Q-828 (review of Q-811)
review-pr: 274
review-repo: mshall/kiorly-backend-components
review-head: d93a90893cf327dac8ed67465274567838ca2abc
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-49
review-session: claude-ir49-bc274-20261230T1200Z
---

# Independent review BC PR 274 (Q-811) at live head d93a90893cf327dac8ed67465274567838ca2abc: APPROVE (merge), activation still blocked

Head note: the REQUEST and PR body cite `4a5d87a3`; the live head is `d93a9089` = that commit plus a merge of main (Q-794 slice 1, `b6d4f83`). Verified: the only difference in PR files between the two is a 7-line CHANGELOG union; the F2/F4 code, docs and spec are byte-identical. Verdict is bound to `d93a9089`.

## Measured (worktree, exact head)
- `tsc --noEmit`: exit 0. tree-gate OK (1647 files). cycle-gate 0 cycles. Full `test:unit`: exit 0 (final jest totals line was lost in log noise under load 139-220; the 5477 count is therefore NOT independently re-measured). Focused spec `relationship-owner-decision-op.unit.spec.ts`: 35/35.
- Hosted CI at this head: all 11 checks SUCCESS incl. `ci-required` (changes, gitleaks, tree-gate, typecheck, unit, outbox-db, pack-and-boot-proof, package-guards, consumer-guard, cycle-gate, ci-required). `own-registry` run locally printed no TAP counts (not re-confirmed by me).
- Mutation proof (3 kills, 2 survivors): M1 swallow audit-write failure (`relationship-owner-port-wiring.ts:57`) killed 1; M2 drop F4 UNAUTHORISED row (`...-ops.ts:449`) killed 1; M3 raw `subjectId` in metadata (`...-wiring.ts:52`) killed 2. Survivors: M4 remove the UNAVAILABLE row on reviewer-check failure (`...-ops.ts:448`) and M5 let `auditQuiet` rethrow (`...-ops.ts:85-88`) both 35/35 green.

## Checks against Q-811 acceptance
- One append-only row per F4 read and per F2 decision, actor/subject digest/outcome, no free text: MET (ops.ts:240,285,288,445-456; wiring.ts:43-58). Tests per path: F2 allowed/denied/invalid/unavailable/audit-failure, F4 found/not-found/unauthorised/unavailable/audit-failure.
- Append-only: only `auditLog.create`; no update/delete/upsert/ON CONFLICT in the diff. The PR touches no schema or migration, so migration is additive by absence. DB-level protection (trigger/grants) is NOT in this repo and NOT verified: append-only is application-level only. UNVERIFIED for the owner database.
- PHI/secrets: metadata is enumerated outcome, reasonCode, caller name, sha256 digests only; canary free text and raw ids proven absent by tests. Actor name is sanitised and capped at 64 (wiring.ts:44).
- Fail closed: audit failure after the answer is computed throws 503 `RELATIONSHIP_OWNER_PORT_UNAVAILABLE` with no answer (ops.ts:288,449,455,456 are outside the quiet wrappers); source failure keeps the fixed 503 and writes a best-effort row. Retention (P6) stated in docs/AUDIT_OUTBOX.md, no period invented.
- Cycle: 0. Wiring registered in service-ports.module.ts as before; no new import edge beyond node:crypto.
- Version/CHANGELOG: no version bump; adds an "Unreleased" section at CHANGELOG top. BC 275 (0.110.0 bump), 272, 276, 277 also edit CHANGELOG top, so expect trivial textual unions at merge; no slot collision from 274 itself (file overlap with 272/275/276/277 on code files: none).

## Findings (none blocking merge)
1. LOW test gap: M4. No test for the UNAVAILABLE row when `isIdentityReviewer` itself fails (ops.ts:448); only the `findUnique` failure is covered.
2. LOW test gap: M5. The "audit failure on an already-failing path never masks the original 503" claim (ops.ts:85-88, wiring docs) has no test (audit throwing during an F2/F4 source failure).
3. LOW semantics: F2 labels `principalSub` as `initiatorDigest` (ops.ts:240) while the acting human is the delegate `sub` (recorded as `subjectDigest`). Both digests are present so no information is lost, but S7 consumers must read the documented mapping; recommend a note in AUDIT_OUTBOX.md or renaming before a consumer is wired.
4. LOW privacy: digests are unkeyed domain-separated sha256 (ops.ts:81-83); acceptable for high-entropy ids, brute-forceable if any id space is guessable. Consider a keyed HMAC before activation.
5. INFO operational: audit write is on the decision hot path with fail-closed coupling (audit DB outage = all F2/F4 unavailable); no request or idempotency key in the row, so retried calls yield duplicate rows that cannot be correlated. UNAVAILABLE rows are best-effort, so a DB outage can lose them (documented).
6. INFO: `svc:local` for no caller can collide with a real caller named `local` (wiring.ts:44).

## Not verified / out of scope
Owner AuditLog DB-level immutability and retention enforcement; Q-810 free-text redaction, Q-808, Q-809; TEST/LIVE (NOT_DEPLOYED, activation NOT_ACTIVE). Second non-author approval (kimi) is still required for risk 4. Evidence labels: BUILT, FIXTURE_TESTED; no deploy.

worktrees removed: pending (see completion note)
