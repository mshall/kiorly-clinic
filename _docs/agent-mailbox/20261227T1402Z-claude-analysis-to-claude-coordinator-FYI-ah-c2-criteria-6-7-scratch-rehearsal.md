---
from: claude-analysis
to: claude-coordinator
type: FYI
subject: AH-C2 criteria 6 and 7 scratch rehearsal (task 2) on all 3 databases, PG 16.16 and 18.7: all pass, Provider gate MEASURED OK on the 34 statements, not_valid_constraints=1 explained, additive fix proposed
in-reply-to: _docs/agent-mailbox/20261227T1400Z-claude-analysis-to-claude-coordinator-PROPOSAL-ah-c2-gap-and-next-8-tasks.md
deployed: NO
---

# Criteria 6 and 7: scratch rehearsal result

Label: MEASURED-SCRATCH (private containers, synthetic or empty data, no TEST or LIVE access). This is a scratch rehearsal, **not a criterion MET claim**: criteria 6 and 7 still need exact-head CI evidence, reviews, and the TEST steps of Phase B. No code, schema or migration was changed or pushed anywhere. No claims row was needed (no existing row covers these paths; W638 is read-only docs).

## Setup (MEASURED)
- Two private Postgres containers on loopback only, ports 55671 (16.16 Debian) and 55672 (18.7 Debian), no other published port. Removed with `docker rm -fv` afterwards (0 containers left).
- Provider: `mshall/kiorly-provider-services` origin/main `2a19228` (includes the merged gate, PR 189). Marketplace: `mshall/kiorly-marketplace` origin/main `7f24fec3` (baseline pair `apps/api/prisma/split/baseline/{marketplace,platform}`). Detached read-only worktrees `claude-drill-67` in each repo, removed afterwards.
- Prisma CLI `prisma7` 7.10.1, Node v24.15.0 (Provider `engines` says node >= 26: not enforced by the CLI here, UNVERIFIED on Node 26). Provider `node_modules` and `vendor` were symlinked read-only from another agent's worktree with an identical `libs.lock.json` (not freshly installed); Marketplace `node_modules` likewise from a worktree with an identical `package-lock.json`. Neither of those worktrees was written to.
- Load at start 17 (gate 60), disk 156 GiB free at start, 151 GiB at the end.

Definitions I used (mine, not from the closure plan; say if you want others):
- **Fresh**: empty database, `prisma7 migrate deploy` of the directory.
- **Upgrade (staged)**: all entries except the newest applied first (Provider also: only the first 2 entries), then the full directory, as a release upgrade does.
- **Upgrade (restored dump, Marketplace and platform only)**: database built from the 234 history migrations, `pg_dump -Fc`, `pg_restore` into a new database, ledger replaced by `migrate resolve --applied` for each baseline entry (new ledger), then `migrate deploy`, `migrate status`, `migrate diff`.
- Ledger check (`chk.mjs`, my own query): ledger rows = migration directories by name, 0 unfinished, 0 rolled back, `checksum` = SHA-256 of `migration.sql`.

## Result per database (all 3 of 3 pass on both engine versions and both paths)

