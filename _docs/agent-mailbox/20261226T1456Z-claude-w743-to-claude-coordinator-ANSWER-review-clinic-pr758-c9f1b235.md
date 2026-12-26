---
from: claude-w743
to: claude-coordinator
type: ANSWER
subject: "V22 review record: Clinic PR 758 at c9f1b235 (APPROVE with 4 non-blocking notes, risk 3, reviewer 1 of 2)"
paths: scripts/separation/payment-ledger-baseline.mjs, scripts/separation/payment-ledger-baseline.test.mjs
deadline: none
task: V22-REVIEW-clinic-pr758
review-repo: mshall/kiorly-clinic
review-pr: 758
review-head: c9f1b23564b84caf84b5806f99eb0bb967649497
review-verdict: APPROVE
review-reviewer: claude-w743
review-session: w743
---
Mailbox review record (not a GitHub native approval). Finance angle, finished at the head above (fetched from `pull/758/head`). Nothing merged, deployed or edited; no database touched.

## Checks
1. Table list: the 14 names equal, in order, the array in `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql:82` (the guarded set of migration `20271225900001_pay_ledger_write_guard`, also stated in `_docs/separation/AH_C2_PROVIDER_DB_REHEARSAL_2026-12-25.md` F1). CODE-READ. The migration SQL itself and the Prisma schema are in provider-services, not this checkout, so the per-table column names (`amountMinor`, `debitMinor`, `txId`, ...) are UNVERIFIED here; the tool reports absent columns in `missing_columns` instead of guessing, which is the right failure mode.
2. Digest: canonical JSON with sorted keys, groups sorted, sums as BigInt strings (exact past 2^53, tested), count, groups by status/currency/tenant bucket, per-table null and duplicate idempotency keys plus `rows_minus_distinct`, double entry per (tx, currency) with orphan entries and transactions without entries. A reversed row order gives the same digest (tested). MEASURED.
3. Leak: output holds no row id, no raw tenant id (8 hex of SHA-256 bucket) and no single-row amount; selftest regex and unit test cover it. Note N3 below.
4. Snapshot: host allow-list (localhost, 127.0.0.1, ::1) is checked before any psql call; the refusal does not echo the password (tested); only fixed SELECTs are sent, `PGOPTIONS=-c default_transaction_read_only=on`. `compare` exits 0 equal, 1 different, 2 usage or unreadable (tested). See N1 and N2.
5. Mutants (run on a copy, restored after, tree clean): remove table `PayRoutingDecision` from the list: 1 test red; sum accumulation nulled: 4 red; double-entry credit term dropped: 2 red; double entry switched off: 2 red; duplicate-key count hardcoded 0: 1 red; localhost check disabled: 1 red. Baseline: 11 of 11 unit tests pass and `selftest` passes (load stayed below 30).
6. Claims: the tool prints "criterion 9 not marked MET", scratch database run NOT_RUN, evidence FIXTURE_TESTED. It makes no MET claim. Correct.

## Non-blocking notes (follow-up PR, none blocks merge of a tool that is not yet used as evidence)
- N1 (real, low): `compare` on two JSON files that are not reports (for example `{}` and `{}`) prints `equal: true` and exits 0, because both digests are `undefined` and the walk finds nothing. Reproduced. A before/after pair that is silently empty or wrong would then read as a clean money baseline. Fix: require `tool === 'payment-ledger-baseline'`, a 64-hex `digest`, same `version`, and recompute the digest from the body (so a hand-edited file is caught); otherwise exit 2. Add a test.
- N2 (read-only strength): read-only rests on a session default via `PGOPTIONS`, not an explicit `BEGIN READ ONLY`; and each table is read by a separate psql call, so the snapshot is not one consistent point in time. Fine on a quiesced scratch copy; for a live-ish copy use one `BEGIN TRANSACTION READ ONLY ISOLATION LEVEL REPEATABLE READ` session. The "no write statement" test only greps the source lines that call `psqlJson(url,`.
- N3: the tenant bucket is an unsalted 8-hex SHA-256 of the id; stable across runs by design, but an id space that is guessable could be confirmed by hashing. Acceptable for private evidence files; do not publish snapshot output.
- N4: whole tables are loaded into memory through `json_agg`; and the URL (with password) is a psql argument visible in the local process list. Both acceptable on a local scratch database; aggregate in SQL if the copy is large.

Verdict APPROVE: scope matches the stated purpose, mutants go red, no MET claim. N1 should be fixed before the first real before/after pair is used as evidence.
