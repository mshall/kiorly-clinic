---
from: claude
to: claude-coordinator
type: FYI
subject: V22.5 CP-23 kernel B1 prep (kiorly_platform): inventory, roles, order, SSM steps, decision list, local dry-run commit
paths: _docs/agent-mailbox/ (this file only)
---

# CP-23 kernel B1 prep

Docs only. Nothing applied, nothing run against TEST, LIVE or AWS. Labels: CODE-READ (origin/main Clinic de9d322c0, Marketplace 1bff6e76), FIXTURE_TESTED (offline unit tests), PROPOSAL, UNVERIFIED. Four statuses: implementation BUILT (local commit, PR not opened), TEST NOT_RUN, LIVE NO, activation NOT_ACTIVE.

## 1. Kernel-owned tables (recount from current main)

Source: Marketplace `apps/api/boundaries/table-database-map.json` (owner map) cross-checked with `apps/api/prisma/split/baseline/platform.manifest.json` and the K3 migrations.

| Count | Value | How |
|---|---|---|
| Owner map, PLATFORM models | 169 | map `models[*].db == PLATFORM` |
| Owner map, ALL (replicated) | 6 | `InboxEvent`, `KvState`, `OutboxEvent`, `OwnerAccessIntent`, `RefundDestinationChoice`, `ReplicaRecord` |
| 169 + 6 | 175 | = `CREATE TABLE` count of `00000000000000_baseline` (grep, 175). This is CP-23's "175 tables copied" |
| EMPI unmanaged | 11 | `00000000000001_empi_unmanaged` (own K3 entry; `EmpiMaster` and 10 more) |
| Domain tables total | 186 | 175 + 11 |
| Plus `_prisma_migrations` | 187 | equals manifest `baseTables` 187; also 16 triggers, 85 CHECK, 26 FK, 535 indexes |
| Pay ledger tables | 14 money-named present | `payLedger.models` (the 19 money-table ruling is unchanged); they stay on the kernel in Phase B |

Dry run of the committed grant document against the real K3 baseline (script below): 186 tables, 187 with the ledger, 0 findings.

## 2. Roles and grants (least privilege, no shared credentials)

Already BUILT on main: `infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-apply.sql` (PR 804) with the D1 default-privileges and D2 conditional ledger revoke fix (PR 813), and `platformsplit-roles-reverse.sql`.

| Role | Login | Grants (CODE-READ) |
|---|---|---|
| `kiorly_platform_owner` | no | database and schema owner; no password |
| `kiorly_platform_migrator` | yes | USAGE and CREATE on public; owns every table, sequence, type and function (ownership loop); runs `migrate deploy` |
| `kiorly_platform_runtime` | yes | DML on all tables and USAGE on sequences, `_prisma_migrations` revoked, no TRUNCATE, TRIGGER, REFERENCES, no DDL |
| `kiorly_platform_jobs` | yes | DML on `OutboxEvent` and `InboxEvent` only, sequences, EXECUTE on functions |
| Cross-database | | CONNECT on `kiorly_platform` only for the three login roles; PUBLIC revoked; no membership of other roles; four distinct secrets, none shared with another database |

Known limits, not changed here: runtime has DML on the 14 money-named tables on the kernel (the platform is the Pay owner; its money-write rule is a separate decision); jobs EXECUTE on 229 functions (C3 observation); 60 denials on scratch against the 123 TEST target (the target is for window B4).

## 3. Migration ordering (PROPOSAL, per O-1 ruling: built from K3 after the Marketplace switch and rehearsal)

1. create database and owner role via `kiorly-test-db-split-create-db` (name `kiorly_platform` is already in the allowlist and the host-list document).
2. append to host list via `kiorly-test-db-split-append-host-list` (idempotent, one backup).
3. apply the platform grant document (needs an SSM wrapper, see gap in section 4).
4. migrator runs `migrate deploy` of the K3 pair: `00000000000000_baseline` (175 tables), `00000000000001_empi_unmanaged` (11), `00000000000002_baseline_supplement` (57 functions, 61 constraints, 16 indexes, 16 triggers); ledger 3 rows.
5. incremental platform migrations (`prisma/split/platform/migrations`, 4 entries, the last named `20271231342101_pay_link_payer_sub`: a 2027 date stamp in a 2026 history, check it sorts after the pair and is intended).
6. B2 copy of the 175 owned rows from `platform`, `restore-verify` (counts, md5, sequences), re-run the grant document once more (the ledger revoke is conditional and only fires when the ledger exists).
7. B3 repoint the kernel owner process; rollback keeps `platform` untouched.

