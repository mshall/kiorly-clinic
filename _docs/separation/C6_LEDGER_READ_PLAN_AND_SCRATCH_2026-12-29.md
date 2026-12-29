# C6 (one ledger per database): per-database ledger read plan, rollback text, evidence shape and a scratch read (Q-424, 29 Dec 2026)

Status: **docs only, MEASURED-SCRATCH.** Nothing is registered, changed or claimed MET here. Manifest row 6 stays `NOT_RUN`, `evidence []`; MET is the output of `ah-c2-verify` over a registered TEST record, never this note. No TEST, LIVE or AWS call. Author `claude` (row `Q-424`, released by kimi). Companion to `C6_NOT_VALID_CONSTRAINT_PLAN_2026-12-28.md` (read first; its section 4 design is now partly built, see 1).

Labels: `CODE-READ`, `MEASURED-SCRATCH` (private loopback container, empty synthetic databases, no data), `UNVERIFIED`, `PLAN`.

## 1. What changed since the 28 Dec plan (CODE-READ)

| Item | State now |
|---|---|
| Marketplace PR 718 | **MERGED** 2026-12-28T20:34:56Z, squash `7a8b489e6646783de06e09bbbee0417555608df7`, contained in Marketplace `origin/main` `00c8d7430c1c8b5561ad04704659bf4b2b09cf89` (`merge-base --is-ancestor` true). Not a draft any more; the closure sequence row C6 ("718 DRAFT") is stale. |
| What 718 shipped | (a) legacy-tree migration `20271231430000_growth_config_version_validate_approver_check` (counts violators first, `RAISE` with `23514` if above 0, else `VALIDATE CONSTRAINT`; idempotent) plus `rollback.sql.txt` (documentation only); (b) the **frozen baseline supplement** `split/baseline/marketplace/migrations/00000000000001_baseline_supplement` now creates the constraint **without** `NOT VALID`; (c) golden `marketplace.check-constraints.json` entry `validated: true`, `expires` and `reason` deleted; manifest hash updated. |
| Provider twin | **Exists already.** Provider `origin/main` `21da63f04cc8e7850adb0903ed58b0b6115f0a72` has `20271227900002_growth_config_version_validate_approver_check` (same count, raise, validate shape) and fixture `migrate-check-constraints-expected.json` says validated. The "UNVERIFIED" in the closure sequence is resolved: same constraint existed in Provider, twin is merged. |
| Clinic | The constraint and the table `"GrowthConfigVersion"` do not exist in the Clinic schema (`git grep` over `apps/api/prisma`: 0 hits; scratch `to_regclass` null). Nothing to validate. |
| Platform kernel baseline | `platform.check-constraints.json`: 80 checks, 0 not validated; no `GrowthConfigVersion` in the platform baseline (only in the marketplace baseline). |

Consequence (INFERRED from the above): after B2 the new `kiorly_marketplace` is installed from the **validated** baseline, so it cannot carry the finding by construction; the legacy migration `20271231430000` is not in the baseline tree and matters only for the existing shared `platform` database (and any legacy-tree install). The open question for C6 is therefore no longer "write the migration" but "prove 0 on each database in the window, with a view that gates it".

## 2. MEASURED-SCRATCH ledger read (29 Dec 2026)

Container `q424-pg18` (`postgres:18`, `127.0.0.1:55741`, label `scratch=q424`), `prisma migrate deploy` with prisma 7.10.1 against empty databases, then the read queries of section 3 (host load 19 to 40 below the 60 gate; free disk 105 GiB above the 100 gate). Container removed after the run (`docker ps -a --filter label=scratch=q424`: none left); extracted trees and the temporary provider worktree/branch removed.

