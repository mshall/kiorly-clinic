# AH-C2 criteria 1 to 3, task 4: Marketplace grant document, secret-reference audit, matrix re-run (27 Dec 2026)

Class A, risk 4 (review tier fixed 28 Dec 2026 per coordinator ORDER 20261227T2020Z; earlier text said risk 2; queue row Q-138 says 3; the stricter tier applies) (a draft, unapplied SQL document; it narrows privileges; no deploy, no flag, no gate, no money movement, no AWS, no database touched except one throwaway container). Evidence labels: **FIXTURE_TESTED** (synthetic scratch PostgreSQL, container removed afterwards), **CODE-READ** (file:line at the pinned SHAs), **MEASURED** (run today, numbers below), **UNVERIFIED**. Nothing here marks a criterion MET.

Four statuses: implementation `BUILT` (draft, not applied); TEST `NOT_RUN`; LIVE `NO`; activation `NOT_ACTIVE`. `[creative-tools]` considered, skipped: SQL and an audit report, no design work.

Pins: Clinic `origin/main` `40f7de06a`; Marketplace `origin/main` `7f24fec3038a` (read with `git -C ... grep` and `git show`, the shared checkout was never edited); scratch table list digest `fc2d1d93aaccbfa2aae5e1cb592ad6ae2f7a383d79803e26e85588b0150d26f7` (306 tables from the two Marketplace baseline migrations, plus `_prisma_migrations` = 307).

## 1. (a) The grant document

Both SQL files were first added by this PR and are now ALREADY on `main` byte-identical (merged PR 837, blobs `2e6e5aa7a18e` apply and `79820990bc01` reverse; the pins below still hold). Their location, in `infra/tofu/live/staging/frankfurt/agent-roles/`:

| File | sha256 (first 16) | Purpose |
|---|---|---|
| `marketplacesplit-roles-apply.sql` | `05b289f0ddc1b30e` | four roles `kiorly_marketplace_{owner,migrator,runtime,jobs}`, same CONNECT revokes, ownership, grants |
| `marketplacesplit-roles-reverse.sql` | `f52653e6099622c9` | roles lose LOGIN, ownership returns to the superuser; nothing dropped |

**Head-bound note (27 Dec 2026, fix of review F1/F2; supersedes the hash first recorded for 632e685c).** The hash above is the apply file after the F2 comment edits (full sha256 `05b289f0ddc1b30e119a16a640261d3c8fd31e89af30017c074a8a5f423dc34c`, MEASURED with `shasum -a 256`); the reverse pin `f52653e6099622c9` was re-checked and is unchanged (full `f52653e6099622c920457aa4968aef461b00fd687cdff98ca7bc0e957836c70a`). The head that carries this note is the one the re-review request names; any later change to the apply file needs a new pin.

| Item | At this head (MEASURED, throwaway PostgreSQL containers, synthetic only) | Inherited, NOT re-run here |
|---|---|---|
| Matrix shape | 13 allow, 60 deny, 0 failures on 16.16 and 18.7; same after reverse and re-apply | the per-database split 27/14/12/7 and the 9-foreign-database set of section 2 (632e685c) |
| Idempotence | ACL digest equal after repeated apply (16.16 and 18.7) | |
| Reverse | reverse, double reverse, re-apply: digest equal to the first apply, 0 login roles after reverse | |
| Mutations | 3 of 3 run were killed (`jobs_reads_sample`, `runtime_truncate`, `runtime_ledger_read`); the generator also defines a fourth, `runtime_connects_foreign`, which this report did NOT run (UNVERIFIED; earlier text claimed 4 of 4, corrected after DeepSeek B1) | |
| O3 query | the query in the apply file, executed verbatim (comment prefix stripped, no placeholder): 0 on a database without Pay tables, 0 with `RefundDestinationChoice` present, 1 with a simulated copy of `PspSetting`, 2 with a second copy of `PaymentIntent`, 0 again after cleanup; 16.16 and 18.7 | |
| Baseline used | the full Marketplace migration set (604 tables, 609 relations), taken from the independent reviewer's scratch input, not rebuilt by me; it still contains the 19 Pay tables because the migrations pre-date the split: the O3 query returned 19 on it, and the 19 were dropped on scratch before the clean 0 above | the 306-table and 3-sequence figures in section 2 and the 0-of-14 sweep are from the earlier run and were not reproduced on this baseline |

Nothing was applied to any real database, IAM or AWS.

Derived from `providersplit-roles-apply.sql` (W553 N6) and the merged `platformsplit-roles-apply.sql`. Neither of those two files is edited. Differences, each deliberate:

| Point | Provider / platform document | Marketplace draft | Why |
|---|---|---|---|
| Old login role and bridge membership | yes (old login becomes a member of the migrator) | **none** | `kiorly_marketplace` is a NEW database created by the host superuser in Phase B step B1 (design note, Migration order 1); no earlier login owns anything |
| Money tables (Provider section 6b revoke) | revoke on 14 tables | **not present, nothing granted** | the 19 `PLATFORM`-owned Pay-owner ledger tables (14 guarded + 5 recorded exclusions) are not on this database; `RefundDestinationChoice` is Marketplace-owned (replicated kernel table, `ALL`), expected present and not counted (Marketplace `model-databases.json`; closure plan); the Marketplace baseline has 0 of the 14 money-named tables (MEASURED, sweep below) |
| `jobs` tables | Provider: 4 tables; platform: `OutboxEvent`, `InboxEvent` | `OutboxEvent`, `InboxEvent` only, by name | F1 note least privilege; both tables exist in the Marketplace baseline (`model-databases.json`: `ALL`, replicated kernel) |
| `jobs` sequences | `USAGE, SELECT` on ALL sequences | only sequences owned by the two tables (`pg_get_serial_sequence`) | least privilege; the baseline has 3 sequences, none owned by those two tables, so `jobs` holds 0 sequence privileges (MEASURED) |
| `_prisma_migrations` revoke | unconditional | conditional on the table existing | **defect found by the scratch run**: on the empty database of step B1 the ledger does not exist yet and an unconditional `REVOKE ... ON TABLE` aborts the transaction. The platform document has the same unconditional line; it only works because that database is populated first (UNVERIFIED for any other order; not edited here, noted for the platform owner) |
| Default privileges | for migrator and old login | for the migrator only | the migrator is the only role that runs migrations |
| Re-run | idempotent | idempotent **and meant to run twice**: once on the empty database (B1), once after the copy (B2), which re-assigns ownership of the restored objects and re-issues the grants | restore creates objects owned by the superuser |

Properties, all FIXTURE_TESTED below: additive (no `DROP`, no `ALTER ... DROP`), idempotent (ACL digest equal after a second run), reversible (`marketplacesplit-roles-reverse.sql`; re-applying after the reverse returns the identical ACL digest), least privilege (runtime has DML only, no TRUNCATE, TRIGGER, REFERENCES, no ledger access; jobs has the two tables only). The secrets: three password variables `pw_mig`, `pw_run`, `pw_jobs`, never printed. They belong in the Marketplace's own secret container (closure plan criterion 2: "same four roles and secret containers for Mkt and Plat"); the document does not decide the container name.

Not part of this PR (stays as Phase B work, needs the coordinator window B1): an OpenTofu stage or fixed SSM document that carries the SQL with hash constants (the Provider `providersplit-roles.tf` pattern); creation of the database; the secret container; the host wiring. Nothing is applied.

## 2. (c) Matrix re-run on scratch (MEASURED, FIXTURE_TESTED)

Load before the run 20 to 35 (limit 60), disk free 151 GiB at the end (limit 150; the run itself freed everything it created). One throwaway container per run, no published port, name prefix `scratch-rolecheck-`, removed afterwards (`docker ps -a` showed none left). Generator at Clinic `40f7de06a` (the run commit; later main changes to the generator and samples are not covered, so the 13 allow / 60 deny counts are bound to that revision, not to this head): `scripts/separation/rolecheck-matrix.mjs` unchanged, sha256 `12e69e29c5fdcaaf3721aa229c576bea9216c4da86fd3eb2c0345ac1785ffa36`; its `marketplace` config is used as is (`jobs: ['OutboxEvent','InboxEvent']`, `inboxWriteDenied: null`, `money: []`). Samples `ActivationRedemption`, `LabPatientMerge`. 9 foreign databases (the Provider and platform databases plus 7 others, PUBLIC revoked).

Sequence per run: dry run in a rolled-back transaction (0 roles left) → apply on the empty database (B1) → load the two baseline migrations as the superuser (B2 restore) → apply again → apply a third time (idempotency) → matrix → three mutation controls → reverse → apply again.