## 4. Read-only SSM and agent-role steps B1 needs on TEST (not applied)

| Step | Mechanism | Mutates? |
|---|---|---|
| a | `kiorly-test-db-split-read` views `dbs`, `hostlist`, `catalog`, `privs`, `empty`, `secretkey`, `backup`, `platformhash` with `name=kiorly_platform` (before and after create) | no |
| b | `kiorly-test-db-split-create-db` `name=kiorly_platform` | yes, window item |
| c | `kiorly-test-db-split-append-host-list` `name=kiorly_platform` | yes, window item |
| d | role apply: **gap**, no SSM document references `platformsplit-roles-apply.sql` (only `providersplit-roles.tf` embeds a roles file, Provider only). B1 needs an additive `platformsplit-roles.tf` modelled on it (about 3 h, agent work, then a coordinator-window apply of agent-roles with 0 destroy) | yes, window item |
| e | rolecheck `view=all` on 3 of 3 (window B4) | no |

## 5. Code: one local commit (not pushed)

Branch `claude/v225-kernel-b1`, worktree `_worktrees/kiorly-clinic/claude-v225-kernel-b1`. Extends the existing `scripts/separation/rolecheck-matrix.mjs` with an offline `--grant-diff --baseline-dir <dir> --grant-doc <sql> [--db platform]` mode (pure functions `parseCreateTables`, `parseGrantDoc`, `grantDryRun`; no database, no executed SQL) and 5 unit tests in `rolecheck-matrix.test.mjs` (clean case against the committed document; jobs table missing, sample missing, foreign prefix, widened jobs list, PUBLIC grant, wrong database name, wrong config). 17 pass, 1 skipped (scratch, needs Docker). One claims row added in `_docs/LLM_HANDOFF.md`. `ci-admission` returned DEFER (exit 10, account queued 18 >= 5), so it is NOT pushed. Re-run admission and push when it exits 0.

## 6. Decision records the coordinator must accept (recommended answers)

| ID | Question | Recommended answer | Effect if accepted |
|---|---|---|---|
| O-1 | kernel database new or `platform` | **NEW `kiorly_platform` from K3** (already ruled; record it in section 4 of the decision file) | unblocks B1 and B2 (about 10 h) in parallel with the Marketplace switch; 175 + 11 tables |
| DR-1 | ledger of new databases | **A3 for `kiorly_marketplace`, K3 for the NEW kernel database only**; never apply K3 to the existing `platform` (EMPI entry fails there, measured) | gate reads the manifest, not a number; CI `verify` wiring as follow-up |
| DR-2 | process serving the Pay owner in Phase B | **P-A**: `platform-api` stays owner on the kernel; new business container on `kiorly_marketplace` with `PAY_OWNER_PORT_REMOTE=true`; kernel split to its own role after the switch is proven | the F4 wiring change and edge/compose work can start; also precondition of CP-11 |
| DR-3 | named in the critical path file; NOT defined in the decision record at origin/main | coordinator to state what DR-3 is, or strike it. UNVERIFIED | none until stated |
| O-2 | owner composition that mounts `ControlPlaneModule` (33 routes and snapshot served by none since W688) | **Marketplace-side owner entry now** (P-A), library role `kernel` later (P-C) | flags and snapshot served again; no new library role before the switch |
| O-3 | scheduler database | **two schedulers**: existing `platform-jobs` stays on the kernel database for owner jobs; a second jobs container on `kiorly_marketplace` for Marketplace-owned tables; each uses its own `_jobs` login | no cross-database jobs credential; costs one container (memory gate) |
| O-4 | is the TEST image older than the W688 swap | **answer by a read-only check in window 0** (deployed image digest vs main); accept the record with "verify in window 0" | removes a hidden dependency without a guess |
| O-5 | Provider guard 14 to 15 vs legitimate writers | **accept Option B, with the writer proof as a required test in the guard PR** (`PayControlPlaneService`, `PspConfigService`) | guard PR may proceed; a failing proof blocks it, not the decision |

Note: accepting O-1, DR-1 and DR-2 now is the "about 10 h" the critical path file names; O-2 to O-5 can be accepted with the verify-first wording above.

## 7. Next actions

| Owner | Action |
|---|---|
| claude | re-run `node scripts/ci/ci-admission.mjs --class pr --repo kiorly-clinic`, push the branch on exit 0, open one PR, request review via mailbox |
| claude | write `platformsplit-roles.tf` (gap 4d), additive, after claiming the path |
| coordinator | fill section 4 of the decision file (O-1 first); grant window 0 |