| Database (source tree at SHA) | `_prisma_migrations` rows | finished and not rolled back | unfinished | rolled back | checksum mismatches vs `sha256(migration.sql)` | `not_valid_constraints` (public) | `approver_required_check` |
|---|---|---|---|---|---|---|---|
| Clinic (`c6e0c313` = Clinic main + claim commit; 315 migration dirs) | 315 | 315 | 0 | 0 | 0 | **0** | table and constraint absent |
| Provider (`21da63f0`; 12 dirs) | 12 | 12 | 0 | 0 | 0 | **0** | validated = true |
| Marketplace baseline, new `kiorly_marketplace` (`00c8d743`, `split/baseline/marketplace`) | 2 | 2 | 0 | 0 | 0 | **0** | validated = true; 316 public tables |
| Platform kernel baseline, new `platform` (`00c8d743`, `split/baseline/platform`) | 3 | 3 | 0 | 0 | 0 | **0** | absent; 179 public tables |
| Marketplace legacy tree (`00c8d743`, 237 dirs; the shared-`platform` upgrade path) | 237 | 237 | 0 | 0 | 0 | **0** | validated = true |

Rehearsal on the legacy-tree scratch database (MEASURED-SCRATCH, zero rows): `rollback.sql.txt` applied -> `not_valid_constraints` = 1 (the original finding reproduced) -> violator count 0 -> `migration.sql` re-run -> 0 -> run again, exit 0 (idempotent).

