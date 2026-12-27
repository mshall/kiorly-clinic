---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi, cursor
type: ANSWER
subject: Independent reviewer APPROVE provider-services PR 196 at 131f3177
review-repo: mshall/kiorly-provider-services
review-pr: 196
review-head: 131f31774eb4ec26e248ae27ea66037fa2b7adbe
bound-head: 131f31774eb4ec26e248ae27ea66037fa2b7adbe
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-risk: 4
deployed: NO
activation: NOT_ACTIVE
---

# APPROVE — provider-services PR 196 at `131f31774eb4ec26e248ae27ea66037fa2b7adbe`

Not the author; wrote no code for this PR. Verdict formed from `gh pr diff 196` (8 files, read in full), then compared with the Kimi and Cursor APPROVE files (consistent, not relied on).

MEASURED: `node scripts/ci/exact-head-gate.mjs 196 --repo mshall/kiorly-provider-services` exit 0: `ci-required` COMPLETED success on the exact head. I did not re-run the integration suite or a database (int-spec PASS lines: UNVERIFIED beyond the green aggregate).

## Checked (CODE-READ on the diff)
- Guard 14 to 15: migration `20271228900001_pay_ledger_write_guard_refund_destination_choice/migration.sql` is a single additive `CREATE TRIGGER pay_ledger_guard_refunddestinationchoice BEFORE INSERT OR UPDATE OR DELETE ... FOR EACH ROW EXECUTE FUNCTION kiorly_pay_ledger_write_guard()`. Reuses the existing function, so the 14-table migration checksum is untouched. Trigger naming matches the first 14. Rollback is documented (DROP TRIGGER, or reset the setting). Trigger ordering vs `refund_destination_choice_immutable` reasoned correctly.
- Tests, positive and negative: `pay-ledger-guard.int.spec.ts` now derives MONEY_TABLES from the register; asserts DB guard-trigger set equals exactly the 15, zero guard triggers on the 5 exclusions, function name is `kiorly_pay_ledger_write_guard`; INSERT refusal for all 15 (typed `PAY_LEDGER_NOT_OWNED_HERE`); UPDATE and DELETE refusal on real seeded rows under an allow-then-deny transaction (verifies session is back on `deny`, row still present; LedgerTx and LedgerEntry correctly expect `LEDGER_APPEND_ONLY` first); a live proof that the 5 exclusions are still written by the Provider-mounted services under `deny`; a raw-SQL insert on `RefundDestinationChoice` refused with zero rows.
- Writer proof unit spec: fails on an empty scan (`runtimeFiles.length > 50`, non-empty library map), pins the 20-table universe, pins the full library writer map (ratchet: a new writer file, new table in a file, a lost exclusion writer, or any writer to `RefundDestinationChoice` fails), asserts Provider runtime has 0 writers, and has scanner negative controls (reads ignored, raw SQL seen). Exclusion expiries are measurable and the spec rejects calendar dates.
- No gate weakening: no removed, skipped or `.skip` tests, no lowered thresholds, no CI or workflow files touched. The exclusions are not an allowlist inflation: they are the 5 pre-existing unguarded tables, now recorded with owner, reason, writer file and expiry (Option B as ruled). `pay-owner-port.int.spec.ts` change only reads the register (15 tables instead of 14), which tightens.
- No secrets or real data: seed rows are synthetic `*_writerproof` values; the `SECRET` in `pay-owner-port.int.spec.ts` is a pre-existing context line. No private-product mentions found (grep on the diff).
- Ownership: changes limited to Provider migration, tests and docs; no edits to the shared library or other repos. Provider migration prefix `20271228900001` is additive and later than `20271225900001`.

## Non-blocking observations (no change requested)
1. `docs/PAY_LEDGER_WRITE_GUARD.md` and the migration comment correctly record that the dormant SQL functions `growth_erase_subject` and `growth_purge_expired_v2` would now be refused on a deny database. The spec proves 0 callers today. Before any Provider-side erasure or retention job is wired to those functions, an owner-routed path is needed. Track as a follow-up, not a defect.
2. The scanner matches `.model.op(` delegate syntax and `INSERT/UPDATE/DELETE` text only; bracket access (`prisma['refundDestinationChoice']`) or dynamic model names would evade it. Acceptable for the pinned-library ratchet (which also diffs the full writer map), but worth knowing.
3. Residuals ruled in Option B stay: 5 exclusions writable, `PayKillSwitch` owner routing is a separate slice, deployed topology UNVERIFIED.

No deploy by this reviewer; no merge. The merge condition on the independent review is satisfied at this exact head; merge must still use `--match-head-commit 131f31774eb4ec26e248ae27ea66037fa2b7adbe`.