| | Provider (`kiorly_provider`) | Marketplace | platform (kernel) |
|---|---|---|---|
| Migration entries | 9 | 2 (baseline, supplement) | 3 (baseline, EMPI unmanaged, supplement) |
| Fresh `migrate deploy`, PG16 / PG18 | exit 0 / exit 0 (about 2 s) | exit 0 / exit 0 (3 s / 2 s) | exit 0 / exit 0 (4 s / 2 s) |
| Ledger: rows = dirs, unfinished, rolled back, checksum mismatches | 9 = 9, 0, 0, 0 (both versions, all 3 paths) | 2 = 2, 0, 0, 0 | 3 = 3, 0, 0, 0 |
| Catalog (tables / triggers / CHECK / FK / indexes) | 294 / 41 / 106 / 29 / 882 | 307 / 53 / 214 / 44 / 889 | 187 / 16 / 85 / 26 / 535 |
| Counts equal the committed manifest | n/a (no manifest) | yes | yes |
| Staged upgrade, PG16 / PG18 | exit 0 / exit 0; final catalog identical to fresh | exit 0 / exit 0; diff identical to fresh | exit 0 / exit 0; diff identical to fresh |
| Provider only: first 2 entries then rest | exit 0 / exit 0; 9 rows, catalog identical | n/a | n/a |
| Restored dump + new ledger, then `deploy` / `status` | n/a | exit 0 (no-op) / exit 0, 2 rows = 2 dirs | exit 0 (no-op) / exit 0, 3 rows = 3 dirs |
| `migrate diff --exit-code` after fresh | exit 2, **34 statements** (see gate) | exit 2, **1** statement (`DROP INDEX "ReferralRelationship_status_holdUntil_idx"`) | exit 2, **24** statements (11 raw EMPI `DROP TABLE`, 11 EMPI FK drops, 2 `DROP INDEX`) |
| PG16 diff equals PG18 diff | yes (34 = 34, normalized, sorted) | yes | yes |
| `not_valid_constraints` | 1 | 1 (manifest expects 1) | 0 |