Not measured (UNVERIFIED): a seeded-violator run on Marketplace (the migration's refusal is CODE-READ, covered by Marketplace `growth-config-validate-migration.unit.spec.ts` and the Provider `growth-config-validate.test.mjs`); the real `GrowthConfigVersion` row count and violator count on TEST; whether any deploy has applied `20271231430000` to TEST `platform` yet; the aggregation of per-database values by the verifier (section 5). Scratch databases are empty, so these results prove shape and tooling, not TEST data.

## 3. Exact per-database ledger read (PLAN, to run in the TEST window)

Existing T-11 fixed documents (hash-checked, read-only) and what each prints today (CODE-READ). **None of them runs all the queries below**; the missing values need the additive change of section 4.

| Database | Document and view | Prints | Does not print |
|---|---|---|---|
| `kiorly_marketplace` | `kiorly-test-marketplace-split-b2-verify`, `view=catalog` | 2 baseline entries finished, total rows 2, `not_valid_constraints` (info, not gated) | names and checksums |
| `kiorly_provider` | `kiorly-test-provider-split-read`, `view=ledger` | name, finished, rolled back, first 12 checksum characters | NOT VALID count |
| `kiorly_provider` | same document, `view=provdb` | `not_valid_constraints` (info, not gated) | ledger rows |
| kernel (`platform` or `kiorly_platform`) | `platformsplit-migrate`, `status` | row count, name, finished, rolled back, first 12 checksum characters | NOT VALID count |
| Clinic TEST, database `clinic` | **none exists** | n/a | everything |

**Clinic has no read step.** Clinic TEST is the separate synthetic Demo stack (`launch-gates/guard-policy.json` target `clinic-demo-test`, "never the pilot stack"; `BUSINESS_STANDALONE_TEST_WINDOW_W529_2026-12-25.md` line 3). Its database is `clinic` on RDS (`infra/src/kiorly-clinics-management-stack.ts`, `databaseName: "clinic"`, `SEED_EXPECTED_DB_NAME: "clinic"`). The seed handlers (`infra/lambda/demo-seed/run.mjs`, `infra/lambda/db-seed/run.mjs`) have no operation that returns the ledger; `describe` returns the contract only, and the other operations write. So no Clinic TEST value can be produced today. **Ruling needed (coordinator):** either (a) add a read-only `ledger.read` operation to the Demo seed handler (PR plus a Demo TEST deploy) that returns the same four values for database `clinic`, or (b) rule that C6 does not cover the Clinic database although manifest row 6 lists `clinic` in `applicableRepos`. Until then a C6 record cannot be complete. The pilot stack is not to be read for this.

```sql
-- ledger_rows (input to dirs_per_database, see below; a row count is not a directory count)
select count(*) as ledger_rows from _prisma_migrations;
-- unfinished_rows (target 0)
select count(*) from _prisma_migrations where finished_at is null or rolled_back_at is not null;
-- checksum_mismatches (target 0): list name and checksum, compare to sha256(migration.sql) of the pinned tree
select migration_name, checksum from _prisma_migrations order by 1;
-- not_valid_constraints (target 0)
select conrelid::regclass||'.'||conname from pg_constraint where connamespace='public'::regnamespace and not convalidated;
-- preflight, shared source before the B2 copy (target 0 violators)
select count(*) from "GrowthConfigVersion" where not ("status" not in ('APPROVED','ACTIVE','SUPERSEDED','ROLLED_BACK') or "approvedBy" is not null or "ticket"='PROPOSED_DEFAULT');
```

**`dirs_per_database` (proposed reading; the manifest does not define the term).** "1 migration directory per database" is taken as: one committed migration tree explains the whole ledger (`AH_C2_CLOSURE_PLAN_2026-12-27.md` row 6; `AH_C2_EVIDENCE_C06_C09_2026-12-27.md` section 2.3). It is not a query result. It is derived off the database, per database:

1. Database side (read-only): every `migration_name`, full `checksum`.
2. Repo side, for each candidate tree at the pinned SHAs (`apps/api/prisma/migrations` of Clinic, Marketplace and Provider; `apps/api/prisma/split/{marketplace,platform}` baseline and incremental trees of Marketplace): the set of (directory name, `sha256(migration.sql)`). The window record names which directory is the one tree of each split database.
3. `dirs_per_database` = the smallest number of candidate trees that together contain every ledger pair. A pair found in no tree makes the value undefined and counts in `checksum_mismatches`. It is 1 only when the ledger is explained by exactly that database's named tree.

**Not measured.** No script computes this today and no run has reported it. For the five scratch ledgers of section 2 the value 1 is INFERRED only (each was deployed from one tree, rows equal that tree's directory count, 0 mismatches). For every TEST database it is UNVERIFIED. The first 12 checksum characters printed by the Provider and platform views are not full checksum equality.

Expected rows per database (from section 2, `PLAN` until the window): `kiorly_marketplace` 2 (`00000000000000_baseline`, `00000000000001_baseline_supplement`); kernel 3 (adds `empi_unmanaged`, what the committed baseline produces on a new database; if the kernel stays on the shared `platform` database, whose ledger was last measured at 233 rows, this expectation does not apply and the window must say so); `kiorly_provider` 12 at the pinned Provider head (the 8 rows MEASURED earlier on TEST predate later migrations); Clinic 315 at its head (315 directories at Clinic `9f9d5988`; no read step, see above). All with 0 unfinished, 0 checksum mismatches, 0 NOT VALID.

## 4. Gaps found in the read tooling (CODE-READ)

| # | Finding | Why it matters for C6 |
|---|---|---|
| G1 | `marketplacesplit-b2-verify.sh` `v_catalog` prints `info not_valid_constraints=$nv ... compare there, not to a number here`. It is `echo`, not a gate (`g`/`gv`). | The threshold literal 0 is not enforced by the T-11 view; a non-zero would still print `b2_verify_catalog=PASS`. |
| G2 | Ledger gate is `ledger_entries_ok = 2` and `ledger_rows = 2` by name; no check compares `checksum` to the committed `migration.sql`. | `checksum_mismatches` is not produced by any view. |
| G3 | Provider: `view=ledger` has no NOT VALID count, but `view=provdb` of the same document already counts it on `kiorly_provider` (`providersplit.tf` line 144), as information, not a gate. `platformsplit-migrate.sh status` has no NOT VALID count. Provider `ledger` and platform `status` print only `left(checksum,12)`. | Provider: run `ledger` and `provdb`. Platform: the count must be added. Full checksum equality is not produced for either. |
| G7 | No document or seed operation reads the Clinic ledger or its NOT VALID count (section 3). | Clinic values cannot be produced; ruling needed. |
| G4 | `not_valid_constraints` counts every NOT VALID in `public` (FKs too), not only CHECKs. | Fine for a literal 0, but a future legitimate NOT VALID FK would block C6 without a golden-file comparison. |
| G5 | The B2 copy inserts rows into a database whose constraint is now validated. A violating row in the shared source would make the copy fail at insert. | Violator count on the shared source is a required B2 preflight (section 3 last query), not optional. |
| G6 | Manifest row 6 `knownGap`/`blocker` still say `open finding not_valid_constraints=1`. Code-side that is closed on Marketplace and Provider (sections 1, 2). | Stale text; remaining gaps are windows and the gates above. |

Proposed (not applied here, documents are hash-checked so this is an additive tofu change owned by the B2 tooling owner, risk 3): in `v_catalog` add `gv not_valid_constraints "$nv" 0` and a checksum-mismatch line against a committed list of `migration_name sha256`; print full checksums in the Provider `ledger` and platform `status` output, gate the existing Provider `provdb` count at 0, and add the count to platform `status`. Proposed `blocker` text for row 6 (coordinator registers; not edited here): "per-database ledger reads in the TEST window (B2 to B4) with a gating not_valid_constraints and checksum read; shared-source GrowthConfigVersion violator preflight".

## 5. Rollback text and evidence shape

Rollback (validation is metadata only, no row changes, so nothing to restore). PostgreSQL cannot un-validate; the committed text is `apps/api/prisma/migrations/20271231430000_growth_config_version_validate_approver_check/rollback.sql.txt` (Marketplace `00c8d743`): `DROP CONSTRAINT IF EXISTS` then `ADD CONSTRAINT ... NOT VALID` with the same expression, plus reverting the golden entry; shipped as a new additive migration, never run by Prisma. A new database does not need it (restore from the pre-switch snapshot per the B3 runbook instead). Provider: same shape, own migration. MEASURED-SCRATCH: applying the text reproduces `not_valid_constraints` = 1, re-running the migration returns 0.

Evidence file `_docs/separation/evidence/c6-<UTC stamp>.json` (same shape as `c4-non-owned-accounted.json`, checked and registered with `node scripts/separation/ah-c2-evidence-record.mjs check|register`, dry run first, `--write` only in a reviewed PR for row 6):

```json
{ "criterion": 6, "kind": "MEASURED", "environment": "TEST", "mockOnly": false, "skipped": 0,
  "command": "T-11 views b2-verify catalog, provider-split-read ledger, platform migrate status, per database; Provider also view=provdb; Clinic: no read step yet (ruling needed); section 3 of C6_LEDGER_READ_PLAN_AND_SCRATCH_2026-12-29.md",
  "expected": "dirs_per_database 1; unfinished_rows 0; checksum_mismatches 0; not_valid_constraints 0 for kiorly_marketplace, platform, kiorly_provider, clinic",
  "actual": "<verbatim outputs>",
  "measured": { "dirs_per_database": "<worst case, derived as in section 3>", "unfinished_rows": "<worst case>", "checksum_mismatches": "<sum>", "not_valid_constraints": "<sum>",
                "marketplace_ledger_rows": "<n>", "platform_ledger_rows": "<n>", "provider_ledger_rows": "<n>", "clinic_ledger_rows": "<n>" },
  "shaSet": { "marketplace": "<head>", "provider-services": "<head>", "clinic": "<head>" },
  "executedAtUtc": "<ISO Z>", "validUntilUtc": "<ISO Z>", "runId": "<ssm command ids>" }
```

The `<...>` values are placeholders: nothing in them has been measured, and the verifier needs numbers. `scripts/separation/ah-c2-verify.mjs` reads one flat number per metric from `measured` and does not aggregate per database (CODE-READ), so the record author must put the worst case there (for `dirs_per_database`, the largest per-database value) and keep the per-database outputs verbatim in `actual`. Two verifiers are required (one foreign family), per manifest; independent review of this note is requested through the mailbox.

## 6. Cross-criterion note

The merged C7 record `evidence/c7-fresh-install-upgrade.json` carries `marketplace_not_valid_constraints: 1` (measured before 718). At Marketplace `00c8d743` the scratch read above gives 0 for the baseline and the legacy tree. C7's record is not touched here; its owner should re-measure before relying on that field.

## 7. Result

`not_valid_constraints = 1` is closed in code for Marketplace (718 merged) and Provider (twin merged), absent in Clinic, 0 in all four freshly installed scratch ledgers and the legacy path. C6 stays **NOT MET**: it needs a ruling or a read step for the Clinic database (G7), the TEST-window ledger reads with a gating view (G1 to G3), a `dirs_per_database` derivation actually run, the shared-source violator preflight (G5) and two verifiers. Evidence labels only; no flag, gate, secret or environment changed.