| Item | PostgreSQL 16.16 | PostgreSQL 18.7 |
|---|---|---|
| Allow cells held | 13 of 13 | 13 of 13 |
| Denied cells held | **60 of 60** (runtime 27, jobs 14, migrator 12, catalog 7) | **60 of 60** |
| Failures | **0** | **0** |
| Run digest (sha256 of the sorted check lines) | `ea5f6495c36a212a8a711202b32584b278279a018d291880fffe3979077c92f6`, identical on a repeat | identical to 16.16 |
| ACL digest after run 2 equals run 3 (idempotent) | yes | yes |
| Dry run leaves roles | 0 | 0 |
| Owners after apply | all 306 tables and 3 sequences owned by the migrator (before: the superuser) | same |
| Mutation `jobs_reads_sample` | KILLED (`j03`, `c13`) | KILLED |
| Mutation `runtime_truncate` | KILLED (`r14`, `c11`) | KILLED |
| Mutation `runtime_ledger_read` | KILLED (`r10`, `c12`) | KILLED |
| After the three mutations are undone, digest equals the clean run | yes | yes |
| Reverse: login roles left / table owners / database owner | 0 / superuser / superuser | same |
| Re-apply after reverse: 3 login roles, owner migrator, ACL digest equals the first apply | yes | yes |

Catalog sweep (per-table, supplemental, NOT added to the denial count above): 307 public tables (306 + ledger); `jobs` can touch exactly `InboxEvent` and `OutboxEvent` (S, I, U, D) and holds no privilege at all on the other 305 tables; `runtime` has TRUNCATE, TRIGGER or REFERENCES on 0 tables, DML on 306, nothing on `_prisma_migrations`; 0 money-named tables in this database; `jobs` can EXECUTE 229 public functions (extension-owned and SECURITY DEFINER functions, section 8, the same observation as the platform re-run); 0 non-extension public functions are executable by PUBLIC.

**The 123-denial threshold is not reached by the generator shape.** The matrix gives 60 per database (finding F3 of the C3 run, unchanged). The coordinator has to decide whether criterion 3 counts the generator's cells or also the per-table sweep (here 305 + 306 x 3 further negative cells); that is a statement of the threshold, not something this task changes. Criterion 3 stays open: it needs `rolecheck view=all` on the real database in window B4.

Wrapper used (not committed; scratch only): a ~110-line Node script that reuses the generator's exports, creates the databases, applies the document three times, runs the matrix twice, three mutations, the reverse, and prints one JSON. Kept in the session scratchpad, not in the repository; every number above comes from its output.

## 3. (b) Secret-reference audit of the Marketplace repo

Method: `git -C /Users/shall/Documents/Peraonal/Work/kiorly-marketplace grep -n -I` on `origin/main` `7f24fec3038a` for database credential and role references: `DATABASE_URL` and its `_<DB>` variants, `DB_SECRET_ARN`, `secretsmanager`, `master_secret_arn`, `POSTGRES_*`, `PG*`, `kiorly_(platform|provider|marketplace)` role or database names, `/kx/` secret paths, `DB_USER`, `DB_PASSWORD`. Migration SQL, lock files and `*.md` documents were excluded from the per-line table (documents: 10 lines in five files, `DEMO_DATA.md`, `Docs/OVERVIEW.md`, `Docs/RUNBOOK.md`, `Docs/recovery/*`, all describing the single shared database; they are not configuration). No secret value was read or printed; the literal local test credential in CI and dev files is a well-known throwaway value and is not repeated here. Workflow secrets check: `secrets.*` with DB, DATABASE, PG or POSTGRES in the name in `.github/workflows`: **0 hits** (MEASURED).

Classes: **owner-correct** = names no foreign database or role, or is local or throwaway, or is tooling that must hold several URLs; **shared-platform** = still points at the one shared platform database or its master credential, has to change in or after Phase B; **unknown** = could not be classified from the repository alone.

### 3.1 Table (Marketplace repo, file:line)