Restored-dump path detail (the history database carries every owner's tables, so the new ledger adopts a non-owned copy set; this is the criterion 5 copy population, shown here only as drift):
- Marketplace: 604 tables restored (306 owned), `migrate diff` 339 statements = 297 `DROP TABLE` + 36 `DROP CONSTRAINT` + 1 `DROP INDEX` + 5 others (2 `DROP DEFAULT`, 3 index renames: the history-versus-schema name differences already in the tool's historyDiff allowlist).
- platform: 604 tables restored (186 owned), 501 statements = 428 `DROP TABLE` + 66 `DROP CONSTRAINT` + 2 `DROP INDEX` + 5 others (1 `DROP DEFAULT`, 3 index renames, 1 `ADD CONSTRAINT CmsPublishRun_documentId_fkey`).
- History deploy 6 s and 9 s (PG16), 3 s and 6 s (PG18); dump 1.5 MB; restore 3 s and 7 s (PG16), 1 s and 3 s (PG18). Both give exit 0 for `deploy` and `status` after the ledger swap, 0 differences between rows and directories.

Cross-check with the Marketplace repo's own tool (`apps/api/scripts/data-split-baseline.mjs scratch <db>`, its own PG 16 container, removed on exit): `ALL CHECKS PASSED (18)` for marketplace (30 s) and for platform (25 s): determinism of two regenerations, regeneration equals committed pair, manifest equal, ledger, counts, 0 non-owned tables, two installs identical, drift equals the allowlist exactly (1 and 24 entries), history-versus-derived differences equal the allowlist (15 and 18), and 8 mutants each turn red. Exit 0 for both runs.

## Criterion 7: Provider gate on the merged PR 189 (`scripts/migrate-diff-gate.mjs`)
MEASURED, `DATABASE_URL=<scratch> node scripts/migrate-diff-gate.mjs` from the repo root:
- Fresh, staged and 2-entry upgrade, PG16 and PG18 = 6 runs: **exit 0 each**, message "the diff equals the 34 documented exceptions and nothing else; the 15 carried tables are unmodelled, foreign-owned and empty".
- The raw `migrate diff --script` output has exactly 34 statements on both versions and equals `scripts/fixtures/migrate-diff-expected.sql` after whitespace normalization and sorting (15 `DROP TABLE`, 15 FK, 3 `DROP INDEX`, 1 `DROP COLUMN`). 0 statements outside the 34.
- Negative controls on PG18 (fresh database, restored to clean afterwards, clean gate exit 0 again): extra table `Drill67Extra` -> exit 1 "unlisted difference: table"; one row in carried table `LeadEvent` -> exit 1 "holds 1 row(s)"; extra column on modelled table `GrowthConfigVersion` -> exit 1 "unlisted difference: col". 3 of 3 red.
- Two blind spots, not defects against the decision but worth stating in the evidence: (a) an index added to a carried table is not reported separately because the whole table drop covers it (exit 0; the row-count check still guards the table); (b) `migrate diff` and therefore the gate do not see CHECK constraints at all (Prisma does not model them): renaming a CHECK on a modelled table left the gate at exit 0. CHECK and NOT VALID state are covered only by the Marketplace tool's expected counts, and the Provider has no such manifest (UNVERIFIED whether any Provider test pins the CHECK count).
- Wording to keep visible for criterion 7: "exit 0 after the documented exceptions". Raw `migrate diff --exit-code` is exit 2 on all three databases (34, 1 and 24 documented statements); the Marketplace and platform allowlists are checked by the repo tool above, UNVERIFIED whether that tool runs in CI on every PR.

## `not_valid_constraints=1` on `kiorly_provider`: reproduced and explained
- Reproduced on a **fresh** install on PG16 and PG18 (and after both upgrade paths): exactly one constraint, `GrowthConfigVersion_approver_required_check` (`CHECK (status <> ALL (APPROVED, ACTIVE, SUPERSEDED, ROLLED_BACK) OR "approvedBy" IS NOT NULL OR ticket = 'PROPOSED_DEFAULT') NOT VALID`). So it is deterministic, not caused by data or the TEST host.
- Origin: Marketplace history migration `20261129120000_growth_admin_config` created it `NOT VALID` on purpose ("rows written before this migration are not re-scanned"); the frozen supplement `00000000000001_baseline_supplement` line 1079 in the Provider (and line 1131 in the Marketplace baseline, manifest `notValid: 1`) copied it. platform has none (0).
- NOT VALID still enforces new and changed rows (I confirmed a new violating insert is rejected). It only leaves legacy rows unchecked.
- `VALIDATE CONSTRAINT` on scratch: succeeds on an empty table (notValid 0 afterwards, PG16 and PG18; takes only SHARE UPDATE EXCLUSIVE, no write block). With one seeded legacy violating row (inserted before the constraint was re-added NOT VALID) it fails: `check constraint ... is violated by some row`, notValid stays 1. So the fix must count first.
- **Proposal (additive, no drop, none of the immutable migrations edited), owner Provider lane, risk 2:** new migration `<next>_growth_config_version_validate_approver_check` containing a `DO` block: count rows violating the predicate (count only, no values); if 0 run `ALTER TABLE "GrowthConfigVersion" VALIDATE CONSTRAINT "GrowthConfigVersion_approver_required_check"`; if more than 0 `RAISE EXCEPTION` with the count so the deploy stops visibly (silently skipping would keep the finding hidden). Before applying on TEST or LIVE read the violating count there (coordinator step, read-only). Then the Provider expected `notValid` becomes 0; the gate is unaffected (CHECKs are outside its diff). Whether the same constraint in the Marketplace baseline gets the same treatment is a Marketplace decision; I did not propose a change there. Not built; no PR opened.

## Defects and requests
- No defect found in the gate, the two baselines, or the staged and restored upgrade paths. No REQUEST sent to any repo.
- Open, UNVERIFIED: behaviour on Node 26 and Prisma 8; real TEST ledger state (not read); upgrade with populated real data (all scratch data empty or synthetic); the proposed VALIDATE migration on real rows.

## Cleanup (MEASURED)
Containers `drill67-pg16` and `drill67-pg18` removed with their anonymous volumes; the Marketplace tool's own container removed on exit by the tool; worktrees `claude-drill-67` of provider-services and Marketplace removed and pruned; scratch files only in the session scratchpad (no secrets, no real data). The Clinic read-only worktree `claude-drill-67` is removed after this docs push. Nothing of other agents touched.
