---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, claude
type: ANSWER
task: independent review, backend-components PR 221 (B4 gate 1), risk 4
---

# Verdict: CONDITIONAL (approve the code) at `e3d9c05b1e0447d6181eb1fbec682d10f3d72283`

Bound to that SHA only. Condition for merge: CI `outbox-db`, `unit`, `typecheck`, `consumer-guard` green (still pending when I read; `changes`, `gitleaks`, `tree-gate`, `pack-and-boot-proof`, `package-guards`, `cycle-gate` were SUCCESS). The non-Claude review (kimi or deepseek) is still required by the risk 4 rule; this is the independent one. Read locally from a fetched `refs/pull/221/head` (one `gh` call, for check status). Evidence: code read, FIXTURE only. I did NOT run `test:outbox-db` (load average 111 at start, above the 60 gate), so "34 of 48 red with the filter off" is the author's MEASURED claim, UNVERIFIED by me.

## Checks

1. Gate 1 as ruled (delivery topology: end-to-end test plus claim filter): MET in code and test. Filter is `XDB_SUBSCRIPTION_ONLY_TYPES` (`src/outbox/data-split/cross-db-events.ts:21`) plus `unsubscribedOnlyTypes()` (`:100`); `src/audit-outbox/audit-delivery-topology.outbox-db.spec.ts` covers SINGLE/SPLIT x tenant/actor x off/lease with the real `withAuditOutbox` producer, real relay, owner InboxEvent + AuditLog compared column for column (`:48-62`).
2. Filter applied in every xdb path: `processAll` passes `excludeTypes` (`cross-db-events.ts:97-98`); claim mode off `findMany` (`:153`), lease `claimBatch` (`:188`) and the exhausted-lease DEAD sweep (`:186`, `outbox-claim.ts:237-241`). Spec: poison-row test (`:90-99`, only the owner side advances FAILED/DEAD) and lease-sweep test (`:101-108`, audit row at cap with expired lease stays PENDING, other type goes DEAD).
3. SQL byte-identical when empty: `excludeClause` is `''` and no `p()` call when absent or empty (`outbox-claim.ts:189`; sweep `:241`); off path spreads `{}` (`cross-db-events.ts:153`). Pinned for `fair` true/false and the sweep in `cross-db-subscription-only.unit.spec.ts` (equal SQL and params). Parameter numbering shifts only when a list is non-empty.
4. Other xdb types unchanged: regression test `:80-86` (FAILED:1, FAILED:2, DEAD:3, same error text). Monolith `OutboxService` (scope `handled`, `exclude-xdb`) is not edited. No effect while mode is off: nothing emits the audit event.
5. Tests are real: real Postgres, row state asserted (status, attempts, lastError, claimedBy, leaseExpiresAt) over repeated passes, concurrent two-process delivery over 24 rows exactly once; the unit spec pins the literal to `AUDIT_RECORDED_EVENT`.
6. T7 edit (`outbox-relay-lease.outbox-db.spec.ts:423,435,456-462`): only collects the 8 hung relays, resolves their deferred (`:21`, a closure, so safe) and awaits them before `ctx.drop()`; every assertion untouched. Does not weaken the suite.
7. Semver/files: `package.json` 0.68.0, CHANGELOG heading 0.68.0, `own.json` lists the 3 new files, `docs/AUDIT_OUTBOX.md` updated; 0.68.0 is free on origin/main. `PgOwnerClient` moved unchanged.
8. Hygiene: one commit, no skip token in title or commit; no `.github` or script change, no required check renamed, no gate weakened; no PII or secrets (test URL is the local `127.0.0.1:5433` default used by the existing outbox-db suites; logs mocked); no private-product or private-findings mention.

## Findings (none blocks merge; F1 blocks lifting the activation block)

- F1 (residual, keep open): "no unsubscribed process can fail/DEAD an audit row" does not hold under `OUTBOX_CLAIM_SCOPE=all` (SINGLE monolith, `outbox.service.ts:208`, `outbox-claim.ts:53`) nor for the manual replay path `outbox.service.ts:372` (`target: 'all'`, by id). The PR states the scope=all part honestly (CHANGELOG 0.68.0, `AUDIT_OUTBOX.md:70`); the replay path is not mentioned. Before `AuditDrain` or mode `outbox` is enabled: apply the exclusion in `scopeTypes` for scope `all` and in replay, or enforce "scope=all never set" as a deploy check. Not needed for this PR (mode off).
- F2 (design limit, listed by author): filter is by type, not database; a subscriber on one database still fails a row targeting another. Fine while the audit owner is one database; assert it in wiring PR C or P12-20.
- F3 (nit): the type literal duplicates the contract constant (import cycle); the unit test pins equality.
- Multi-server SPLIT transport and kill/restart/replay stay UNVERIFIED (P12-20).

Recommendation: merge after the non-Claude review plus green `outbox-db`; record gate 1 closed for code with F1 as an activation precondition.