| # | Reference | Where | Class | Note |
|---|---|---|---|---|
| M1 | DB secret JSON becomes `DATABASE_URL` at boot; `DB_SECRET_ARN`, `DATABASE_URL`, provider-neutral | `apps/api/boot-db-secret.mjs:5-31`, `apps/api/docker-entrypoint.mjs:27-65` | owner-correct | names no database or role; which database it reaches is decided only by the secret the deployer injects (M2, M3, H1) |
| M2 | `DB_SECRET_ARN=secretref:/<retired-brand>-platform/test/database`, the one secret of the platform database | `apps/api/env/kx-test.env.template:63` | **shared-platform** | no per-service database key; the same template line feeds the whole process. Must become the Marketplace's own container in B3 |
| M3 | RDS master user secret injected as `DB_SECRET_ARN` and made readable | `infra/tofu/modules/product-stack/main.tf:211,254`, `seed.tf:39,75`, `demo_seed.tf:83`, `outputs.tf:18`, `infra/tofu/modules/aws/database/outputs.tf:31-33` | **shared-platform** | master credential, no role split; used by the app, the seed Lambda and the demo-seed Lambda |
| M4 | demo-seed Lambda builds `DATABASE_URL` from `DB_SECRET_ARN` | `infra/lambda/demo-seed/run.mjs:50-55,92` | **shared-platform** | follows M3 |
| M5 | stack name `kiorly_platform` and its db secret output | `infra/tofu/live/staging/frankfurt/kiorly-platform/terraform.tfvars:21`, `outputs.tf:13`; the prod stack has the same output | **shared-platform** | the one legacy stack; no Marketplace-specific database |
| M6 | local default URL with the database name `kiorly_platform` | `apps/api/prisma7.config.ts:13`, `apps/api/.env.example:3`, `apps/api/scripts/data-split.mjs:16`, `apps/api/package.json:38` | **shared-platform** (name only) | local development default, a throwaway value, not a deployed credential; rename to the Marketplace database name once `kiorly_marketplace` is the target |
| M7 | per-database env names `DATABASE_URL_MARKETPLACE`, `_PROVIDER`, `_PLATFORM` | `apps/api/boundaries/data-split.json:5,10,15`, `apps/api/boundaries/table-database-map.json:10-12` | owner-correct | consumed only by the data-split tooling (`apps/api/scripts/data-split.mjs:167-168,195-199`, `data-split-backfill.mjs:46-48,125,133`, `data-split-lib.mjs:234`); a search of `apps/api/src` finds no runtime read of `DATABASE_URL_<DB>`, so the Marketplace runtime reads one `DATABASE_URL` (CODE-READ) |
| M8 | backfill tool holds a source URL and three target URLs | `apps/api/scripts/data-split-backfill.mjs:6,46-48` | owner-correct | one-time copy operator tool, refuses source equals target (`:125`); its credentials must stay with the operator and never be handed to a service runtime (rule for B2) |
| M9 | loopback-only guard and allow-listed child environment | `scripts/ah-c2/boot-on-owned-only-db.mjs:76-78,262,317-318`, `scripts/ah-c2/three-runs-authenticated.mjs:338,423`, `scripts/service-failure-drill.mjs:30` | owner-correct | refuses a non-local URL; never inherits the parent environment |
| M10 | isolation guard against a shared database | `tools/synthetic/src/guard.ts:33-35`, `tools/synthetic/src/cli.ts:16`, `apps/api/src/ops/synthetic-oracle.unit.spec.ts:53-56` | owner-correct | rejects `kiorly_platform` and non-local hosts |
| M11 | CI service-container Postgres, database `kiorly_platform(_test)` | `.github/workflows/ci.yml:75-87,302-324,419-425,458,599-610,706-721` | owner-correct | private to each job, literal throwaway test credential, no repository secret; naming only |
| M12 | per-process private test database | `apps/api/test/db-url.ts:2,7`, `apps/api/test/global-setup.ts`, `global-teardown.ts` | owner-correct | `kiorly_platform_test_<pid>_<ts>` |
| M13 | deploy workflow | `.github/workflows/deploy.yml:53-55,75-76` | owner-correct | only a role-ARN variable and an ECR target; no database credential |
| M14 | local e2e and dev stacks create a private database | `apps/web/e2e/*/stack.mjs`, `apps/ops/e2e/*/stack.mjs`, `tools/feature-inventory/local/stack.sh:17`, `scripts/seed-demo.sh:7`, `tools/help/capture-screenshots.mjs:6,38`, `apps/ops/e2e/onboarding.spec.ts:89` | owner-correct | local only; `onboarding.spec.ts:89` names `-d kiorly_platform` on the local port, naming only |
| M15 | comment "the owner never reads `kiorly_marketplace`" | `apps/api/src/growth/config/counsel-publisher.ts:15` | owner-correct | documents the intended target |
| M16 | `DATABASE_URL` text inside a semantic-corpus fixture file (29 matching lines, 152 occurrences) | `.github/ci/semantic-corpus/fixtures.json` | **unknown** | only lines 73-74 and 305-306 were sampled: test fixture text. The other 25 were not read: UNVERIFIED |
| M17 | one shared signing secret between products (signer and verifier pair) | `scripts/setup-partner-lead-secret.sh:2-7` | out of scope | not a database credential; shared by design (ADR-040); its secret paths carry the retired brand and belong to the naming programme, not to this audit |

Counts by class (table rows M1 to M17): owner-correct 10, shared-platform 5 (M2, M3, M4, M5, M6), unknown 1 (M16), out of scope 1 (M17). No row names the Provider's secrets or role names (0 hits for `kiorly_provider_*` in the Marketplace repo, MEASURED), and no row names a Marketplace role: the four roles do not exist yet.

### 3.2 Host side (Clinic repo, CODE-READ at `40f7de06a`), because the repository config above only chooses a secret; the host decides which one

| # | Reference | Where | Class |
|---|---|---|---|
| H1 | Marketplace process on the TEST host runs from the shared `/opt/kx/env/platform.env` | `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-switch2-lib.sh:14`, `scripts/release-rollback/window/ledger.sh:14` | **shared-platform** |
| H2 | the `postgres` secret bag holds `platform_password` and the three Provider role passwords side by side | `providersplit-ops-parity.sh:37`, `providersplit-roles-split.sh:42-47` | **shared-platform**: one bag readable by any identity that can read it; per-role keys exist for the Provider but the container is shared. Whether a separate per-service container holds a copy that the Provider runtime reads is UNVERIFIED |
| H3 | Provider own env file `provider-database.env` names the Provider runtime role and database, checked by name | `providersplit-switch2-write-env.sh:27-51` | owner-correct (the pattern the Marketplace needs: its own env file, its own secret container, a check that the file names role `kiorly_marketplace_runtime` and database `kiorly_marketplace`) |

### 3.3 What the audit means for criterion 2

- Today the Marketplace holds no foreign database secret in its repository (0 workflow secrets, 0 Provider references). It holds the shared platform one (M2, M3, H1), so criterion 2 for the Marketplace cannot be MET before B3 and the retirement of the old login role (N7, founder class G).
- Rule for Phase B, to be checked by the future audit script: after B3, the Marketplace process must reference only `kiorly_marketplace_runtime` (and, for migration, `_migrator`, which the running service must not hold), in a container no other service reads; the jobs role belongs to the jobs process only; no service references the backfill operator's URLs (M8).
- Not done here: an offline audit script (task 4 of the proposal named one; this task asked for the list and classification). It would be a new additive file in `scripts/separation/` that reads the host env and compose manifests, which are not in a repository. Marked as the next step, with the M-table as its first fixture.

## 4. (c) Re-run plan against the real databases (not run here)

| Step | What | Where | Window |
|---|---|---|---|
| 1 | create `kiorly_marketplace` (host superuser, T-11 `create-db`, UNVERIFIED that the allowlist accepts the name; CODE-READ it lists it) and the secret container | TEST host | B1 |
| 2 | dry run of `marketplacesplit-roles-apply.sql` (rolled back, dummy passwords; expect 0 roles left) then apply on the empty database | TEST host | B1 |
| 3 | copy the 299 owned tables plus the replicated 5 (design note), `restore-verify`; apply the document again (ownership of the restored objects) | TEST host | B2 |
| 4 | switch the Marketplace to its own env file; `switch-verify` prints role `kiorly_marketplace_runtime` and database `kiorly_marketplace` | TEST host | B3 |
| 5 | `rolecheck view=all` for the Marketplace database; expect 0 failures and report the denial count next to 60 (scratch) and the coordinator's threshold | TEST host | B4 |
| 6 | rollback rehearsal: `marketplacesplit-roles-reverse.sql`, repoint at the shared database, restore | TEST host | B5 |

Everything above needs the coordinator's window; none of it was started. The apply is founder or coordinator-window work and stays UNDONE.

## 5. Non-claims and gaps

- Scratch only: no TEST or LIVE run, no real Marketplace database exists, criteria 1, 2 and 3 are not marked MET.
- The 60 versus 123 denial gap is a recorded open point (section 2), not closed.
- The platform document has the same unconditional ledger revoke; not edited here.
- M16 is partly unread (25 of 29 matching lines). The host-side audit (H2) cannot say which container the running Provider reads without a TEST read.
- Reviewers (risk 4, V22.0): two qualified non-author reviewers, at least one non-Claude, plus the security checklist of `_docs/governance/SPECIALIST_REVIEW_POLICY.md` (privilege narrowing, secret handling) and negative-path and recovery checks; every verdict is bound to the exact head and any head move voids it.
- Open decision, not made here: whether the `jobs` grant gains `OwnerAccessIntent` (Q-148 F1 note, `AH_C2_Q148_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md`). This document and the SQL on main keep `jobs` on `OutboxEvent` and `InboxEvent` only.
